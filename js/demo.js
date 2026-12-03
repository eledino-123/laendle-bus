// Demo-Netz: echte Orte in Vorarlberg, aber ERFUNDENE Linien und Fahrzeiten.
// Wird nur verwendet, solange noch keine echten Daten unter data/ liegen.
// Erzeugt GTFS-Text und schickt ihn durch denselben Builder wie die echten Daten.

import { buildFromGTFS } from './gtfs-build.js';

const S = {
  BRB: ['Bregenz Bahnhof', 47.5031, 9.7471],
  BRL: ['Bregenz Landhaus', 47.5005, 9.7420],
  BRK: ['Bregenz Kornmarkt', 47.5050, 9.7490],
  LOC: ['Lochau Zentrum', 47.5300, 9.7500],
  HOE: ['Hörbranz Zentrum', 47.5530, 9.7550],
  HAR: ['Hard Zentrum', 47.4893, 9.6905],
  FUS: ['Fußach Zentrum', 47.4790, 9.6640],
  HOC: ['Höchst Rheinstraße', 47.4600, 9.6400],
  LAU: ['Lauterach Zentrum', 47.4767, 9.7302],
  WOL: ['Wolfurt Bahnhof', 47.4660, 9.7340],
  KEN: ['Kennelbach Zentrum', 47.4800, 9.7650],
  SCH: ['Schwarzach Zentrum', 47.4495, 9.7580],
  DOB: ['Dornbirn Bahnhof', 47.4146, 9.7397],
  DOM: ['Dornbirn Marktplatz', 47.4140, 9.7440],
  DOH: ['Dornbirn Hatlerdorf', 47.4010, 9.7300],
  DOF: ['Dornbirn FH', 47.4067, 9.7440],
  LUS: ['Lustenau Kirchplatz', 47.4268, 9.6587],
  LUM: ['Lustenau Millennium Park', 47.4380, 9.6620],
  HOH: ['Hohenems Bahnhof', 47.3637, 9.6853],
  ALT: ['Altach Zentrum', 47.3500, 9.6500],
  GOE: ['Götzis Bahnhof', 47.3343, 9.6390],
  KOB: ['Koblach Zentrum', 47.3270, 9.6050],
  RAN: ['Rankweil Marktplatz', 47.2715, 9.6430],
  RAB: ['Rankweil Bahnhof', 47.2760, 9.6290],
  FEB: ['Feldkirch Bahnhof', 47.2410, 9.6040],
  FEM: ['Feldkirch Montfortplatz', 47.2370, 9.5990],
  FRA: ['Frastanz Zentrum', 47.2180, 9.6290],
  NEN: ['Nenzing Zentrum', 47.1850, 9.7050],
  NUE: ['Nüziders Zentrum', 47.1700, 9.8000],
  BLB: ['Bludenz Bahnhof', 47.1547, 9.8222],
  BUE: ['Bürs Zentrum', 47.1490, 9.8050],
  SCB: ['Schruns Bahnhof', 47.0800, 9.9180],
  EGG: ['Egg Gemeindeamt', 47.4320, 9.8970],
  AND: ['Andelsbuch Zentrum', 47.4120, 9.8930],
  BEZ: ['Bezau Dorf', 47.3840, 9.9010],
  ALB: ['Alberschwende Dorf', 47.4500, 9.8300],
};

