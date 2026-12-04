// Verbindungssuche mit dem Connection Scan Algorithm (CSA).
// Start und Ziel können Haltestellen oder beliebige Punkte (Adressen, Standort) sein.
import { D, getWindow, distance } from './data.js';
import { settings } from './settings.js';

const MIN_CHANGE = 120;      // Umstiegszeit an derselben Station (s), Bus ↔ Bus
const RAIL_CHANGE = 240;     // Umstieg auf einen Zug: Bahnsteig suchen, Unterführung, Treppen (s)
const RAIL_PLATFORM = 120;   // vom Bahnhofseingang zum Bahnsteig, wenn man zu Fuß ankommt (s)
const WALK_MAX = 400;        // max. Umsteige-Fußweg zwischen Stationen (m)
const DETOUR = 1.35;         // echte Wege sind ~35 % länger als die Luftlinie (Straßen, Ampeln, Kreuzungen)
const PACE = { slow: 0.95, normal: 1.2, fast: 1.45 }; // Gehtempo in m/s
const ACCESS_MAX = 1200;     // max. Fußweg von/zu einer Adresse (m, Luftlinie)
const WALK_TO_DEST_PENALTY = 180; // zur Ziel-Haltestelle laufen statt sitzen bleiben: erst ab 3 min Ersparnis

/** Gehzeit in Sekunden für eine Luftlinien-Distanz (mit Umwegfaktor und gewähltem Tempo) */
const walkSec = (m) => Math.round((m * DETOUR) / (PACE[settings.walkPace] || PACE.normal));
const startBuffer = () => (settings.startBuffer ?? 2) * 60;
const routeIsRail = (r) => r && (r.type === 2 || (r.type >= 100 && r.type <= 117));
const tripIsRail = (w, t) => routeIsRail(D.routes[w.trips[t].r]);

let grid = null; const CELL = 0.005;
const gk = (a, b) => a + ',' + b;
function getGrid() {
  if (grid) return grid;
  grid = new Map();
  for (const s of D.stations) {
    const key = gk(Math.floor(s.lat / CELL), Math.floor(s.lon / CELL));
    let g = grid.get(key); if (!g) grid.set(key, (g = [])); g.push(s);
  }
  return grid;
}
/** Stationen im Umkreis: [[stationIdx, Gehzeit s, Meter]] */
export function stationsAround(lat, lon, maxM) {
  const g = getGrid(); const r = Math.ceil(maxM / 400);
  const gx = Math.floor(lat / CELL), gy = Math.floor(lon / CELL); const out = [];
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    for (const s of g.get(gk(gx + dx, gy + dy)) || []) {
      const d = distance(lat, lon, s.lat, s.lon);
      if (d <= maxM) out.push([s.i, walkSec(d), Math.round(d)]);
    }
  }
  return out.sort((a, b) => a[1] - b[1]);
}

let footpaths = null, footpathsPace = null;
function getFootpaths() {
  if (footpaths && footpathsPace === settings.walkPace) return footpaths; // neu rechnen, wenn das Tempo geändert wurde
  footpathsPace = settings.walkPace;
  footpaths = D.stations.map((s) => stationsAround(s.lat, s.lon, WALK_MAX).filter((x) => x[0] !== s.i).map(([o, t]) => [o, t + 60]));
  return footpaths;
}

/** Ende eines Weges: Station → { egress: Sekunden Fußweg zum Ziel } */
function endpoints(spec, max) {
  if (spec.station !== undefined) return [[spec.station, 0]];
  const near = stationsAround(spec.lat, spec.lon, max).slice(0, 25).map(([i, t]) => [i, t]);
  return near;
}

