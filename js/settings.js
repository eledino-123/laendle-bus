// Einstellungen & Favoriten – lokal im Gerät (localStorage).
const KEY = 'vbus.settings.v1';
const FKEY = 'vbus.favs.v1';

export const ACCENTS = [
  ['Ozean', '#0A84FF'], ['Lagune', '#00A7A0'], ['Wald', '#2FA35B'], ['Sonne', '#F2A20C'],
  ['Koralle', '#FF5E57'], ['Beere', '#D6336C'], ['Flieder', '#8E5CF7'], ['Graphit', '#5B6573'],
  ['Mint', '#2DD4BF'], ['Gold', '#C9A227'], ['Kirsche', '#E11D48'], ['Indigo', '#4F46E5'],
];

// Hintergrund-Stimmungen (nur Liquid Glass): drei weiche Farbflächen
export const BACKGROUNDS = [
  ['accent', 'Akzent'], ['aurora', 'Polarlicht'], ['sunset', 'Abendrot'], ['ocean', 'Ozean'],
  ['forest', 'Wald'], ['candy', 'Bonbon'], ['mono', 'Grau'], ['none', 'Ohne'],
];

// Fertige Designs: setzen mehrere Einstellungen auf einmal
export const PRESETS = [
  { id: 'classic', name: 'Klassisch', set: { style: 'glass', theme: 'auto', accent: '#0A84FF', bg: 'accent', radius: 22, font: 'system', blur: 20, glass: 60, lineColors: 'line' } },
  { id: 'midnight', name: 'Mitternacht', set: { style: 'glass', theme: 'dark', accent: '#8E5CF7', bg: 'aurora', radius: 26, font: 'system', blur: 28, glass: 45, lineColors: 'line' } },
  { id: 'sunny', name: 'Sonnig', set: { style: 'glass', theme: 'light', accent: '#F2A20C', bg: 'sunset', radius: 28, font: 'rounded', blur: 22, glass: 70, lineColors: 'line' } },
  { id: 'oled', name: 'OLED', set: { style: 'oled', theme: 'dark', accent: '#2DD4BF', bg: 'none', radius: 18, font: 'system', lineColors: 'line' } },
  { id: 'paper', name: 'Papier', set: { style: 'matte', theme: 'light', accent: '#5B6573', bg: 'none', radius: 14, font: 'serif', lineColors: 'mono' } },
  { id: 'neon', name: 'Neon', set: { style: 'glass', theme: 'dark', accent: '#E11D48', bg: 'candy', radius: 30, font: 'rounded', blur: 24, glass: 40, lineColors: 'accent' } },
  { id: 'forest', name: 'Waldweg', set: { style: 'glass', theme: 'auto', accent: '#2FA35B', bg: 'forest', radius: 20, font: 'rounded', blur: 18, glass: 60, lineColors: 'line' } },
  { id: 'terminal', name: 'Terminal', set: { style: 'oled', theme: 'dark', accent: '#2FA35B', bg: 'none', radius: 8, font: 'mono', lineColors: 'accent' } },
];

const defaults = {
  // Aussehen
  style: 'glass',      // glass | matte | oled
  theme: 'auto',       // auto | light | dark
  accent: '#0A84FF',
  bg: 'accent',        // siehe BACKGROUNDS
  bgMotion: true,      // Hintergrund bewegt sich langsam
  blur: 20,            // Glas-Unschärfe in px (0–40)
  glass: 60,           // Glas-Deckkraft in % (20–95)
  radius: 22,          // Eckenradius in px (6–34)
  cardSize: 'm',       // s | m | l
  density: 'normal',   // compact | normal | airy
  font: 'system',      // system | rounded | serif | mono
  fontScale: 1,        // 0.85 – 1.3
  boldTitles: true,    // kräftige Überschriften
  lineColors: 'line',  // line | accent | mono
  tabLabels: true,     // Beschriftung in der Leiste unten
  motionLevel: 'full', // full | subtle | off
  greeting: true,      // „Guten Morgen, …“ auf der Startseite
  name: '',
  journeyBar: true,    // Zeitstrahl in Verbindungen
  countdown: true,     // „in 5 min“ statt Uhrzeit
  // Verhalten
  startTab: 'route',   // route | abfahrten
  walkPace: 'normal',  // slow | normal | fast
  startBuffer: 2,      // Minuten Puffer an der ersten Haltestelle
  haptics: true,
  rtUrl: '',
  demoLive: true,
};

const stored = safeParse(localStorage.getItem(KEY));
// Migration älterer Einstellungen
if (stored.motion === false && !stored.motionLevel) stored.motionLevel = 'off';
delete stored.motion;
export const settings = { ...defaults, ...stored };
export const favs = { stations: [], lines: [], routes: [], recent: [], recentPlaces: [], ...safeParse(localStorage.getItem(FKEY)) };

function safeParse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }

const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);
const persist = () => localStorage.setItem(KEY, JSON.stringify(settings));

export function setSetting(k, v) {
  settings[k] = v;
  persist(); applySettings();
  listeners.forEach((fn) => fn(k, v));
}
export function setSettings(obj) {
  Object.assign(settings, obj);
  persist(); applySettings();
}
/** Nur das Aussehen zurücksetzen (Verhalten, Live-Feed und Name bleiben) */
export function resetSettings() {
  const keep = { startTab: settings.startTab, haptics: settings.haptics, rtUrl: settings.rtUrl, demoLive: settings.demoLive, name: settings.name, walkPace: settings.walkPace, startBuffer: settings.startBuffer };
  Object.assign(settings, defaults, keep);
  persist(); applySettings();
}
export function saveFavs() { localStorage.setItem(FKEY, JSON.stringify(favs)); }

export function toggleFav(list, item, eq = (a, b) => a === b) {
  const i = favs[list].findIndex((x) => eq(x, item));
  if (i >= 0) favs[list].splice(i, 1); else favs[list].push(item);
  saveFavs();
  return i < 0;
}
export function pushRecent(key) {
  favs.recent = [key, ...favs.recent.filter((k) => k !== key)].slice(0, 8);
  saveFavs();
}

// ---------- Anwenden ----------
const mq = matchMedia('(prefers-color-scheme: dark)');
mq.addEventListener('change', () => settings.theme === 'auto' && applySettings());

export function hexToRgb(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function contrastText(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.42 ? '#111' : '#fff';
}
export const isDark = () => settings.style === 'oled' || settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches);

export function applySettings() {
  const root = document.documentElement;
  const dark = isDark();
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.style = settings.style;
  root.dataset.card = settings.cardSize;
  root.dataset.density = settings.density;
  root.dataset.motion = settings.motionLevel === 'off' ? 'off' : 'on';
  root.dataset.motionLevel = settings.motionLevel;
  root.dataset.bg = settings.bg;
  root.dataset.bgMotion = settings.bgMotion && settings.motionLevel !== 'off' ? 'on' : 'off';
  root.dataset.font = settings.font;
  root.dataset.titles = settings.boldTitles ? 'bold' : 'light';
  root.dataset.tablabels = settings.tabLabels ? 'on' : 'off';
  const s = root.style;
  s.setProperty('--accent', settings.accent);
  s.setProperty('--accent-rgb', hexToRgb(settings.accent).join(','));
  s.setProperty('--on-accent', contrastText(settings.accent));
  s.setProperty('--font-scale', settings.fontScale);
  s.setProperty('--radius', settings.radius + 'px');
  s.setProperty('--blur', settings.blur + 'px');
  s.setProperty('--ga', settings.glass / 100);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = settings.style === 'oled' ? '#000000' : dark ? '#0b0d12' : '#eef1f6';
}
