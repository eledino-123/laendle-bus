// GTFS → kompaktes JSON für die App.
// Läuft identisch im Browser (Demo-Daten) und in Node (scripts/build-data.mjs).
//
// Ausgabe:
//   meta     { generated, from, to, days: { "YYYYMMDD": dayKey }, demo, source }
//   stations { s: [[name, lat, lon, key]], r: [[route_id, short, long, color, textColor, type]] }
//   dayFiles { dayKey: { v: 2, p: [[stationIdx…]], q: [[Steig…] | 0], o: [[arr0, dep0, arr1, dep1…]],
//                        t: [[routeIdx, headsign, gtfsTripId, patternIdx, profileIdx, startSec, nextTripId?]] } }
//                        (nextTripId = Weiterfahrt im selben Fahrzeug)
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
  const stopPlat = {}; // stop_id → Steig/Gleis (falls angegeben)
  const bb = opts.bbox; // optional [minLat, minLon, maxLat, maxLon] – z. B. für österreichweite Bahndaten
  for (const [id, s] of rawStops) {
    const lt = s.location_type || '0';
    if (lt !== '0' && lt !== '') continue; // nur Halteplätze
    if (bb) {
      const la = parseFloat(s.stop_lat), lo = parseFloat(s.stop_lon);
      if (!(la >= bb[0] && la <= bb[2] && lo >= bb[1] && lo <= bb[3])) continue;
    }
    if (s.platform_code && s.platform_code.trim()) stopPlat[id] = s.platform_code.trim();
    let name = (s.stop_name || '').trim();
    let key;
    const parent = s.parent_station && rawStops.get(s.parent_station);
    // Österreichische IDs folgen IFOPT: at:<Bereich>:<Haltestelle>:<Zone>:<Steig>
    const ifopt = /^([a-z]{2}:\d+:\d+)(:|$)/i.exec(id);
    // IFOPT zuerst: so bleiben Schlüssel über Fahrplanjahre gleich (Favoriten!), auch wenn ein Jahr
    // Elternstationen hat und das andere nicht
    if (parent) name = (parent.stop_name || name).trim();
    if (ifopt) key = 'i:' + ifopt[1];
    else if (parent) key = 'p:' + s.parent_station;
    else key = 'n:' + name.toLowerCase();
    const idx = getStation(key, name);
    const st = stations[idx];
    if (name && name.length < st.name.length) st.name = name; // kürzester Name der Gruppe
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
  // Ebene: Bahn-Feeds (überwiegend route_type 2 / 100–117) gelten zusätzlich zu Bus-Feeds
  const railN = routes.filter((r) => r[5] === 2 || (r[5] >= 100 && r[5] <= 117)).length;
  const layer = opts.layer || (railN > routes.length / 2 ? 'bahn' : 'bus');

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
  // Fernzüge haben interne Liniennamen („A11“) – Fahrgäste kennen die Gattung aus trip_short_name („RJX 568“)
  const RAIL_COL = { S: '0A7A3E', R: '5B6470', REX: '5B6470' };
  const isRailType = (t) => t === 2 || (t >= 100 && t <= 117);
  const virtRoute = (ri, tsn) => {
    const base = routes[ri];
    if (!isRailType(base[5]) || !tsn || /^(S|R|REX)\s?\d+$/i.test(base[1])) {
      if (isRailType(base[5]) && !base[3]) base[3] = RAIL_COL[(base[1].match(/^[A-Z]+/i) || [''])[0].toUpperCase()] || '';
      return ri;
    }
    const cat = tsn.trim().split(/\s+/)[0];
    const key = base[0] + '|' + cat;
    let vi = routeIdx.get(key);
    if (vi === undefined) {
      vi = routes.length; routeIdx.set(key, vi);
      routes.push([key, cat, base[2], RAIL_COL[cat.toUpperCase()] || 'B5121B', 'FFFFFF', base[5]]);
    }
    return vi;
  };
  parseCSV(files['trips.txt'], (r) => {
    let ri = routeIdx.get(r.route_id); if (ri === undefined) return;
    ri = virtRoute(ri, r.trip_short_name);
    trips.set(r.trip_id, { r: ri, s: r.service_id, h: (r.trip_headsign || '').trim(), st: [] });
  });
  log(`Fahrten: ${trips.size}`);

  // Weiterfahrten im selben Fahrzeug (transfer_type 4 = „sitzen bleiben“, z. B. Linie 186 → 185)
  let nSeat = 0;
  if (files['transfers.txt']) {
    parseCSV(files['transfers.txt'], (r) => {
      if (r.transfer_type !== '4' || !r.from_trip_id || !r.to_trip_id) return;
      // Pro Fahrt kann es mehrere Kandidaten geben (je nach Verkehrstag) → alle merken,
      // die App wählt später den, der am jeweiligen Tag fährt
      const a = trips.get(r.from_trip_id);
      if (a && trips.has(r.to_trip_id)) { (a.next ||= []).push([r.to_trip_id, r.service_id || '']); nSeat++; }
    });
  }
  log(`Weiterfahrten ohne Umstieg: ${nSeat}`);

  let nST = 0;
  parseCSV(files['stop_times.txt'], (r) => {
    const t = trips.get(r.trip_id); if (!t) return;
    const si = stopMap[r.stop_id]; if (si === undefined) return;
    const arr = toSec(r.arrival_time), dep = toSec(r.departure_time);
    t.st.push([+r.stop_sequence, arr < 0 ? dep : arr, dep < 0 ? arr : dep, si, stopPlat[r.stop_id] || '']);
    nST++;
  });
  log(`Fahrplanzeiten: ${nST}`);

  // Halte je Fahrt → Muster (Stationsfolge) + Zeitprofil (relativ zur ersten Abfahrt)
  for (const [, t] of trips) {
    t.st.sort((a, b) => a[0] - b[0]);
    const st = [];
    for (const x of t.st) {
      if (x[1] < 0 && x[2] < 0) continue; // zeitlose Halte überspringen
      const last = st[st.length - 1];
      if (last && last[3] === x[3]) { last[2] = x[2]; if (x[4]) last[4] = x[4]; continue; } // gleicher Halt, anderer Steig
      st.push(x);
    }
    t.st = null;
    if (st.length < 2) { t.ok = false; continue; }
    t.ok = true;
    t.start = st[0][2];
    t.pat = st.map((x) => x[3]).join(',');
    if (st.some((x) => x[4])) t.pat += '#' + st.map((x) => x[4]).join('|');
    t.prof = st.map((x) => (x[1] - t.start) + ',' + (x[2] - t.start)).join(',');
    if (!t.h) t.h = stations[st[st.length - 1][3]].name;
  }

  // ---------- Tagestypen ----------
  const meta = { generated: new Date().toISOString(), from: dates[0], to: dates[dates.length - 1], days: {}, demo: !!opts.demo, source: opts.source || '', layer };
  // Gültigkeit laut Feed: außerhalb davon zeigt die App nichts an (Lizenzbedingung)
  if (files['feed_info.txt']) {
    parseCSV(files['feed_info.txt'], (r) => {
      if (r.feed_start_date) meta.feedStart = r.feed_start_date;
      if (r.feed_end_date) meta.feedEnd = r.feed_end_date;
      if (r.feed_version) meta.feedVersion = r.feed_version;
    });
  }
  const dayFiles = {};
  const bySig = new Map();
  for (const k of dates) {
    if ((meta.feedStart && k < meta.feedStart) || (meta.feedEnd && k > meta.feedEnd)) active.get(k).clear();
    const sig = [...active.get(k)].sort().join('|');
    let key = bySig.get(sig);
    if (!key) {
      // Feed-Version mit hashen: service_ids wie "T0" kommen in mehreren Jahresfahrplänen vor
      key = sig ? hash((meta.feedVersion || '') + (meta.feedStart || '') + '#' + sig) : 'leer';
      bySig.set(sig, key);
      const set = active.get(k);
      // Format v2: p = Stationsfolgen, o = Zeitprofile [ank0,ab0,ank1,ab1,…],
      //            t = [Linie, Ziel, gtfs_trip_id, Muster, Profil, Startzeit]
      // q = Steige je Muster (nur wenn bekannt; Index wie p)
      const pIdx = new Map(), oIdx = new Map(), p = [], q = [], o = [], tList = [];
      for (const [id, t] of trips) {
        if (!t.ok || !set.has(t.s)) continue;
        let pi = pIdx.get(t.pat);
        if (pi === undefined) {
          pi = p.length; pIdx.set(t.pat, pi);
          const [sts, pls] = t.pat.split('#');
          p.push(sts.split(',').map(Number));
          q.push(pls ? pls.split('|') : 0);
        }
        let oi = oIdx.get(t.prof); if (oi === undefined) { oi = o.length; oIdx.set(t.prof, oi); o.push(t.prof.split(',').map(Number)); }
        // nur Kandidaten behalten, die an diesem Tagestyp auch fahren
        // (Kalender der Weiterfahrt – z. B. „TraCal_31“ – muss an diesem Tag gelten, falls angegeben)
        const nx = t.next && [...new Set(t.next.filter(([n, svc]) => set.has(trips.get(n).s) && (!svc || set.has(svc))).map(([n]) => n))];
        tList.push(nx && nx.length ? [t.r, t.h, id, pi, oi, t.start, nx.join('|')] : [t.r, t.h, id, pi, oi, t.start]);
      }
      tList.sort((a, b) => a[5] - b[5]);
      dayFiles[key] = { v: 2, p, q, o, t: tList };
      log(`Tagestyp ${key}: ${tList.length} Fahrten, ${p.length} Muster, ${o.length} Zeitprofile`);
    }
    meta.days[k] = key;
  }

  return {
    meta,
    stations: { s: stations.map((s) => [s.name, round5(s.lat), round5(s.lon), s.key]), r: routes },
    dayFiles,
    stopMap,
  };
}

