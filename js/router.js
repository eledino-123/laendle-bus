// Verbindungssuche mit dem Connection Scan Algorithm (CSA).
import { D, getWindow, distance } from './data.js';

const MIN_CHANGE = 120;      // Umstiegszeit an derselben Station (s)
const WALK_MAX = 400;        // max. Fußweg zwischen Stationen (m)
const WALK_SPEED = 1.1;      // m/s inkl. Umweg

let footpaths = null;
function getFootpaths() {
  if (footpaths) return footpaths;
  footpaths = D.stations.map(() => []);
  // Raster für schnelle Nachbarsuche
  const cell = 0.005, grid = new Map();
  const k = (a, b) => a + ',' + b;
  D.stations.forEach((s) => {
    const key = k(Math.floor(s.lat / cell), Math.floor(s.lon / cell));
    let g = grid.get(key); if (!g) grid.set(key, (g = [])); g.push(s);
  });
  D.stations.forEach((s) => {
    const gx = Math.floor(s.lat / cell), gy = Math.floor(s.lon / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const o of grid.get(k(gx + dx, gy + dy)) || []) {
        if (o.i === s.i) continue;
        const d = distance(s.lat, s.lon, o.lat, o.lon);
        if (d <= WALK_MAX) footpaths[s.i].push([o.i, Math.round(d / WALK_SPEED) + 60]);
      }
    }
  });
  return footpaths;
}

/** Eine früheste Ankunft ab `t0`. Liefert Fahrtabschnitte oder null. */
function scan(w, from, to, t0) {
  const fp = getFootpaths();
  const n = D.stations.length;
  const S = new Float64Array(n).fill(Infinity);   // früheste Ankunft
  const T = new Int32Array(w.trips.length).fill(-1); // Einstiegsverbindung je Fahrt
  const J = new Array(n);                          // Weg dorthin
  S[from] = t0; J[from] = null;
  for (const [o, dur] of fp[from]) if (t0 + dur < S[o]) { S[o] = t0 + dur; J[o] = { walk: true, from, dur }; }

  const c = w.c;
  // erste Verbindung >= t0 (binäre Suche)
  let lo = 0, hi = w.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m * 5 + 2] < t0) lo = m + 1; else hi = m; }
  for (let i = lo; i < w.n; i++) {
    const dep = c[i * 5 + 2];
    if (dep > S[to]) break;
    const a = c[i * 5], b = c[i * 5 + 1], arr = c[i * 5 + 3], trip = c[i * 5 + 4];
    if (T[trip] === -1) {
      const need = a === from && !J[a] ? 0 : MIN_CHANGE;
      const ready = J[a] && J[a].walk ? S[a] : S[a] + need;
      if (ready > dep) continue;
      T[trip] = i;
    }
    if (arr < S[b]) {
      S[b] = arr; J[b] = { enter: T[trip], exit: i };
      for (const [o, dur] of fp[b]) {
        if (arr + dur < S[o]) { S[o] = arr + dur; J[o] = { walk: true, from: b, dur, at: arr }; }
      }
    }
  }
  if (S[to] === Infinity) return null;

  const legs = []; let cur = to; let guard = 0;
  while (cur !== from && guard++ < 50) {
    const j = J[cur]; if (!j) return null;
    if (j.walk) {
      const startT = j.at !== undefined ? j.at : t0;
      legs.unshift({ walk: true, from: j.from, to: cur, dep: startT, arr: startT + j.dur });
      cur = j.from;
    } else {
      const e = j.enter, x = j.exit;
      legs.unshift({ trip: c[e * 5 + 4], from: c[e * 5], to: c[x * 5 + 1], dep: c[e * 5 + 2], arr: c[x * 5 + 3] });
      cur = c[e * 5];
    }
  }
  // Fußwege am Anfang an die erste Abfahrt schieben
  if (legs.length > 1 && legs[0].walk) {
    const d = legs[0].arr - legs[0].dep; legs[0].arr = legs[1].dep - 60; legs[0].dep = legs[0].arr - d;
  }
  return legs;
}

/** Bis zu `count` Verbindungen ab Zeitpunkt. */
export async function findJourneys(from, to, base, t0, count = 5) {
  const w = await getWindow(base);
  if (w.missing) return { missing: true, list: [] };
  const list = []; let t = t0; const seen = new Set();
  for (let k = 0; k < count * 2 && list.length < count; k++) {
    const legs = scan(w, from, to, t);
    if (!legs || !legs.length) break;
    const firstRide = legs.find((l) => !l.walk);
    const dep = legs[0].dep, arr = legs[legs.length - 1].arr;
    const sig = legs.map((l) => (l.walk ? 'w' : l.trip)).join('-');
    if (!seen.has(sig)) {
      seen.add(sig);
      // spätere, gleich schnelle Verbindung ersetzt frühere mit gleicher Ankunft
      const prev = list[list.length - 1];
      if (prev && prev.arr === arr) list.pop();
      list.push({ legs, dep, arr, changes: legs.filter((l) => !l.walk).length - 1, w });
    }
    t = (firstRide ? firstRide.dep : dep) + 60;
  }
  return { missing: false, list, w };
}
