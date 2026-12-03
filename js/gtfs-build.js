// GTFS → kompaktes JSON für die App.
// Läuft identisch im Browser (Demo-Daten) und in Node (scripts/build-data.mjs).
//
// Ausgabe:
//   meta     { generated, from, to, days: { "YYYYMMDD": dayKey }, demo, source }
//   stations { s: [[name, lat, lon, key]], r: [[route_id, short, long, color, textColor, type]] }
//   dayFiles { dayKey: { t: [[routeIdx, headsign, gtfsTripId]], c: [depSt, arrSt, depSec, arrSec, tripIdx, ...] } }
//   stopMap  { gtfs_stop_id: stationIdx }   (für GTFS-Realtime)

export function parseCSV(text, onRow) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const len = text.length;
  let i = 0, header = null;
  let row = [], field = '', inQ = false;
  const pushRow = () => {
    row.push(field); field = '';
    if (!header) { header = row.map((h) => h.trim()); }
    else if (row.length > 1 || row[0] !== '') {
      const o = {};
      for (let k = 0; k < header.length; k++) o[header[k]] = row[k] !== undefined ? row[k] : '';
      onRow(o);
    }
    row = [];
  };
  while (i < len) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQ = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQ = true; i++; continue; }
    if (ch === ',') { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') { pushRow(); i++; continue; }
    // schneller Pfad: bis zum nächsten Sonderzeichen kopieren
    let j = i;
    while (j < len) {
      const c = text.charCodeAt(j);
      if (c === 44 || c === 10 || c === 13 || c === 34) break;
      j++;
    }
    field += text.slice(i, j); i = j;
  }
  if (field !== '' || row.length) pushRow();
}

const toSec = (t) => {
  if (!t) return -1;
  const p = t.trim().split(':');
  return (+p[0]) * 3600 + (+p[1]) * 60 + (+(p[2] || 0));
};

export function dateKey(d) {
  return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}
export function parseDateKey(k) {
  return new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
}

function hash(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36));
}

/**
 * @param files  { 'stops.txt': string, 'routes.txt': string, 'trips.txt': string,
 *                 'stop_times.txt': string, 'calendar.txt'?: string, 'calendar_dates.txt'?: string }
 * @param opts   { start: Date, days: number, demo?: boolean, source?: string, log?: fn }
 */
