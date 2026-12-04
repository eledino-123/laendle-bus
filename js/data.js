// Datenzugriff: Stationen, Tagesfahrpläne, Abfahrten, Fahrtverlauf.
import { dateKey, parseDateKey } from './gtfs-build.js';

const DAY = 86400;
export const D = {
  ready: false, demo: false, meta: null,
  stations: [], routes: [], byKey: new Map(),
  stopMap: null,
  _days: new Map(), _demoFiles: null, _windows: new Map(),
};

export async function initData() {
  let meta = null;
  try {
    const r = await fetch('data/meta.json', { cache: 'no-cache' });
    if (r.ok) meta = await r.json();
  } catch { /* offline ohne Cache oder keine Daten */ }

  if (meta) {
    const st = await (await fetch('data/stations.json')).json();
    setStations(st);
    D.meta = meta;
  } else {
    const { buildDemo } = await import('./demo.js');
    const out = buildDemo();
    D.meta = out.meta; D.demo = true; D._demoFiles = out.dayFiles; D.stopMap = out.stopMap;
    setStations(out.stations);
  }
  D.ready = true;
}

function setStations(st) {
  D.stations = st.s.map((s, i) => ({ i, name: s[0], lat: s[1], lon: s[2], key: s[3] || s[0], norm: norm(s[0]), normAe: normAe(s[0]) }));
  D.routes = st.r.map((r, i) => ({ i, id: r[0], short: r[1] || r[2], long: r[2], color: r[3] ? '#' + r[3] : null, text: r[4] ? '#' + r[4] : '#fff', type: r[5] }));
  D.byKey = new Map(D.stations.map((s) => [s.key, s]));
}

export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
// „Hörbranz“ soll auch über „hoerbranz“ gefunden werden
const normAe = (s) => norm(s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));

export function searchStations(q, limit = 30) {
  const n = norm(q); if (!n) return [];
  const words = n.split(' ');
  const res = [];
  for (const s of D.stations) {
    if (!words.every((w) => s.norm.includes(w) || s.normAe.includes(w))) continue;
    let score = 0;
    if (s.norm.startsWith(n)) score -= 100;
    if (s.norm.split(' ').some((w) => w.startsWith(words[0]))) score -= 50;
    score += s.name.length / 10;
    res.push([score, s]);
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, limit).map((x) => x[1]);
}