function scanFast(w, origin, dest, t0) {
  const fp = getFootpaths();
  const n = D.stations.length;
  const S = new Float64Array(n).fill(Infinity);
  const T = new Int32Array(w.trips.length).fill(-1);
  const J = new Array(n);
  const isOriginStation = origin.station !== undefined;

  for (const [st, dur] of endpoints(origin, ACCESS_MAX)) {
    if (t0 + dur < S[st]) { S[st] = t0 + dur; J[st] = dur === 0 && isOriginStation ? null : { walk: true, from: -1, dur, at: t0 }; }
  }
  if (isOriginStation) {
    for (const [o, dur] of fp[origin.station]) if (t0 + dur < S[o]) { S[o] = t0 + dur; J[o] = { walk: true, from: origin.station, dur, at: t0 }; }
  }
  const egress = new Map(endpoints(dest, ACCESS_MAX));
  let best = Infinity, bestSt = -1;
  const check = (st) => { const e = egress.get(st); if (e !== undefined && S[st] + e < best) { best = S[st] + e; bestSt = st; } };
  for (const st of egress.keys()) check(st);

  const c = w.c;
  let lo = 0, hi = w.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m * 5 + 2] < t0) lo = m + 1; else hi = m; }
  for (let i = lo; i < w.n; i++) {
    const dep = c[i * 5 + 2];
    if (dep > best) break;
    const a = c[i * 5], b = c[i * 5 + 1], arr = c[i * 5 + 3], trip = c[i * 5 + 4];
    if (T[trip] === -1) {
      const pv = w.trips[trip].prev;
      if (pv >= 0 && T[pv] !== -1) {
        T[trip] = T[pv]; // gleiches Fahrzeug fährt unter neuer Liniennummer weiter → sitzen bleiben
      } else {
        const rail = tripIsRail(w, trip), ja = J[a];
        const ready = ja === null ? S[a]                                                  // an der Start-Haltestelle
          : ja && ja.walk ? S[a] + (ja.from === -1 ? startBuffer() : 0) + (rail ? RAIL_PLATFORM : 0) // zu Fuß angekommen
          : S[a] + (rail ? RAIL_CHANGE : MIN_CHANGE);                                     // aus einem Bus/Zug umsteigen
        if (ready > dep) continue;
        T[trip] = i;
      }
    }
    if (arr < S[b]) {
      S[b] = arr; J[b] = { enter: T[trip], exit: i }; check(b);
      for (const [o, dur] of fp[b]) {
        const pen = o === dest.station ? WALK_TO_DEST_PENALTY : 0;
        if (arr + dur + pen < S[o]) { S[o] = arr + dur + pen; J[o] = { walk: true, from: b, dur, at: arr }; check(o); }
      }
    }
  }
  if (bestSt < 0) return null;

  const legs = []; let cur = bestSt; let guard = 0;
  while (guard++ < 60) {
    const j = J[cur];
    if (j === null || j === undefined) break; // Start-Haltestelle erreicht
    if (j.walk) {
      legs.unshift({ walk: true, from: j.from, to: cur, dep: j.at, arr: j.at + j.dur });
      if (j.from === -1) break;
      cur = j.from;
    } else {
      const e = j.enter, x = j.exit;
      // Kette der Fahrten, falls man sitzen bleibt (186 → 185 …)
      const first = c[e * 5 + 4], last = c[x * 5 + 4]; const chain = [first];
      for (let t = first, g = 0; t !== last && g < 10; g++) { t = w.trips[t].next; if (t < 0) break; chain.push(t); }
      legs.unshift({ trip: first, chain, from: c[e * 5], to: c[x * 5 + 1], dep: c[e * 5 + 2], arr: c[x * 5 + 3] });
      cur = c[e * 5];
    }
  }
  const eg = egress.get(bestSt);
  if (dest.station === undefined) legs.push({ walk: true, from: bestSt, to: -2, dep: S[bestSt], arr: S[bestSt] + eg });
  return alignStartWalk(w, legs);
}

/**
 * Fußweg am Anfang so legen, dass man mit Puffer vor der Abfahrt ankommt.
 * Beim Zug kommt die Zeit vom Bahnhofseingang zum Bahnsteig dazu (legs[0].platform).
 */
