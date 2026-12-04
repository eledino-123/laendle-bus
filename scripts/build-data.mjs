// Lädt die VMOBIL-GTFS-Feeds und erzeugt die kompakten JSON-Dateien unter data/.
// Aufruf:  GTFS_URL="https://…/gtfs.zip" node scripts/build-data.mjs
//      oder node scripts/build-data.mjs gtfs/            (alle ZIP-Dateien im Ordner)
//      oder node scripts/build-data.mjs gtfs/datei.zip   (diese und alle anderen ZIPs im selben Ordner)
// Mehrere ZIPs (z. B. Fahrplan 2026 + 2027) werden zusammengeführt: Für jeden Tag gilt der passende Fahrplan.
// Optional: DAYS=28 (wie viele Tage ab heute vorberechnet werden)
//
// Benötigt das Kommandozeilen-Tool `unzip` (auf GitHub-Runnern vorhanden).

import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFromGTFS, mergeBuilds } from '../js/gtfs-build.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'data');
const work = mkdtempSync(join(tmpdir(), 'gtfs-'));

// ---------- Quellen sammeln ----------
const zips = [];
const arg = process.argv[2];
if (arg) {
  const dir = existsSync(arg) && statSync(arg).isDirectory() ? arg : dirname(arg);
  for (const f of readdirSync(dir).sort()) if (f.toLowerCase().endsWith('.zip')) zips.push(join(dir, f));
}
if (process.env.GTFS_URL) {
  console.log('Lade GTFS …');
  const res = await fetch(process.env.GTFS_URL);
  if (!res.ok) { console.error(`Download fehlgeschlagen: HTTP ${res.status}`); process.exit(1); }
  const p = join(work, 'download.zip');
  writeFileSync(p, Buffer.from(await res.arrayBuffer()));
  zips.push(p);
}
if (!zips.length) {
  console.error('Keine Quelle: GTFS_URL setzen oder Ordner/ZIP-Datei übergeben.');
  process.exit(1);
}

// ---------- jede ZIP einzeln umwandeln ----------
const start = new Date();
const days = +(process.env.DAYS || 28);
const outs = [];
zips.forEach((zip, n) => {
  console.log(`\n== ${zip}`);
  const x = join(work, 'x' + n);
  execFileSync('unzip', ['-o', '-q', zip, '-d', x]);
  let dir = x;
  if (!existsSync(join(dir, 'stops.txt'))) {
    const sub = readdirSync(dir).find((d) => existsSync(join(dir, d, 'stops.txt')));
    if (!sub) { console.error('stops.txt nicht gefunden – übersprungen'); return; }
    dir = join(dir, sub);
  }
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : undefined);
  const files = {};
  for (const f of ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt', 'calendar.txt', 'calendar_dates.txt', 'feed_info.txt', 'transfers.txt']) files[f] = read(f);
  const out = buildFromGTFS(files, {
    start, days,
    // Vorarlberg + Rand (Lindau, Buchs SG, St. Anton) – schneidet österreichweite Bahndaten zu
    bbox: [46.80, 9.35, 47.70, 10.35],
    source: 'Datenquelle: Mobilitätsverbünde Österreich OG – data.mobilitaetsverbuende.at',
    log: (m) => console.log(m),
  });
  console.log(`Gültig: ${out.meta.feedStart || '?'} – ${out.meta.feedEnd || '?'}`);
  outs.push(out);
  rmSync(x, { recursive: true, force: true });
});
if (!outs.length) { console.error('Keine verwertbaren Daten.'); process.exit(1); }

const out = mergeBuilds(outs);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'day'), { recursive: true });
writeFileSync(join(outDir, 'meta.json'), JSON.stringify(out.meta));
writeFileSync(join(outDir, 'stations.json'), JSON.stringify(out.stations));
writeFileSync(join(outDir, 'stopmap.json'), JSON.stringify(out.stopMap));
for (const [k, v] of Object.entries(out.dayFiles)) writeFileSync(join(outDir, 'day', k + '.json'), JSON.stringify(v));
rmSync(work, { recursive: true, force: true });
console.log(`\nFertig: ${outs.length} Feed(s), ${out.stations.s.length} Haltestellen, ${Object.keys(out.dayFiles).length} Tagestypen für ${out.meta.from}–${out.meta.to}`);
