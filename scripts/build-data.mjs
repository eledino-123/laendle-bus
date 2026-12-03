// Lädt den VMOBIL-GTFS-Feed und erzeugt die kompakten JSON-Dateien unter data/.
// Aufruf:  GTFS_URL="https://…/gtfs.zip" node scripts/build-data.mjs
//      oder node scripts/build-data.mjs ./pfad/zu/gtfs.zip
// Optional: DAYS=28 (wie viele Tage ab heute vorberechnet werden)
//
// Benötigt das Kommandozeilen-Tool `unzip` (auf GitHub-Runnern vorhanden).

import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFromGTFS } from '../js/gtfs-build.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'data');
const src = process.argv[2] || process.env.GTFS_URL;
if (!src) {
  console.error('Keine Quelle: GTFS_URL setzen oder Pfad zur ZIP-Datei übergeben.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'gtfs-'));
let zipPath = src;
if (/^https?:\/\//.test(src)) {
  console.log('Lade GTFS …');
  const res = await fetch(src);
  if (!res.ok) { console.error(`Download fehlgeschlagen: HTTP ${res.status}`); process.exit(1); }
  zipPath = join(work, 'gtfs.zip');
  writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
}
execFileSync('unzip', ['-o', '-q', zipPath, '-d', join(work, 'x')]);

// Manche Feeds liegen in einem Unterordner
let dir = join(work, 'x');
if (!existsSync(join(dir, 'stops.txt'))) {
  const sub = readdirSync(dir).find((d) => existsSync(join(dir, d, 'stops.txt')));
  if (!sub) { console.error('stops.txt nicht gefunden'); process.exit(1); }
  dir = join(dir, sub);
}
const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : undefined);
const files = {};
for (const f of ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt', 'calendar.txt', 'calendar_dates.txt', 'feed_info.txt']) files[f] = read(f);

const out = buildFromGTFS(files, {
  start: new Date(),
  days: +(process.env.DAYS || 28),
  source: 'Datenquelle: Mobilitätsverbünde Österreich OG – data.mobilitaetsverbuende.at',
  log: (m) => console.log(m),
});

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'day'), { recursive: true });
writeFileSync(join(outDir, 'meta.json'), JSON.stringify(out.meta));
writeFileSync(join(outDir, 'stations.json'), JSON.stringify(out.stations));
writeFileSync(join(outDir, 'stopmap.json'), JSON.stringify(out.stopMap));
for (const [k, v] of Object.entries(out.dayFiles)) writeFileSync(join(outDir, 'day', k + '.json'), JSON.stringify(v));
rmSync(work, { recursive: true, force: true });
console.log(`Fertig: ${Object.keys(out.dayFiles).length} Tagestypen für ${out.meta.from}–${out.meta.to}`);