// [Kurzname, Langname, Farbe, Takt Minuten, Haltefolge]
const L = [
  ['1', 'Bregenz – Hörbranz', 'E2001A', 15, ['BRB', 'BRK', 'LOC', 'HOE']],
  ['2', 'Bregenz – Hard – Höchst', '0072BB', 15, ['BRB', 'BRL', 'HAR', 'FUS', 'HOC']],
  ['10', 'Bregenz – Dornbirn', '00965E', 15, ['BRB', 'LAU', 'WOL', 'SCH', 'DOB']],
  ['12', 'Dornbirn – Lustenau', 'F39200', 15, ['DOB', 'DOM', 'LUS', 'LUM']],
  ['20', 'Dornbirn – Feldkirch', '7A2E8C', 30, ['DOB', 'DOH', 'HOH', 'ALT', 'GOE', 'KOB', 'RAN', 'FEB']],
  ['50', 'Feldkirch – Bludenz', 'C2185B', 30, ['FEB', 'FEM', 'FRA', 'NEN', 'NUE', 'BLB']],
  ['85', 'Bludenz – Schruns', '00838F', 30, ['BLB', 'BUE', 'SCB']],
  ['40', 'Dornbirn – Bezau', '5D7F00', 30, ['DOB', 'DOF', 'ALB', 'EGG', 'AND', 'BEZ']],
  ['22', 'Bregenz – Kennelbach – Schwarzach', '8D6E63', 30, ['BRB', 'KEN', 'SCH']],
  ['55', 'Rankweil – Feldkirch', '3949AB', 30, ['RAB', 'RAN', 'FEM', 'FEB']],
];

function dist(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toR, dLon = (b[2] - a[2]) * toR;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const hh = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
};

export function demoGTFS() {
  const stops = ['stop_id,stop_name,stop_lat,stop_lon'];
  for (const [id, s] of Object.entries(S)) stops.push(`${id},${s[0]},${s[1]},${s[2]}`);
  const routes = ['route_id,route_short_name,route_long_name,route_type,route_color,route_text_color'];
  const trips = ['route_id,service_id,trip_id,trip_headsign'];
  const st = ['trip_id,arrival_time,departure_time,stop_id,stop_sequence'];
  const cal = ['service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'WK,1,1,1,1,1,0,0,20200101,20991231', 'WE,0,0,0,0,0,1,1,20200101,20991231'];

  L.forEach(([short, long, color, headway, seq], li) => {
    const rid = 'R' + short;
    routes.push(`${rid},${short},${long},3,${color},FFFFFF`);
    for (const dir of [0, 1]) {
      const path = dir ? [...seq].reverse() : seq;
      for (const svc of ['WK', 'WE']) {
        const hw = svc === 'WE' ? headway * 2 : headway;
        const first = 5 * 3600 + 20 * 60 + ((li * 7 + dir * 4) % hw) * 60;
        let n = 0;
        for (let t0 = first; t0 <= 24 * 3600 + 30 * 60; t0 += hw * 60) {
          // abends nur noch halber Takt
          if (t0 > 21 * 3600 && ((t0 - first) / (hw * 60)) % 2 === 1) continue;
          const tid = `${rid}-${dir}-${svc}-${n++}`;
          trips.push(`${rid},${svc},${tid},${S[path[path.length - 1]][0]}`);
          let t = t0;
          path.forEach((sid, k) => {
            if (k > 0) t += Math.max(120, Math.round((dist(S[path[k - 1]], S[sid]) * 1.35) / 8.5 / 60) * 60);
            const dep = k > 0 && k < path.length - 1 ? t + 0 : t;
            st.push(`${tid},${hh(t)},${hh(dep)},${sid},${k + 1}`);
          });
        }
      }
    }
  });
  return {
    'stops.txt': stops.join('\n'),
    'routes.txt': routes.join('\n'),
    'trips.txt': trips.join('\n'),
    'stop_times.txt': st.join('\n'),
    'calendar.txt': cal.join('\n'),
  };
}

export function buildDemo() {
  const start = new Date(); start.setDate(start.getDate() - 1);
  return buildFromGTFS(demoGTFS(), { start, days: 9, demo: true, source: 'Demo-Daten (erfunden)' });
}

// Simulierte Verspätung (nur Demo): deterministisch je Fahrt, in Sekunden
export function demoDelay(tripId) {
  let h = 0;
  for (let i = 0; i < tripId.length; i++) h = (h * 31 + tripId.charCodeAt(i)) | 0;
  const r = Math.abs(h) % 100;
  if (r < 55) return 0;
  if (r < 80) return 60 * (1 + (r % 3));
  if (r < 95) return 60 * (3 + (r % 6));
  return 60 * (10 + (r % 8));
}