function alignStartWalk(w, legs) {
  if (legs.length > 1 && legs[0].walk && !legs[1].walk) {
    const l0 = legs[0], ride = legs[1];
    const platform = tripIsRail(w, ride.trip) ? RAIL_PLATFORM : 0;
    const walk = l0.arr - l0.dep + platform;
    const buf = l0.from === -1 ? startBuffer() : 60;
    l0.platform = platform;
    l0.arr = ride.dep - buf; l0.dep = l0.arr - walk;
  }
  return legs;
}

/**
 * Wie scan(), aber höchstens `K` Fahrten (Weiterfahrten im selben Fahrzeug zählen als eine).
 * Rundenbasiert: Runde r kennt die früheste Ankunft mit ≤ r Fahrten.
 */
function scanK(w, origin, dest, t0, K) {
  const fp = getFootpaths();
  const n = D.stations.length;
  const isOriginStation = origin.station !== undefined;
  const S0 = new Float64Array(n).fill(Infinity); const J0 = new Array(n); const R0 = new Uint8Array(n); // R = per Fahrt erreicht
  const accessSt = new Set();
  for (const [st, dur] of endpoints(origin, ACCESS_MAX)) {
    if (t0 + dur < S0[st]) { S0[st] = t0 + dur; J0[st] = dur === 0 && isOriginStation ? null : { walk: true, from: -1, dur, at: t0 }; if (J0[st]) accessSt.add(st); }
  }
  if (isOriginStation) for (const [o, dur] of fp[origin.station]) if (t0 + dur < S0[o]) { S0[o] = t0 + dur; J0[o] = { walk: true, from: origin.station, dur, at: t0 }; }
  const egress = new Map(endpoints(dest, ACCESS_MAX));
  let best = Infinity, bestSt = -1, bestR = -1;
  const rounds = [{ S: S0, J: J0 }];
  let Sp = S0, Rp = R0;
  const c = w.c;
  let lo = 0, hi = w.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m * 5 + 2] < t0) lo = m + 1; else hi = m; }
  for (let r = 1; r <= K; r++) {
    const S = Float64Array.from(Sp); const R = Uint8Array.from(Rp); const J = new Array(n);
    const T = new Int32Array(w.trips.length).fill(-1);
    const check = (st) => { const e = egress.get(st); if (e !== undefined && S[st] + e < best) { best = S[st] + e; bestSt = st; bestR = r; } };
    for (let i = lo; i < w.n; i++) {
      const dep = c[i * 5 + 2];
      if (dep > best) break;
      const a = c[i * 5], b = c[i * 5 + 1], arr = c[i * 5 + 3], trip = c[i * 5 + 4];
      if (T[trip] === -1) {
        const pv = w.trips[trip].prev;
        if (pv >= 0 && T[pv] !== -1) T[trip] = T[pv];
        else {
          if (Sp[a] === Infinity) continue;
          const rail = tripIsRail(w, trip);
          const fromAccess = !Rp[a] && accessSt.has(a) && Sp[a] === S0[a]; // direkt von der Start-Adresse hergelaufen
          const ready = Rp[a] ? Sp[a] + (rail ? RAIL_CHANGE : MIN_CHANGE)
            : J0[a] === null ? Sp[a]
            : Sp[a] + (fromAccess ? startBuffer() : 0) + (rail ? RAIL_PLATFORM : 0);
          if (ready > dep) continue;
          T[trip] = i;
        }
      }
      if (arr < S[b]) {
        S[b] = arr; R[b] = 1; J[b] = { enter: T[trip], exit: i }; check(b);
        for (const [o, dur] of fp[b]) {
          const pen = o === dest.station ? WALK_TO_DEST_PENALTY : 0;
          if (arr + dur + pen < S[o]) { S[o] = arr + dur + pen; R[o] = 0; J[o] = { walk: true, from: b, dur, at: arr }; check(o); }
        }
      }
    }
    rounds.push({ S, J });
    Sp = S; Rp = R;
  }
  if (bestSt < 0) return null;

  const legs = []; let cur = bestSt, r = bestR, guard = 0;
  while (guard++ < 80 && r >= 0) {
    const j = rounds[r].J[cur];
    if (j === undefined) { if (r === 0) return null; r--; continue; } // Wert aus früherer Runde übernommen
    if (j === null) break;
    if (j.walk) {
      legs.unshift({ walk: true, from: j.from, to: cur, dep: j.at, arr: j.at + j.dur });
      if (j.from === -1) break;
      cur = j.from;
    } else {
      const e = j.enter, x = j.exit;
      const first = c[e * 5 + 4], last = c[x * 5 + 4]; const chain = [first];
      for (let t = first, g = 0; t !== last && g < 10; g++) { t = w.trips[t].next; if (t < 0) break; chain.push(t); }
      legs.unshift({ trip: first, chain, from: c[e * 5], to: c[x * 5 + 1], dep: c[e * 5 + 2], arr: c[x * 5 + 3] });
      cur = c[e * 5]; r--;
    }
  }
  const eg = egress.get(bestSt);
  if (dest.station === undefined) legs.push({ walk: true, from: bestSt, to: -2, dep: rounds[bestR].S[bestSt], arr: rounds[bestR].S[bestSt] + eg });
  return alignStartWalk(w, legs);
}