export function buildFromGTFS(files, opts) {
  const log = opts.log || (() => {});
  const start = new Date(opts.start.getFullYear(), opts.start.getMonth(), opts.start.getDate());
  const nDays = opts.days || 28;

  // ---------- Haltestellen → Stationen ----------
  const rawStops = new Map();
  parseCSV(files['stops.txt'], (r) => rawStops.set(r.stop_id, r));
  const stations = []; const stationByKey = new Map(); const stopMap = {};
  const getStation = (key, name) => {
    let idx = stationByKey.get(key);
    if (idx === undefined) {
      idx = stations.length;
      stations.push({ name, key, lat: 0, lon: 0, n: 0 });
      stationByKey.set(key, idx);
    }
    return idx;
  };
  for (const [id, s] of rawStops) {
    const lt = s.location_type || '0';
    if (lt !== '0' && lt !== '') continue; // nur Halteplätze
    let name = (s.stop_name || '').trim();
    let key;
    const parent = s.parent_station && rawStops.get(s.parent_station);
    if (parent) { name = (parent.stop_name || name).trim(); key = 'p:' + s.parent_station; }
    else key = 'n:' + name.toLowerCase();
    const idx = getStation(key, name);
    const st = stations[idx];
    const lat = parseFloat(s.stop_lat), lon = parseFloat(s.stop_lon);
    if (isFinite(lat) && isFinite(lon)) { st.lat += lat; st.lon += lon; st.n++; }
    stopMap[id] = idx;
  }
  for (const st of stations) { if (st.n) { st.lat /= st.n; st.lon /= st.n; } }
  log(`Stationen: ${stations.length} (aus ${rawStops.size} Halteplätzen)`);

  // ---------- Linien ----------
  const routes = []; const routeIdx = new Map();
  parseCSV(files['routes.txt'], (r) => {
    routeIdx.set(r.route_id, routes.length);
    routes.push([
      r.route_id,
      (r.route_short_name || '').trim(),
      (r.route_long_name || '').trim(),
      (r.route_color || '').trim().replace('#', ''),
      (r.route_text_color || '').trim().replace('#', ''),
      +(r.route_type || 3),
    ]);
  });
  log(`Linien: ${routes.length}`);

  // ---------- Kalender ----------
  const dates = [];
  for (let d = 0; d < nDays; d++) {
    const dt = new Date(start); dt.setDate(start.getDate() + d); dates.push(dateKey(dt));
  }
  const active = new Map(dates.map((k) => [k, new Set()]));
  const wd = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  if (files['calendar.txt']) {
    parseCSV(files['calendar.txt'], (r) => {
      for (const k of dates) {
        if (k < r.start_date || k > r.end_date) continue;
        if (r[wd[parseDateKey(k).getDay()]] === '1') active.get(k).add(r.service_id);
      }
    });
  }
  if (files['calendar_dates.txt']) {
    parseCSV(files['calendar_dates.txt'], (r) => {
      const set = active.get(r.date); if (!set) return;
      if (r.exception_type === '1') set.add(r.service_id); else set.delete(r.service_id);
    });
  }

  // ---------- Fahrten ----------
  const trips = new Map();
  parseCSV(files['trips.txt'], (r) => {
    const ri = routeIdx.get(r.route_id); if (ri === undefined) return;
    trips.set(r.trip_id, { r: ri, s: r.service_id, h: (r.trip_headsign || '').trim(), st: [] });
  });
  log(`Fahrten: ${trips.size}`);

  let nST = 0;
  parseCSV(files['stop_times.txt'], (r) => {
    const t = trips.get(r.trip_id); if (!t) return;
    const si = stopMap[r.stop_id]; if (si === undefined) return;
    const arr = toSec(r.arrival_time), dep = toSec(r.departure_time);
    t.st.push([+r.stop_sequence, arr < 0 ? dep : arr, dep < 0 ? arr : dep, si]);
    nST++;
  });
  log(`Fahrplanzeiten: ${nST}`);

  // Verbindungen pro Fahrt vorberechnen
  for (const [, t] of trips) {
    t.st.sort((a, b) => a[0] - b[0]);
    // Zeitlose Zwischenhalte interpolieren (selten, aber erlaubt)
    const st = t.st.filter((x) => x[1] >= 0 || x[2] >= 0);
    const conns = [];
    for (let k = 0; k < st.length - 1; k++) {
      const a = st[k], b = st[k + 1];
      if (a[3] === b[3]) continue;
      conns.push([a[3], b[3], a[2], b[1]]);
    }
    t.conns = conns;
    if (!t.h && st.length) t.h = stations[st[st.length - 1][3]].name;
    t.st = null;
  }

  // ---------- Tagestypen ----------
  const meta = { generated: new Date().toISOString(), from: dates[0], to: dates[dates.length - 1], days: {}, demo: !!opts.demo, source: opts.source || '' };
  const dayFiles = {};
  const bySig = new Map();
  for (const k of dates) {
    const sig = [...active.get(k)].sort().join('|');
    let key = bySig.get(sig);
    if (!key) {
      key = hash(sig || 'empty');
      bySig.set(sig, key);
      const set = active.get(k);
      const tList = []; const cList = [];
      for (const [id, t] of trips) {
        if (!set.has(t.s) || !t.conns.length) continue;
        const ti = tList.length;
        tList.push([t.r, t.h, id]);
        for (const c of t.conns) cList.push([c[0], c[1], c[2], c[3], ti]);
      }
      cList.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
      const flat = new Array(cList.length * 5);
      for (let q = 0; q < cList.length; q++) { const c = cList[q]; flat[q * 5] = c[0]; flat[q * 5 + 1] = c[1]; flat[q * 5 + 2] = c[2]; flat[q * 5 + 3] = c[3]; flat[q * 5 + 4] = c[4]; }
      dayFiles[key] = { t: tList, c: flat };
      log(`Tagestyp ${key}: ${tList.length} Fahrten, ${cList.length} Verbindungen`);
    }
    meta.days[k] = key;
  }

  const round = (x) => Math.round(x * 1e5) / 1e5;
  return {
    meta,
    stations: { s: stations.map((s) => [s.name, round(s.lat), round(s.lon), s.key]), r: routes },
    dayFiles,
    stopMap,
  };
}
