// Live-Verspätungen: GTFS-Realtime (TripUpdates, Protobuf) – minimaler Decoder ohne Bibliothek.
// Die Feed-URL wird in den Einstellungen hinterlegt und muss CORS erlauben (ggf. über einen Proxy).
import { D } from './data.js';
import { demoDelay } from './demo.js';
import { settings } from './settings.js';

let cache = { at: 0, url: '', delays: new Map(), cancelled: new Set(), ok: false, error: null };
const TTL = 30_000;

function reader(buf) {
  let p = 0;
  const varint = () => {
    let r = 0, s = 0, b, lo = 0;
    do {
      b = buf[p++];
      if (s < 32) lo |= (b & 0x7f) << s;
      r += (b & 0x7f) * 2 ** s; s += 7;
    } while (b & 0x80);
    lastLo = lo | 0;
    return r;
  };
  return {
    get pos() { return p; }, set pos(v) { p = v; }, get len() { return buf.length; },
    varint,
    int32: () => { varint(); return lastLo; },
    bytes: () => { const l = varint(); const out = buf.subarray(p, p + l); p += l; return out; },
    skip: (wt) => {
      if (wt === 0) varint(); else if (wt === 1) p += 8; else if (wt === 2) { const l = varint(); p += l; } else if (wt === 5) p += 4;
      else throw new Error('wire type ' + wt);
    },
  };
}
let lastLo = 0;
const td = new TextDecoder();

function each(buf, fn) {
  const r = reader(buf);
  while (r.pos < r.len) {
    const tag = r.varint(); const f = tag >>> 3, wt = tag & 7;
    if (fn(f, wt, r) === false) r.skip(wt);
  }
}

export function parseFeed(buf) {
  const delays = new Map(); const cancelled = new Set();
  each(buf, (f, wt, r) => {
    if (f !== 2 || wt !== 2) return false; // FeedEntity
    each(r.bytes(), (f2, wt2, r2) => {
      if (f2 !== 3 || wt2 !== 2) return false; // trip_update
      let tripId = null; let rel = 0; const upd = []; let tDelay = null;
      each(r2.bytes(), (f3, wt3, r3) => {
        if (f3 === 1 && wt3 === 2) { // TripDescriptor
          each(r3.bytes(), (f4, wt4, r4) => {
            if (f4 === 1 && wt4 === 2) { tripId = td.decode(r4.bytes()); return; }
            if (f4 === 6 && wt4 === 0) { rel = r4.varint(); return; }
            return false;
          });
          return;
        }
        if (f3 === 5 && wt3 === 0) { tDelay = r3.int32(); return; }
        if (f3 === 2 && wt3 === 2) { // StopTimeUpdate
          const u = { seq: null, stop: null, delay: null };
          each(r3.bytes(), (f5, wt5, r5) => {
            if (f5 === 1 && wt5 === 0) { u.seq = r5.varint(); return; }
            if (f5 === 4 && wt5 === 2) { u.stop = td.decode(r5.bytes()); return; }
            if ((f5 === 2 || f5 === 3) && wt5 === 2) { // arrival / departure
              each(r5.bytes(), (f6, wt6, r6) => {
                if (f6 === 1 && wt6 === 0) { u.delay = r6.int32(); return; }
                return false;
              });
              return;
            }
            return false;
          });
          upd.push(u); return;
        }
        return false;
      });
      if (!tripId) return;
      if (rel === 3) { cancelled.add(tripId); return; }
      const byStation = new Map();
      let last = tDelay;
      for (const u of upd) {
        if (u.delay === null) continue;
        last = u.delay;
        const si = u.stop && D.stopMap ? D.stopMap[u.stop] : undefined;
        if (si !== undefined) byStation.set(si, u.delay);
      }
      if (last !== null || byStation.size) delays.set(tripId, { d: last ?? 0, s: byStation });
    });
  });
  return { delays, cancelled };
}

export async function refreshRealtime(force = false) {
  const url = settings.rtUrl;
  if (D.demo) { cache.ok = true; return cache; }
  if (!url) { cache = { ...cache, ok: false, error: null }; return cache; }
  if (!force && cache.url === url && Date.now() - cache.at < TTL) return cache;
  try {
    if (!D.stopMap) D.stopMap = await (await fetch('data/stopmap.json')).json();
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    const { delays, cancelled } = parseFeed(buf);
    cache = { at: Date.now(), url, delays, cancelled, ok: true, error: null };
  } catch (e) {
    cache = { ...cache, at: Date.now(), url, ok: false, error: e.message };
  }
  return cache;
}

/** Verspätung in Sekunden (oder null = keine Live-Info) für eine Fahrt an einer Station. */
export function delayFor(trip, stationIdx) {
  if (D.demo) return settings.demoLive ? demoDelay(trip.id) : null;
  if (!cache.ok) return null;
  const x = cache.delays.get(trip.id);
  if (!x) return null;
  if (stationIdx !== undefined && x.s.has(stationIdx)) return x.s.get(stationIdx);
  return x.d;
}
export const isCancelled = (trip) => !D.demo && cache.cancelled.has(trip.id);
export const rtState = () => ({ ok: cache.ok || D.demo, error: cache.error, configured: D.demo || !!settings.rtUrl });