const round5 = (x) => Math.round(x * 1e5) / 1e5;

/**
 * Mehrere Feeds (z. B. Fahrplanjahr 2026 + 2027) zu einem Datensatz zusammenführen.
 * Für jeden Tag gilt der Feed, dessen Gültigkeitszeitraum ihn enthält (bei Überlappung der neueste).
 */
export function mergeBuilds(outs) {
  return contentKeys(outs.length === 1 ? outs[0] : mergeInner(outs));
}

/**
 * Tagesdateien nach ihrem Inhalt benennen. Die App speichert sie dauerhaft im Cache –
 * ändert sich der Inhalt (z. B. durch eine verbesserte Aufbereitung), muss sich auch der Name ändern,
 * sonst nutzt das Handy weiter die alte Datei.
 */
export function contentKeys(out) {
  const rename = {}; const files = {};
  for (const [k, f] of Object.entries(out.dayFiles)) {
    const nk = hash(JSON.stringify(f));
    rename[k] = nk; files[nk] = f;
  }
  const days = {};
  for (const [d, k] of Object.entries(out.meta.days)) days[d] = rename[k] || k;
  return { ...out, meta: { ...out.meta, days }, dayFiles: files };
}

function mergeInner(outs) {
  // neuester Feed zuerst → seine Namen/Linien gewinnen
  outs = [...outs].sort((a, b) => (b.meta.feedStart || '').localeCompare(a.meta.feedStart || ''));
  const stations = [], sIdx = new Map(), routes = [], rIdx = new Map(), stopMap = {}, dayFiles = {};
  const maps = outs.map((o) => {
    const sm = o.stations.s.map((s) => {
      let i = sIdx.get(s[3]);
      if (i === undefined) { i = stations.length; sIdx.set(s[3], i); stations.push(s); }
      return i;
    });
    const rm = o.stations.r.map((r) => {
      let i = rIdx.get(r[0]);
      if (i === undefined) { i = routes.length; rIdx.set(r[0], i); routes.push(r); }
      return i;
    });
    for (const [id, i] of Object.entries(o.stopMap)) if (stopMap[id] === undefined) stopMap[id] = sm[i];
    return { sm, rm };
  });
  // Tagesdateien je Feed auf gemeinsame Indizes umschreiben
  const remapped = outs.map((o, n) => {
    const { sm, rm } = maps[n]; const files = {};
    for (const [k, f] of Object.entries(o.dayFiles)) {
      files[k] = { p: f.p.map((pat) => pat.map((i) => sm[i])), q: f.q || f.p.map(() => 0), o: f.o, t: f.t.map((t) => [rm[t[0]], ...t.slice(1)]) };
    }
    return files;
  });
  const covers = (o, d) => (!o.meta.feedStart || d >= o.meta.feedStart) && (!o.meta.feedEnd || d <= o.meta.feedEnd) && o.meta.days[d];
  const base = outs[0].meta;
  const meta = { ...base, days: {}, feeds: outs.map((o) => ({ layer: o.meta.layer, start: o.meta.feedStart, end: o.meta.feedEnd, version: o.meta.feedVersion })) };
  // Gültigkeit der App = Bus-Ebene (sonst alle)
  const main = outs.filter((o) => o.meta.layer !== 'bahn').length ? outs.filter((o) => o.meta.layer !== 'bahn') : outs;
  meta.feedStart = main.map((o) => o.meta.feedStart).filter(Boolean).sort()[0];
  meta.feedEnd = main.map((o) => o.meta.feedEnd).filter(Boolean).sort().pop();
  meta.from = outs.map((o) => o.meta.from).sort()[0];
  meta.to = outs.map((o) => o.meta.to).sort().pop();
  const layers = [...new Set(outs.map((o) => o.meta.layer || 'bus'))];
  const allDays = [...new Set(outs.flatMap((o) => Object.keys(o.meta.days)))].sort();
  for (const d of allDays) {
    // je Ebene (Bus, Bahn) der gültige Feed; mehrere Ebenen werden kombiniert
    const parts = [];
    for (const L of layers) {
      const n = outs.findIndex((o) => (o.meta.layer || 'bus') === L && covers(o, d));
      if (n >= 0) parts.push([n, outs[n].meta.days[d]]);
    }
    const key = parts.length === 1 ? parts[0][1] : parts.length ? hash(parts.map(([n, k]) => n + ':' + k).join('+')) : 'leer';
    meta.days[d] = key;
    if (dayFiles[key]) continue;
    if (!parts.length) { dayFiles[key] = { v: 2, p: [], q: [], o: [], t: [] }; continue; }
    const f = { v: 2, p: [], q: [], o: [], t: [] };
    for (const [n, k] of parts) {
      const src = remapped[n][k]; const pOff = f.p.length, oOff = f.o.length;
      f.p.push(...src.p); f.q.push(...src.q); f.o.push(...src.o);
      for (const t of src.t) f.t.push([t[0], t[1], t[2], t[3] + pOff, t[4] + oOff, ...t.slice(5)]);
    }
    f.t.sort((a, b) => a[5] - b[5]);
    dayFiles[key] = f;
  }
  return { meta, stations: { s: stations, r: routes }, dayFiles, stopMap };
}