export function distance(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export function nearbyStations(lat, lon, limit = 8, maxM = 3000) {
  return D.stations
    .map((s) => ({ s, d: distance(lat, lon, s.lat, s.lon) }))
    .filter((x) => x.d <= maxM)
    .sort((a, b) => a.d - b.d).slice(0, limit);
}

async function loadDay(key) {
  if (D._days.has(key)) return D._days.get(key);
  const p = (async () => {
    if (D.demo) return D._demoFiles[key];
    const r = await fetch(`data/day/${key}.json`);
    if (!r.ok) throw new Error('Tagesfahrplan fehlt');
    return r.json();
  })();
  D._days.set(key, p);
  try { return await p; } catch (e) { D._days.delete(key); throw e; }
}

export const midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const secOfDay = (d = new Date()) => d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();

/**
 * Fahrplanfenster um einen Basistag: Vortag (nur Fahrten nach Mitternacht), Basistag, Folgetag.
 * Zeiten sind Sekunden relativ zu Mitternacht des Basistags.
 */
export async function getWindow(base = midnight()) {
  const bk = dateKey(base);
  if (D._windows.has(bk)) return D._windows.get(bk);
  const p = (async () => {
    const parts = [];
    for (const off of [-1, 0, 1]) {
      const d = new Date(base); d.setDate(base.getDate() + off);
      const k = D.meta.days[dateKey(d)];
      if (!k) continue;
      try { parts.push({ off, dk: dateKey(d), f: await loadDay(k) }); } catch { /* fehlt */ }
    }
    if (!parts.some((p) => p.off === 0)) return { base: bk, missing: true, trips: [], c: new Int32Array(0), n: 0 };
    const trips = []; const rows = [];
    for (const { off, dk, f } of parts) {
      const shift = off * DAY;
      for (const t of f.t) {
        const start = t[5] + shift;
        // Vortag: nur Fahrten, die nach Mitternacht noch unterwegs sind; Folgetag: nur früher Morgen
        const pat = f.p[t[3]], prof = f.o[t[4]];
        if (off === -1 && start + prof[prof.length - 1] < 0) continue;
        if (off === 1 && start > 6 * 3600 + DAY) continue;
        const ti = trips.length;
        trips.push({ r: t[0], h: t[1], id: t[2], day: dk, pat, plat: (f.q && f.q[t[3]]) || null, nextId: t[6] || null, next: -1, prev: -1 });
        for (let k = 0; k < pat.length - 1; k++) {
          rows.push(pat[k], pat[k + 1], start + prof[2 * k + 1], start + prof[2 * k + 2], ti);
        }
      }
    }
    // Weiterfahrten im selben Fahrzeug verknüpfen (gleicher Betriebstag)
    const byId = new Map(trips.map((t, i) => [t.id + '|' + t.day, i]));
    trips.forEach((t, i) => {
      if (!t.nextId) return;
      for (const id of String(t.nextId).split('|')) {
        const j = byId.get(id + '|' + t.day);
        if (j !== undefined && trips[j].prev === -1) { t.next = j; trips[j].prev = i; break; }
      }
    });
    // nach Abfahrt sortieren
    const n = rows.length / 5;
    const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort((a, b) => rows[a * 5 + 2] - rows[b * 5 + 2]);
    const c = new Int32Array(rows.length);
    idx.forEach((src, i) => { for (let k = 0; k < 5; k++) c[i * 5 + k] = rows[src * 5 + k]; });
    // Index: Station → Verbindungen (Abfahrten)
    const byDep = new Map();
    const byTrip = new Map();
    for (let i = 0; i < n; i++) {
      const s = c[i * 5];
      let a = byDep.get(s); if (!a) byDep.set(s, (a = [])); a.push(i);
      const t = c[i * 5 + 4];
      let b = byTrip.get(t); if (!b) byTrip.set(t, (b = [])); b.push(i);
    }
    return { base: bk, missing: false, trips, c, n, byDep, byTrip };
  })();
  D._windows.set(bk, p);
  if (D._windows.size > 3) D._windows.delete(D._windows.keys().next().value);
  return p;
}

/**
 * Nächste Abfahrten ab Station (Sekunden relativ zur Basis-Mitternacht).
 * Reicht der Tag nicht für `limit` Abfahrten, geht es am Folgetag (bis zu `days` Tage) weiter –
 * so sieht man spätabends trotzdem die ersten Busse am Morgen.
 */
export async function departures(stationIdx, { from = secOfDay() - 60, limit = 40, base = midnight(), days = 2 } = {}) {
  const list = []; const seen = new Set(); let missing = true; let w0 = null;
  for (let d = 0; d < days && list.length < limit; d++) {
    const b = new Date(base); b.setDate(base.getDate() + d);
    const w = await getWindow(b);
    if (d === 0) w0 = w;
    if (w.missing) continue;
    missing = false;
    const shift = d * DAY;
    for (const i of w.byDep.get(stationIdx) || []) {
      const dep = w.c[i * 5 + 2] + shift;
      if (dep < from) continue;
      const t = w.trips[w.c[i * 5 + 4]];
      // dieselbe Fahrt kann in zwei Tagesfenstern vorkommen (nach Mitternacht) → nur einmal zeigen
      const key = t.id + '|' + t.day + '|' + dep;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ ci: i, dep, tripIdx: w.c[i * 5 + 4], trip: t, route: D.routes[t.r], next: w.c[i * 5 + 1], base: w.base, plat: platformAt(t, stationIdx, w.c[i * 5 + 1]) });
    }
  }
  list.sort((a, b) => a.dep - b.dep);
  return { missing, list: list.slice(0, limit), w: w0 };
}

/** Steig einer Fahrt an einer Station (optional: Station danach, falls die Fahrt eine Schleife fährt) */
export function platformAt(trip, station, nextStation) {
  if (!trip.plat) return '';
  const p = trip.pat;
  for (let k = 0; k < p.length; k++) {
    if (p[k] === station && (nextStation === undefined || p[k + 1] === nextStation || k === p.length - 1)) return trip.plat[k] || '';
  }
  const k = p.indexOf(station);
  return k >= 0 ? trip.plat[k] || '' : '';
}

/** Halte einer Fahrt: [{station, arr, dep, plat}] */
export function tripStops(w, tripIdx) {
  const ids = [...(w.byTrip.get(tripIdx) || [])].sort((a, b) => w.c[a * 5 + 2] - w.c[b * 5 + 2] || w.c[a * 5 + 3] - w.c[b * 5 + 3]);
  const out = [];
  ids.forEach((i, k) => {
    const s = w.c[i * 5], dep = w.c[i * 5 + 2];
    if (k === 0) out.push({ station: s, arr: dep, dep });
    else { out[out.length - 1].dep = dep; }
    out.push({ station: w.c[i * 5 + 1], arr: w.c[i * 5 + 3], dep: w.c[i * 5 + 3] });
  });
  // Halte entsprechen 1:1 dem Muster der Fahrt → Steige direkt übernehmen
  const t = w.trips[tripIdx];
  if (t && t.plat && t.pat.length === out.length) out.forEach((s, k) => { s.plat = t.plat[k] || ''; });
  return out;
}

export function dataStatus() {
  const today = dateKey(new Date());
  const m = D.meta;
  return {
    demo: D.demo,
    generated: m.generated,
    from: m.from, to: m.to,
    feedStart: m.feedStart, feedEnd: m.feedEnd,
    notYet: !!m.feedStart && today < m.feedStart,
    stale: today > m.to || (!!m.feedEnd && today > m.feedEnd),
    daysLeft: Math.round((parseDateKey(m.to) - midnight()) / 864e5),
  };
}
