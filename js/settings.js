// Einstellungen & Favoriten – lokal im Gerät (localStorage).
const KEY = 'vbus.settings.v1';
const FKEY = 'vbus.favs.v1';

export const ACCENTS = [
  ['Ozean', '#0A84FF'], ['Lagune', '#00A7A0'], ['Wald', '#2FA35B'], ['Sonne', '#F2A20C'],
  ['Koralle', '#FF5E57'], ['Beere', '#D6336C'], ['Flieder', '#8E5CF7'], ['Graphit', '#5B6573'],
];

const defaults = {
  style: 'glass',      // glass | matte
  theme: 'auto',       // auto | light | dark
  accent: '#0A84FF',
  cardSize: 'm',       // s | m | l
  density: 'normal',   // compact | normal | airy
  fontScale: 1,        // 0.85 – 1.3
  motion: true,
  rtUrl: '',
  demoLive: true,
  countdown: true,     // „in 5 min“ statt Uhrzeit
};

export const settings = { ...defaults, ...safeParse(localStorage.getItem(KEY)) };
export const favs = { stations: [], lines: [], routes: [], recent: [], ...safeParse(localStorage.getItem(FKEY)) };

function safeParse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }

const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);

export function setSetting(k, v) {
  settings[k] = v;
  localStorage.setItem(KEY, JSON.stringify(settings));
  applySettings();
  listeners.forEach((fn) => fn(k, v));
}
export function resetSettings() {
  Object.assign(settings, defaults);
  localStorage.setItem(KEY, JSON.stringify(settings));
  applySettings();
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

function hexToRgb(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function contrastText(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.42 ? '#111' : '#fff';
}

export function applySettings() {
  const root = document.documentElement;
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.style = settings.style;
  root.dataset.card = settings.cardSize;
  root.dataset.density = settings.density;
  root.dataset.motion = settings.motion ? 'on' : 'off';
  root.style.setProperty('--accent', settings.accent);
  root.style.setProperty('--accent-rgb', hexToRgb(settings.accent).join(','));
  root.style.setProperty('--on-accent', contrastText(settings.accent));
  root.style.setProperty('--font-scale', settings.fontScale);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#0b0d12' : '#eef1f6';
}