/**
 * Bis zu `count` Verbindungen ab Zeitpunkt.
 * opts.maxRides: höchstens so viele Fahrten (1 = direkt, 2 = max. 1 Umstieg)
 * from/to: { station: idx } oder { lat, lon }
 */
export async function findJourneys(from, to, base, t0, count = 5, opts = {}) {
  const w = await getWindow(base);
  if (w.missing) return { missing: true, list: [] };
  const scan = opts.maxRides ? (w2, f, d, t) => scanK(w2, f, d, t, opts.maxRides) : scanFast;
  const list = []; let t = t0; const seen = new Set();
  const firstDep = (lg) => { const r = lg.find((l) => !l.walk); return r ? r.dep - (lg[0].walk ? lg[0].arr - lg[0].dep : 0) : lg[0].dep; };
  for (let k = 0; k < count * 2 && list.length < count; k++) {
    let legs = scan(w, from, to, t);
    if (!legs || !legs.length) break;
    // Gleiche Ankunft auch später erreichbar? Dann die spätere Abfahrt nehmen (vermeidet Umwege/Warten)
    for (let g = 0; g < 6; g++) {
      const arr0 = legs[legs.length - 1].arr;
      const alt = scan(w, from, to, firstDep(legs) + 60);
      if (!alt || alt[alt.length - 1].arr !== arr0 || !alt.some((l) => !l.walk)) break;
      legs = alt;
    }
    const rides = legs.filter((l) => !l.walk);
    if (!rides.length) break; // nur Fußweg
    const dep = legs[0].dep, arr = legs[legs.length - 1].arr;
    const sig = legs.map((l) => (l.walk ? 'w' : l.trip)).join('-');
    if (!seen.has(sig)) {
      seen.add(sig);
      const prev = list[list.length - 1];
      if (prev && prev.arr === arr) list.pop();
      list.push({ legs, dep, arr, changes: rides.length - 1, w });
    }
    // nächste Suche: knapp nach der ersten Abfahrt (Fußweg zum Einstieg eingerechnet)
    t = rides[0].dep - (legs[0].walk ? legs[0].arr - legs[0].dep : 0) + 60;
  }
  return { missing: false, list, w };
}

/** Direkter Fußweg in Sekunden (für kurze Strecken) */
export function walkTime(a, b) {
  return Math.round(distance(a.lat, a.lon, b.lat, b.lon) / WALK_SPEED);
}
