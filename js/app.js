import { D, initData, searchStations, nearbyStations, departures, getWindow, tripStops, platformAt, midnight, secOfDay, dataStatus, distance } from './data.js';
import { findJourneys, stationsAround } from './router.js';
import { searchAddresses, isPlaceKey, parsePlaceKey } from './places.js';
import { refreshRealtime, delayFor, isCancelled, rtState } from './realtime.js';
import { settings, favs, setSetting, setSettings, resetSettings, applySettings, toggleFav, pushRecent, saveFavs, ACCENTS, BACKGROUNDS, PRESETS, contrastText } from './settings.js';
import { parseDateKey, dateKey } from './gtfs-build.js';

applySettings();

// ============ Hilfen ============
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
let timers = [];
const every = (ms, fn) => timers.push(setInterval(fn, ms));
const clearTimers = () => { timers.forEach(clearInterval); timers = []; };

const hm = (sec) => {
  sec = ((Math.round(sec / 60) * 60) % 86400 + 86400) % 86400;
  return String(Math.floor(sec / 3600)).padStart(2, '0') + ':' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
};
const nowSec = () => secOfDay();
const durTxt = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
function relTxt(sec) {
  const m = Math.round((sec - nowSec()) / 60);
  if (m <= 0) return '<span class="now">jetzt</span>';
  if (m < 60 && settings.countdown) return `${m}<small>min</small>`;
  const day = Math.floor(sec / 86400);
  return day > 0 ? `<small class="dayw">${dayWord(day)}</small>${hm(sec)}` : hm(sec);
}
/** „morgen“ / Wochentag für Tag-Versatz relativ zu heute */
function dayWord(offset, long = false) {
  if (offset === 1) return long ? 'Morgen' : 'morgen';
  const d = new Date(); d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('de-AT', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short' });
}
function delayBadge(d) {
  if (d === null || d === undefined) return '';
  const m = Math.round(d / 60);
  if (m <= 0) return '<span class="delay ok">pünktlich</span>';
  return `<span class="delay ${m >= 5 ? 'very' : 'late'}">+${m}</span>`;
}
function lineVars(route) {
  // Personalisierung: Linienfarben original, in Akzentfarbe oder schlicht einfarbig
  if (settings.lineColors === 'accent') return '';
  if (settings.lineColors === 'mono') return '--lc:var(--text);--lt:var(--bg)';
  if (!route || !route.color) return '';
  return `--lc:${route.color};--lt:${route.text && route.text !== '#' ? route.text : contrastText(route.color)}`;
}
const isRail = (route) => route && (route.type === 2 || (route.type >= 100 && route.type <= 117));
/** „Steig A“ für Busse, „Gleis 3“ für Züge */
const platLabel = (route, p) => (isRail(route) ? 'Gleis ' : 'Steig ') + p;
const lineBadge = (route, cls = '') => `<span class="line ${cls}" style="${lineVars(route)}">${esc(route?.short || '?')}</span>`;

const I = {
  star: '<svg viewBox="0 0 24 24"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  loc: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="3.5" width="12" height="9" rx="2.5"/><path d="M12 12.5V21M9 21h6M9 8h6"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M8 4v15M8 4 4.5 7.5M8 4l3.5 3.5M16 20V5m0 15-3.5-3.5M16 20l3.5-3.5"/></svg>',
  walk: '<svg viewBox="0 0 24 24"><circle cx="13" cy="4.5" r="1.8"/><path d="m9 21 2.5-6.5L14 17v4M8 11l3-4 3 2 3 3M11.5 14.5 12 9"/></svg>',
  bus: '<svg viewBox="0 0 24 24"><path d="M5 16V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"/><path d="M5 11h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24" style="width:18px;height:18px"><path d="m9 6 6 6-6 6"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>',
  route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
};

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}
/**
 * Haptisches Feedback.
 * Android/Chrome: navigator.vibrate. iPhone (Safari kennt vibrate nicht): ab iOS 18 löst das Umschalten
 * eines System-Schalters (<input type="checkbox" switch>) ein spürbares Tippen aus – den schalten wir unsichtbar.
 */
let hapticLabel = null;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function haptic() {
  if (!settings.haptics) return;
  if (!isIOS && navigator.vibrate) { navigator.vibrate(8); return; }
  try {
    if (!hapticLabel) {
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.id = 'haptic-switch'; inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true');
      const lab = document.createElement('label');
      lab.htmlFor = inp.id; lab.setAttribute('aria-hidden', 'true');
      const hide = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      inp.style.cssText = hide; lab.style.cssText = hide;
      document.body.append(inp, lab);
      hapticLabel = lab;
    }
    hapticLabel.click();
  } catch { /* kein Haptik-Support – egal */ }
}
/**
 * Hintergrund sperren, solange ein Fenster offen ist (iOS scrollt sonst die Seite dahinter mit).
 * Die Seite wird fixiert und beim Schließen an dieselbe Stelle zurückgesetzt.
 */
let scrollLocked = false, lockedY = 0;
const overlayOpen = () => !!document.querySelector('.news-root:not(.out)') || !!document.querySelector('#sheet-root .sheet:not(.out)');
function lockScroll() {
  if (scrollLocked) return;
  scrollLocked = true; lockedY = window.scrollY;
  Object.assign(document.body.style, { position: 'fixed', top: `-${lockedY}px`, left: '0', right: '0', overflow: 'hidden' });
}
/** Gibt nur frei, wenn wirklich kein Fenster mehr offen ist – so kann die Seite nie „festhängen“ */
function unlockScroll() {
  if (!scrollLocked || overlayOpen()) return;
  scrollLocked = false;
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', overflow: '' });
  window.scrollTo(0, lockedY);
}
/** Tageszeit-Gruß für die Startseite */
function greetingText() {
  const h = new Date().getHours();
  const g = h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 14 ? 'Mahlzeit' : h < 18 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht';
  return settings.name ? `${g}, ${settings.name}` : g;
}
/** Gleitende Markierung in der Tab-Leiste auf den aktiven Tab setzen */
function moveTabIndicator() {
  const on = $('.tabbar a.on'), ind = $('.tab-ind');
  if (!ind) return;
  if (!on) { ind.style.width = '0'; return; }
  ind.style.left = on.offsetLeft + 'px'; ind.style.width = on.offsetWidth + 'px';
}
addEventListener('resize', () => moveTabIndicator());

// Segment-Schalter mit gleitender Pille
function seg(name, options, value) {
  return `<div class="seg card" data-seg="${name}">${options.map(([v, l]) => `<button data-v="${esc(v)}" class="${String(v) === String(value) ? 'on' : ''}">${esc(l)}</button>`).join('')}<span class="pill"></span></div>`;
}
function layoutSegs(root = document) {
  $$('.seg', root).forEach((s) => {
    const on = $('button.on', s), pill = $('.pill', s);
    if (on && pill) { pill.style.left = on.offsetLeft + 'px'; pill.style.width = on.offsetWidth + 'px'; }
  });
}
addEventListener('resize', () => layoutSegs());

// ============ Standort ============
const geo = { pos: null, pending: null };
function locate() {
  if (geo.pending) return geo.pending;
  geo.pending = new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Kein GPS'));
    navigator.geolocation.getCurrentPosition(
      (p) => { geo.pos = { lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() }; res(geo.pos); },
      (e) => rej(e), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }).finally(() => { geo.pending = null; });
  return geo.pending;
}
async function geoGranted() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; }
}

// ============ Sheet (Haltestellen-Auswahl) ============
/**
 * Auswahl-Sheet für Haltestellen und Adressen.
 * Ergebnis: { key, name, station? } – key ist Stations-Schlüssel, "@lat,lon|Name" oder "@here"; null bei Abbruch.
 */
function openPicker(title, { here = false } = {}) {
  return new Promise((resolve) => {
    const root = $('#sheet-root'); lockScroll();
    root.innerHTML = `<div class="sheet-bg"></div>
      <div class="sheet card"><div class="grab"></div>
        <div class="top"><h1 class="sm">${esc(title)}</h1><button class="icon-btn" data-close aria-label="Schließen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <label class="search card">${I.search}<input type="search" placeholder="Haltestelle oder Adresse" autocomplete="off" enterkeyhint="search"></label>
        <div class="body"></div></div>`;
    const input = $('input', root), body = $('.body', root);
    const close = (val) => {
      $('.sheet', root).classList.add('out'); $('.sheet-bg', root).classList.add('out');
      setTimeout(() => { root.innerHTML = ''; unlockScroll(); }, 260);
      resolve(val);
    };
    $('.sheet-bg', root).onclick = () => close(null);
    $('[data-close]', root).onclick = () => close(null);
    let addr = [];
    body.onclick = (e) => {
      const st = e.target.closest('[data-st]');
      if (st) { const s = D.stations[+st.dataset.st]; haptic(); pushRecent(s.key); return close({ key: s.key, name: s.name, station: s }); }
      const pl = e.target.closest('[data-place]');
      if (pl) { const p = addr[+pl.dataset.place]; haptic(); pushRecentPlace(p.key); return close({ key: p.key, name: p.name }); }
      const rp = e.target.closest('[data-recentplace]');
      if (rp) { const k = rp.dataset.recentplace; haptic(); return close({ key: k, name: parsePlaceKey(k).name }); }
      if (e.target.closest('[data-here]')) { haptic(); return close({ key: '@here', name: 'Mein Standort' }); }
    };
    let ctl = null, timer = null;
    const renderBody = () => {
      const q = input.value.trim();
      if (q) {
        const res = searchStations(q, 12);
        body.innerHTML = (res.length ? `<div class="section-h"><h2>Haltestellen</h2></div><div class="card list">${res.map((s) => stationItem(s)).join('')}</div>` : '') +
          `<div data-addr>${q.length >= 3 ? '<div class="section-h"><h2>Adressen &amp; Orte</h2></div><div class="card list"><div class="skeleton"></div></div>' : (res.length ? '' : '<div class="empty"><b>Nichts gefunden</b>Tippe einen Ort, eine Haltestelle oder eine Adresse.</div>')}</div>`;
        clearTimeout(timer); ctl?.abort();
        if (q.length < 3) return;
        timer = setTimeout(async () => {
          ctl = new AbortController();
          try {
            addr = await searchAddresses(q, ctl.signal);
            const box = $('[data-addr]', body); if (!box || input.value.trim() !== q) return;
            box.innerHTML = addr.length ? `<div class="section-h"><h2>Adressen &amp; Orte</h2></div><div class="card list">${addr.map((p, i) => `<div class="item pressable" data-place="${i}"><span class="ico">${p.kind === 'addr' ? I.home : I.loc}</span><div class="grow"><div class="title">${esc(p.name)}</div>${p.sub ? `<div class="meta">${esc(p.sub)}</div>` : ''}</div>${I.chev}</div>`).join('')}</div><div class="hint">Adresssuche: Photon · © OpenStreetMap-Mitwirkende</div>`
              : (res.length ? '' : '<div class="empty"><b>Nichts gefunden</b>Prüfe die Schreibweise oder ergänze den Ort, z. B. „Hauptstraße 5 Mäder“.</div>');
          } catch (err) {
            if (err.name === 'AbortError') return;
            const box = $('[data-addr]', body); if (box) box.innerHTML = '<div class="hint">Adresssuche gerade nicht erreichbar (offline?)</div>';
          }
        }, 350);
        return;
      }
      body.innerHTML = (here ? `<div class="card list"><div class="item pressable" data-here><span class="ico">${I.loc}</span><div class="grow"><div class="title">Mein Standort</div><div class="meta">Aktuelle Position verwenden</div></div></div></div>` : '') + quickLists();
      $('[data-locate]', body)?.addEventListener('click', async () => {
        try { await locate(); renderBody(); } catch { toast('Standort nicht verfügbar'); }
      });
    };
    input.addEventListener('input', renderBody);
    renderBody();
    setTimeout(() => input.focus(), 350);
  });
}
/**
 * Abfahrtszeit wählen: Tag-Knöpfe + Uhrzeit. Übernommen wird erst mit „Übernehmen“,
 * damit sich nichts schließt, während man am Rad dreht.
 * Ergebnis: Date, null (= jetzt) oder undefined (abgebrochen).
 */
function openTimePicker(current) {
  return new Promise((resolve) => {
    const root = $('#sheet-root'); lockScroll();
    const today = midnight();
    let dayOff = Math.max(0, Math.round((midnight(current) - today) / 864e5));
    const hhmm = `${String(current.getHours()).padStart(2, '0')}:${String(current.getMinutes()).padStart(2, '0')}`;
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today); d.setDate(d.getDate() + i);
      return [i, i === 0 ? 'Heute' : i === 1 ? 'Morgen' : d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' })];
    });
    root.innerHTML = `<div class="sheet-bg"></div>
      <div class="sheet card sheet-sm"><div class="grab"></div>
        <div class="top"><h1 class="sm">Abfahrt</h1><button class="icon-btn" data-close aria-label="Schließen"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="body">
          <div class="chips" data-days>${days.map(([i, l]) => `<button class="chip card ${i === dayOff ? 'on' : ''}" data-day="${i}">${esc(l)}</button>`).join('')}</div>
          <div class="time-row">
            <button class="icon-btn card" data-step="-5" aria-label="5 Minuten früher">−</button>
            <input class="time-input" type="time" value="${hhmm}" step="60" data-time>
            <button class="icon-btn card" data-step="5" aria-label="5 Minuten später">+</button>
          </div>
          <div class="chips quick-times">${[-60, -30, -10, 10, 30, 60].map((m) => `<button class="chip card" data-step="${m}">${m > 0 ? '+' : '−'}${Math.abs(m) >= 60 ? Math.abs(m) / 60 + ' h' : Math.abs(m) + ' min'}</button>`).join('')}</div>
          <button class="btn" data-ok>Übernehmen</button>
          <button class="btn ghost" data-now>Jetzt</button>
        </div></div>`;
    const close = (val) => {
      $('.sheet', root).classList.add('out'); $('.sheet-bg', root).classList.add('out');
      setTimeout(() => { root.innerHTML = ''; unlockScroll(); }, 260);
      resolve(val);
    };
    const input = $('[data-time]', root);
    $('.sheet-bg', root).onclick = () => close(undefined);
    $('[data-close]', root).onclick = () => close(undefined);
    $('[data-days]', root).onclick = (e) => {
      const b = e.target.closest('[data-day]'); if (!b) return; haptic();
      dayOff = +b.dataset.day; $$('[data-day]', root).forEach((x) => x.classList.toggle('on', x === b));
    };
    root.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => {
      haptic();
      const [h, m] = (input.value || hhmm).split(':').map(Number);
      // in 5-Minuten-Raster einrasten: 08:47 +5 → 08:50, −5 → 08:45
      const step = +b.dataset.step; const cur = h * 60 + m;
      let t = step > 0 ? Math.floor(cur / 5) * 5 + step : Math.ceil(cur / 5) * 5 + step;
      t = ((t % 1440) + 1440) % 1440;
      input.value = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    }));
    $('[data-now]', root).onclick = () => { haptic(); close(null); };
    $('[data-ok]', root).onclick = () => {
      haptic();
      const [h, m] = (input.value || hhmm).split(':').map(Number);
      const d = new Date(today); d.setDate(d.getDate() + dayOff); d.setHours(h || 0, m || 0, 0, 0);
      close(d);
    };
  });
}
function pushRecentPlace(key) {
  favs.recentPlaces = [key, ...(favs.recentPlaces || []).filter((k) => k !== key)].slice(0, 5);
  saveFavs();
}
function stationItem(s, extra = '') {
  return `<div class="item pressable" data-st="${s.i}"><span class="ico">${I.stop}</span><div class="grow"><div class="title">${esc(s.name)}</div>${extra ? `<div class="meta">${extra}</div>` : ''}</div>${I.chev}</div>`;
}
function quickLists() {
  let html = '';
  const favSt = favs.stations.map((k) => D.byKey.get(k)).filter(Boolean);
  if (favSt.length) html += `<div class="section-h"><h2>Favoriten</h2></div><div class="card list">${favSt.map((s) => stationItem(s)).join('')}</div>`;
  if (geo.pos) {
    const near = nearbyStations(geo.pos.lat, geo.pos.lon, 5);
    if (near.length) html += `<div class="section-h"><h2>In der Nähe</h2></div><div class="card list">${near.map(({ s, d }) => stationItem(s, fmtDist(d))).join('')}</div>`;
  } else {
    html += `<div class="card list"><div class="item pressable" data-locate><span class="ico">${I.loc}</span><div class="grow"><div class="title">Haltestellen in der Nähe</div><div class="meta">Standort verwenden</div></div></div></div>`;
  }
  const rec = favs.recent.map((k) => D.byKey.get(k)).filter((s) => s && !favs.stations.includes(s.key));
  const recP = (favs.recentPlaces || []).map((k) => [k, parsePlaceKey(k)]).filter(([, p]) => p);
  if (rec.length || recP.length) html += `<div class="section-h"><h2>Zuletzt</h2></div><div class="card list">${
    recP.map(([k, p]) => `<div class="item pressable" data-recentplace="${esc(k)}"><span class="ico">${I.home}</span><div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">Adresse</div></div>${I.chev}</div>`).join('') +
    rec.map((s) => stationItem(s)).join('')}</div>`;
  return html;
}
const fmtDist = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

// ============ Banner ============
function dataBanner() {
  const st = dataStatus();
  if (st.demo) return `<div class="card banner">${I.warn}<div><b>Demo-Modus.</b> Orte sind echt, Linien und Zeiten erfunden. Echte VMOBIL-Daten kommen, sobald der GTFS-Feed im Repository eingerichtet ist (siehe README).</div></div>`;
  if (st.notYet) return `<div class="card banner">${I.warn}<div><b>Neuer Fahrplan ab ${fmtKey(st.feedStart)}.</b> Die hinterlegten Daten gelten erst ab dann – bis dahin werden keine Abfahrten angezeigt.</div></div>`;
  if (st.stale) return `<div class="card banner">${I.warn}<div><b>Fahrplandaten abgelaufen</b> (gültig bis ${fmtKey(st.feedEnd && st.feedEnd < st.to ? st.feedEnd : st.to)}). Bitte neue GTFS-Datei hochladen.</div></div>`;
  return '';
}
const fmtKey = (k) => `${k.slice(6, 8)}.${k.slice(4, 6)}.${k.slice(0, 4)}`;

// ============ Ansicht: Start ============
async function viewHome() {
  const date = new Date().toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
  const favSt = favs.stations.map((k) => D.byKey.get(k)).filter(Boolean);
  view.innerHTML = `
    <div class="top"><div style="flex:1"><div class="sub">${esc(date)}</div><h1>Abfahrten</h1></div></div>
    <button class="search card pressable" data-search style="width:100%;text-align:left">${I.search}<span>Haltestelle oder Adresse</span></button>
    ${dataBanner()}
    ${favs.routes.length ? `<div class="section-h"><h2>Meine Wege</h2></div><div class="chips">${favs.routes.map((r, i) => `<a class="chip card" href="#/route?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}">${I.route}${esc(short(r.from))} → ${esc(short(r.to))}</a>`).join('')}</div>` : ''}
    ${favs.lines.length ? `<div class="section-h"><h2>Meine Linien</h2></div><div class="chips">${favs.lines.map((id) => { const r = D.routes.find((x) => x.id === id); return r ? `<a class="chip card" href="#/line/${encodeURIComponent(id)}">${lineBadge(r, 'sm')}${esc(r.long || '')}</a>` : ''; }).join('')}</div>` : ''}
    <div class="section-h"><h2>Favoriten</h2></div>
    <div data-favs>${favSt.length ? favSt.map((s) => `<a class="card fav pressable" href="#/station/${s.i}" data-fav="${s.i}"><div class="fav-h"><span class="title">${esc(s.name)}</span>${I.chev}</div><div class="skeleton"></div></a>`).join('') :
      `<div class="card empty"><b>Noch keine Favoriten</b>Öffne eine Haltestelle und tippe auf den Stern.</div>`}</div>
    <div class="section-h"><h2>In der Nähe</h2><button data-locate>${geo.pos ? 'Aktualisieren' : ''}</button></div>
    <div data-near class="card list">${geo.pos ? '<div class="skeleton"></div>' : `<div class="item pressable" data-locate><span class="ico">${I.loc}</span><div class="grow"><div class="title">Standort verwenden</div><div class="meta">Zeigt Haltestellen rund um dich</div></div></div>`}</div>
  `;
  $('[data-search]').onclick = async () => {
    const r = await openPicker('Suchen');
    if (!r) return;
    location.hash = r.station ? `#/station/${r.station.i}` : `#/near/${encodeURIComponent(r.key)}`;
  };
  $$('[data-locate]').forEach((b) => (b.onclick = async () => {
    $('[data-near]').innerHTML = '<div class="skeleton"></div>';
    try { await locate(); fillNear(); } catch { $('[data-near]').innerHTML = `<div class="empty"><b>Standort nicht verfügbar</b>Erlaube den Zugriff in den iOS-Einstellungen unter Safari › Standort.</div>`; }
  }));

  const fillFavs = async () => {
    await refreshRealtime();
    for (const s of favSt) {
      const el = $(`[data-fav="${s.i}"]`); if (!el) continue;
      const { list, missing } = await departures(s.i, { limit: 16, from: nowSec() - 1800 });
      el.innerHTML = `<div class="fav-h"><span class="title">${esc(s.name)}</span>${I.chev}</div>` +
        (missing ? '<div class="hint">Keine Fahrplandaten für heute</div>' : list.length ? list
          .map((d) => { const dl = delayFor(d.trip, s.i); return { d, dl, real: d.dep + (dl || 0) }; })
          .filter((x) => x.real >= nowSec() - 30).sort((a, b) => a.real - b.real).slice(0, 4)
          .map(({ d, dl, real }) => `<div class="mini">${lineBadge(d.route, 'sm')}<span class="h">${esc(d.trip.h)}</span>${delayBadge(dl)}<span class="t">${relTxt(real)}</span></div>`).join('') : '<div class="hint">Heute und morgen keine Abfahrten</div>');
    }
  };
  const fillNear = async () => {
    const box = $('[data-near]'); if (!box || !geo.pos) return;
    const near = nearbyStations(geo.pos.lat, geo.pos.lon, 6);
    if (!near.length) { box.innerHTML = `<div class="empty"><b>Keine Haltestelle im Umkreis von 3 km</b>${D.demo ? 'Die Demo-Daten decken nur einige Orte ab.' : ''}</div>`; return; }
    const rows = await Promise.all(near.map(async ({ s, d }) => {
      const { list } = await departures(s.i, { limit: 3 });
      const nx = list.map((x) => `${esc(x.route.short)} ${hm(x.dep)}`).join(' · ');
      return stationItem(s, `${fmtDist(d)}${nx ? ' · ' + nx : ''}`);
    }));
    box.innerHTML = rows.join('');
    box.onclick = (e) => { const it = e.target.closest('[data-st]'); if (it) location.hash = `#/station/${it.dataset.st}`; };
  };
  fillFavs(); every(20000, fillFavs);
  if (geo.pos) fillNear(); else if (await geoGranted()) { try { await locate(); fillNear(); } catch {} }
}
const short = (key) => (endpoint(key)?.name || key);

// ============ Ansicht: Haltestellen rund um eine Adresse ============
async function viewNear(key) {
  const p = parsePlaceKey(key); if (!p || p.here) return viewNotFound();
  view.innerHTML = `
    <div class="top"><button class="icon-btn card" data-back aria-label="Zurück">${I.back}</button><div style="flex:1;min-width:0"><div class="sub">Haltestellen in der Nähe von</div><h1 class="sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</h1></div></div>
    <div style="display:flex;gap:10px"><a class="btn ghost" style="flex:1" href="#/route?to=${encodeURIComponent(key)}">${I.route}Hierher</a><a class="btn ghost" style="flex:1" href="#/route?from=${encodeURIComponent(key)}">${I.route}Von hier</a></div>
    <div class="card list" data-near><div class="skeleton"></div><div class="skeleton"></div></div>`;
  $('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/'));
  const box = $('[data-near]');
  box.onclick = (e) => { const it = e.target.closest('[data-st]'); if (it) location.hash = `#/station/${it.dataset.st}`; };
  const near = stationsAround(p.lat, p.lon, 1500).slice(0, 8);
  if (!near.length) { box.innerHTML = '<div class="empty"><b>Keine Haltestelle im Umkreis von 1,5 km</b></div>'; return; }
  const rows = await Promise.all(near.map(async ([i, sec, m]) => {
    const { list } = await departures(i, { limit: 3 });
    const nx = list.map((x) => `${esc(x.route.short)} ${hm(x.dep)}`).join(' · ');
    return stationItem(D.stations[i], `${fmtDist(m)} · ${Math.max(1, Math.round(sec / 60))} min zu Fuß${nx ? ' · ' + nx : ''}`);
  }));
  box.innerHTML = rows.join('');
}

// ============ Ansicht: Haltestelle ============
async function viewStation(idx) {
  const s = D.stations[idx]; if (!s) return viewNotFound();
  pushRecent(s.key);
  let filter = null; let limit = 30;
  const isFav = () => favs.stations.includes(s.key);
  view.innerHTML = `
    <div class="top"><button class="icon-btn card" data-back aria-label="Zurück">${I.back}</button><h1 class="sm">${esc(s.name)}</h1>
      <button class="icon-btn card ${isFav() ? 'on' : ''}" data-star aria-label="Favorit">${I.star}</button></div>
    ${dataStatus().notYet || dataStatus().stale ? dataBanner() : ''}
    <div class="chips" data-chips></div>
    <div class="card list" data-list><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
    <div class="hint" data-rt></div>`;
  $('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/abfahrten'));
  $('[data-star]').onclick = (e) => {
    haptic(); const on = toggleFav('stations', s.key);
    e.currentTarget.classList.toggle('on', on); toast(on ? 'Zu Favoriten hinzugefügt' : 'Aus Favoriten entfernt');
  };
  let last = null;
  const render = async (refetch) => {
    if (refetch || !last) { await refreshRealtime(); last = await departures(idx, { limit: 200, from: nowSec() - 1800 }); }
    const box = $('[data-list]'); if (!box) return;
    if (last.missing) { box.innerHTML = `<div class="empty"><b>Keine Fahrplandaten für heute</b>Die Daten im Repository müssen aktualisiert werden.</div>`; return; }
    const routes = [...new Map(last.list.map((d) => [d.route.i, d.route])).values()].sort((a, b) => a.short.localeCompare(b.short, 'de', { numeric: true }));
    $('[data-chips]').innerHTML = routes.length > 1 ? [`<button class="chip card ${filter === null ? 'on' : ''}" data-f="">Alle</button>`, ...routes.map((r) => `<button class="chip card ${filter === r.i ? 'on' : ''}" data-f="${r.i}">${lineBadge(r, 'sm')}</button>`)].join('') : '';
    const now = nowSec();
    const list = last.list.filter((d) => filter === null || d.route.i === filter)
      .map((d) => { const dl = delayFor(d.trip, idx); return { ...d, dl, real: d.dep + (dl || 0) }; })
      .filter((d) => d.real >= now - 30)
      .sort((a, b) => a.real - b.real);
    const rows = []; let shown = 0; let lastDay = 0;
    for (const d of list) {
      const { dl, real } = d;
      if (shown >= limit) break;
      const day = Math.floor(d.dep / 86400);
      if (day > lastDay) {
        lastDay = day;
        const dt = new Date(); dt.setDate(dt.getDate() + day);
        rows.push(`<div class="day-sep">${day === 1 ? 'Morgen · ' : ''}${esc(dt.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`);
      }
      shown++;
      const canc = isCancelled(d.trip);
      rows.push(`<a class="item dep ${canc ? 'cancel' : ''}" href="#/trip/${d.base}/${d.tripIdx}/${idx}">
        ${lineBadge(d.route)}
        <div class="grow"><div class="title">${esc(d.trip.h)}</div><div class="meta">${dl !== null ? '<span class="live"></span>' : ''}${d.plat ? `<span class="plat">${esc(platLabel(d.route, d.plat))}</span>` : ''}${canc ? 'Fällt aus' : 'nächster Halt ' + esc(D.stations[d.next]?.name || '')}</div></div>
        <div class="when"><div class="big num">${relTxt(real)}</div><div class="plan num">${dl ? `<s>${hm(d.dep)}</s> ` : hm(d.dep) + ' '}${delayBadge(dl)}</div></div></a>`);
    }
    box.innerHTML = rows.length ? rows.join('') + (list.length > limit ? '<button class="more" data-more>Weitere Abfahrten</button>' : '') : `<div class="empty"><b>Keine Abfahrten</b>Heute und morgen fährt hier nichts${filter !== null ? ' auf dieser Linie' : ''}.</div>`;
    const rt = rtState();
    $('[data-rt]').innerHTML = rt.configured ? (rt.ok ? '<span class="live"></span>Live-Daten aktiv' + (D.demo ? ' (simuliert)' : '') : 'Live-Daten nicht erreichbar – Fahrplanzeiten') : 'Fahrplanzeiten · Live-Feed in „Stil“ einrichten';
  };
  $('[data-chips]').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; haptic(); filter = b.dataset.f === '' ? null : +b.dataset.f; render(); };
  $('[data-list]').addEventListener('click', (e) => { if (e.target.closest('[data-more]')) { limit += 30; render(); } });
  await render(true);
  every(15000, () => render(false));
  every(45000, () => render(true));
}

// ============ Ansicht: Fahrt ============
async function viewTrip(baseKey, tripIdx, fromIdx) {
  const base = parseDateKey(baseKey);
  const w = await getWindow(base);
  const trip = w.trips[tripIdx]; if (!trip) return viewNotFound();
  const route = D.routes[trip.r];
  const stops = tripStops(w, tripIdx);
  const dayShift = Math.round((midnight() - base) / 1000); // falls Basis ≠ heute
  view.innerHTML = `
    <div class="top"><button class="icon-btn card" data-back aria-label="Zurück">${I.back}</button>
      ${lineBadge(route)}<div style="flex:1;min-width:0"><div class="sub">${esc(route.long || 'Linie ' + route.short)}</div><h1 class="sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(trip.h)}</h1></div>
      <button class="icon-btn card ${favs.lines.includes(route.id) ? 'on' : ''}" data-star aria-label="Linie merken">${I.star}</button></div>
    ${trip.prev >= 0 ? `<a class="card seat-note" href="#/trip/${baseKey}/${trip.prev}">${NI.seat}<span>Kommt als Linie ${lineBadge(D.routes[w.trips[trip.prev].r], 'sm')} aus ${esc(D.stations[stops[0].station].name)} – vorher anzeigen</span></a>` : ''}
    <div class="card timeline" style="${lineVars(route)}" data-tl></div>
    ${trip.next >= 0 ? `<a class="card seat-note" href="#/trip/${baseKey}/${trip.next}">${NI.seat}<span>Fährt weiter als Linie ${lineBadge(D.routes[w.trips[trip.next].r], 'sm')} → ${esc(w.trips[trip.next].h)}. <b>Sitzen bleiben.</b></span></a>` : ''}
    <a class="btn ghost" href="#/line/${encodeURIComponent(route.id)}">Alle Halte der Linie ${esc(route.short)}</a>`;
  $('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/'));
  $('[data-star]').onclick = (e) => { haptic(); const on = toggleFav('lines', route.id); e.currentTarget.classList.toggle('on', on); toast(on ? `Linie ${route.short} gemerkt` : 'Linie entfernt'); };
  const render = async () => {
    await refreshRealtime();
    const now = nowSec() + dayShift;
    let cur = -1;
    stops.forEach((st, k) => { const dl = delayFor(trip, st.station) || 0; if (st.dep + dl <= now) cur = k; });
    const tl = $('[data-tl]'); if (!tl) return;
    tl.innerHTML = stops.map((st, k) => {
      const dl = delayFor(trip, st.station);
      const t = k === 0 ? st.dep : st.arr;
      const cls = [k < cur ? 'past' : '', k === cur ? 'here' : '', st.station === fromIdx ? 'mine' : ''].join(' ');
      return `<a class="stop ${cls}" href="#/station/${st.station}">
        <div class="t">${hm(t)}${dl ? `<small style="color:var(--${dl >= 300 ? 'bad' : 'warn'})">${hm(t + dl)}</small>` : ''}</div>
        <div class="rail"><i></i></div>
        <div class="n">${esc(D.stations[st.station].name)}${st.plat ? ` <span class="plat">${esc(platLabel(route, st.plat))}</span>` : ''}</div><div class="go">${I.chev}</div></a>`;
    }).join('');
    // Bus-Symbol zwischen zwei Halten
    if (cur >= 0 && cur < stops.length - 1) {
      const a = stops[cur], b = stops[cur + 1], dl = delayFor(trip, b.station) || 0;
      const f = Math.min(1, Math.max(0, (now - a.dep - dl) / Math.max(60, b.arr - a.dep)));
      const el = $$('.stop', tl)[cur];
      if (el) {
        const rail = $('.rail', el); const h = el.offsetHeight;
        rail.insertAdjacentHTML('beforeend', `<span class="bus-pos" style="top:${11 + f * h}px">${I.bus}</span>`);
      }
    }
    if (fromIdx !== undefined) {
      const mine = $('.stop.mine', tl);
      if (mine && !render.scrolled) { render.scrolled = true; mine.scrollIntoView({ block: 'center', behavior: settings.motion ? 'smooth' : 'auto' }); }
    }
  };
  await render();
  every(15000, render);
}

// ============ Ansicht: Linie ============
async function viewLine(routeId) {
  const route = D.routes.find((r) => r.id === routeId); if (!route) return viewNotFound();
  const w = await getWindow();
  // je Richtung (Ziel) die Fahrt mit den meisten Halten
  const best = new Map();
  for (const [ti, ids] of w.byTrip) {
    const t = w.trips[ti]; if (t.r !== route.i) continue;
    const cur = best.get(t.h); if (!cur || ids.length > cur.n) best.set(t.h, { ti, n: ids.length });
  }
  const dirs = [...best.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 4);
  let dirI = 0;
  view.innerHTML = `
    <div class="top"><button class="icon-btn card" data-back aria-label="Zurück">${I.back}</button>${lineBadge(route)}
      <h1 class="sm" style="flex:1">${esc(route.long || 'Linie ' + route.short)}</h1>
      <button class="icon-btn card ${favs.lines.includes(route.id) ? 'on' : ''}" data-star aria-label="Linie merken">${I.star}</button></div>
    ${dirs.length > 1 ? seg('dir', dirs.map(([h], i) => [i, '→ ' + h]), 0) : ''}
    <div class="card timeline" style="${lineVars(route)}" data-tl></div>`;
  $('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/'));
  $('[data-star]').onclick = (e) => { haptic(); const on = toggleFav('lines', route.id); e.currentTarget.classList.toggle('on', on); toast(on ? `Linie ${route.short} gemerkt` : 'Linie entfernt'); };
  const render = () => {
    if (!dirs.length) { $('[data-tl]').innerHTML = '<div class="empty"><b>Heute kein Betrieb</b></div>'; return; }
    const stops = tripStops(w, dirs[dirI][1].ti);
    $('[data-tl]').innerHTML = stops.map((st) => `<a class="stop" href="#/station/${st.station}"><div class="t"></div><div class="rail"><i></i></div><div class="n">${esc(D.stations[st.station].name)}</div><div class="go">${I.chev}</div></a>`).join('');
  };
  const sg = $('[data-seg="dir"]');
  if (sg) sg.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', sg).forEach((x) => x.classList.toggle('on', x === b)); dirI = +b.dataset.v; layoutSegs(); render(); };
  render(); requestAnimationFrame(() => layoutSegs());
}

// ============ Ansicht: Route ============
const routeState = { from: null, to: null, when: null, open: -1 };
async function viewRoute(params) {
  if (params.get('from')) routeState.from = params.get('from');
  if (params.get('to')) routeState.to = params.get('to');
  const A = endpoint(routeState.from), B = endpoint(routeState.to);
  const isFav = () => favs.routes.some((r) => r.from === routeState.from && r.to === routeState.to);
  const whenTxt = routeState.when ? routeState.when.toLocaleString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Jetzt';
  view.innerHTML = `
    <div class="top"><div style="flex:1">${settings.greeting ? `<div class="sub greet">${esc(greetingText())}</div>` : ''}<h1>Route</h1></div>${A && B ?`<button class="icon-btn card ${isFav() ? 'on' : ''}" data-star aria-label="Weg merken">${I.star}</button>` : ''}</div>
    <div class="card route-box">
      <div class="item" data-pick="from"><span class="dot"></span><div class="grow"><div class="meta">Von</div><div class="title ${A ? '' : 'placeholder'}">${A ? esc(A.name) : 'Start wählen'}</div></div></div>
      <div class="item" data-pick="to"><span class="dot end"></span><div class="grow"><div class="meta">Nach</div><div class="title ${B ? '' : 'placeholder'}">${B ? esc(B.name) : 'Ziel wählen'}</div></div></div>
      <button class="icon-btn card swap" data-swap aria-label="Tauschen">${I.swap}</button>
    </div>
    <div class="chips">
      <button class="chip card ${!routeState.when ? 'on' : ''}" data-when="0">${I.clock}Jetzt</button>
      <button class="chip card" data-when="30">+30 min</button>
      <button class="chip card" data-when="60">+1 h</button>
      <button class="chip card ${routeState.when ? 'on' : ''}" data-pickwhen>${routeState.when ? esc(whenTxt) : 'Zeit wählen'}</button>
    </div>
    <div data-res></div>`;
  $$('[data-pick]').forEach((el) => (el.onclick = async () => {
    const s = await openPicker(el.dataset.pick === 'from' ? 'Von' : 'Nach', { here: true });
    if (s) { routeState[el.dataset.pick] = s.key; routeState.open = -1; history.replaceState(null, '', `#/route?from=${encodeURIComponent(routeState.from || '')}&to=${encodeURIComponent(routeState.to || '')}`); viewRoute(new URLSearchParams()); }
  }));
  $('[data-swap]').onclick = () => { haptic(); [routeState.from, routeState.to] = [routeState.to, routeState.from]; history.replaceState(null, '', `#/route?from=${encodeURIComponent(routeState.from || '')}&to=${encodeURIComponent(routeState.to || '')}`); viewRoute(new URLSearchParams()); };
  $$('[data-when]').forEach((b) => (b.onclick = () => {
    const m = +b.dataset.when; routeState.when = m ? new Date(Date.now() + m * 60000) : null; viewRoute(new URLSearchParams());
  }));
  $('[data-pickwhen]').onclick = async () => {
    const d = await openTimePicker(routeState.when || new Date());
    if (d === undefined) return;
    routeState.when = d; routeState.open = -1; viewRoute(new URLSearchParams());
  };
  $('[data-star]')?.addEventListener('click', (e) => {
    haptic(); const on = toggleFav('routes', { from: routeState.from, to: routeState.to }, (a, b) => a.from === b.from && a.to === b.to);
    e.currentTarget.classList.toggle('on', on); toast(on ? 'Weg gemerkt' : 'Weg entfernt');
  });

  const res = $('[data-res]');
  if (!A || !B) {
    res.innerHTML = favs.routes.length ? `<div class="section-h"><h2>Meine Wege</h2></div><div class="card list">${favs.routes.map((r) => `<a class="item pressable" href="#/route?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}"><span class="ico">${I.route}</span><div class="grow"><div class="title">${esc(short(r.from))}</div><div class="meta">→ ${esc(short(r.to))}</div></div>${I.chev}</a>`).join('')}</div>` : `<div class="card empty"><b>Wohin soll’s gehen?</b>Wähle Start und Ziel. Häufige Wege kannst du mit dem Stern speichern.</div>`;
    return;
  }
  if (routeState.from === routeState.to) { res.innerHTML = '<div class="card empty"><b>Start und Ziel sind gleich</b></div>'; return; }
  res.innerHTML = '<div class="card list"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  let fromSpec, toSpec;
  try { fromSpec = await A.spec(); toSpec = await B.spec(); } catch {
    res.innerHTML = '<div class="card empty"><b>Standort nicht verfügbar</b>Erlaube den Standortzugriff oder wähle eine Haltestelle bzw. Adresse.</div>'; return;
  }
  const when = routeState.when || new Date();
  const base = midnight(when);
  await refreshRealtime();
  // Ab der gewählten Zeit suchen; reicht der Tag nicht, an den Folgetagen weitersuchen (max. 3 Tage).
  // Drei Suchen: schnellste, direkte (ohne Umstieg) und mit höchstens einem Umstieg – wer lieber
  // sitzen bleibt, soll die bequeme Verbindung auch sehen, wenn sie etwas länger dauert.
  let anyData = false;
  const dayOffBase = Math.round((base - midnight()) / 864e5);
  const searchMode = async (want, maxRides) => {
    const out = []; let t0 = secOfDay(when);
    for (let d = 0; d < 3 && out.length < want; d++) {
      const b = new Date(base); b.setDate(base.getDate() + d);
      const r = await findJourneys(fromSpec, toSpec, b, t0, want - out.length, maxRides ? { maxRides } : {});
      if (!r.missing) anyData = true;
      for (const j of r.list) {
        const prev = out[out.length - 1];
        const absDep = d * 86400 + j.dep;
        if (prev && absDep <= prev.absDep) continue; // schon gefunden (Fahrt nach Mitternacht)
        out.push({ ...j, absDep, absArr: absDep + (j.arr - j.dep), dayOff: Math.floor(absDep / 86400) + dayOffBase });
      }
      const last = out[out.length - 1];
      t0 = last ? Math.max(0, last.absDep - (d + 1) * 86400 + 60) : 0;
    }
    return out;
  };
  // zwischen den Suchen kurz Luft holen, damit laufende Animationen nicht stocken
  // (rAF pausiert in Hintergrund-Tabs → zusätzlich Timeout, damit die Suche nie hängen bleibt)
  const breathe = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
  await breathe(); await breathe();
  const fast = await searchMode(5);
  await breathe();
  const direct = await searchMode(3, 1);
  await breathe();
  const oneChange = await searchMode(3, 2);
  if (!location.hash.startsWith('#/route') && location.hash !== '' && location.hash !== '#/') return; // inzwischen weggeblättert
  // zusammenführen, Doppelte entfernen, klar schlechtere (früher los, später an, mehr Umstiege) aussortieren
  const sig = (j) => j.legs.map((l) => (l.walk ? 'w' : (l.chain || [l.trip]).join('.') + '@' + l.dep)).join('|') + '#' + j.absDep;
  const all = [...new Map([...fast, ...direct, ...oneChange].map((j) => [sig(j), j])).values()];
  const dominated = (a) => all.some((b) => b !== a && b.absDep >= a.absDep && b.absArr <= a.absArr && b.changes <= a.changes &&
    (b.absDep > a.absDep || b.absArr < a.absArr || b.changes < a.changes));
  const merged = all.filter((j) => !dominated(j)).sort((a, b) => a.absDep - b.absDep || a.absArr - b.absArr);
  const fastestArr = Math.min(...merged.map((j) => j.absArr));
  merged.forEach((j) => { j.tag = j.absArr === fastestArr ? 'fast' : j.changes === 0 ? 'direct' : ''; });
  const filter = routeState.filter || 'all';
  const list = merged.filter((j) => filter === 'all' || (filter === 'direct' ? j.changes === 0 : j.changes <= 1));
  const st = dataStatus();
  if (!anyData) { res.innerHTML = '<div class="card empty"><b>Keine Fahrplandaten für diesen Tag</b></div>'; return; }
  const chips = merged.length ? `<div class="chips" data-filter>${[['all', 'Alle'], ['direct', 'Ohne Umstieg'], ['one', 'Max. 1 Umstieg']]
    .map(([k, l]) => `<button class="chip card ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>` : '';
  const bindFilter = () => { const f = $('[data-filter]', res); if (f) f.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; haptic(); routeState.filter = b.dataset.f; viewRoute(new URLSearchParams()); }; };
  if (!list.length && merged.length) {
    res.innerHTML = chips + `<div class="card empty"><b>${filter === 'direct' ? 'Keine Verbindung ohne Umstieg' : 'Keine Verbindung mit max. 1 Umstieg'}</b>In den nächsten Stunden gibt es das auf dieser Strecke nicht. Tippe auf „Alle“.</div>`;
    bindFilter(); return;
  }
  if (!list.length) {
    res.innerHTML = st.notYet && dateKey(when) < st.feedStart
      ? `<div class="card empty"><b>Fahrplan gilt erst ab ${fmtKey(st.feedStart)}</b>Wähle unter „Zeit wählen“ ein Datum ab dann.</div>`
      : '<div class="card empty"><b>Keine Verbindung gefunden</b>Auch in den nächsten Tagen nicht. Versuch eine Haltestelle in der Nähe.</div>';
    return;
  }
  const names = { [-1]: A.name, [-2]: B.name, today: dateKey(base) === dateKey(new Date()) };
  const firstOff = list[0].dayOff;
  res.innerHTML = chips + (firstOff > 0 && names.today
    ? `<div class="card banner">${I.clock}<div><b>Heute fährt nichts mehr.</b> Die nächsten Verbindungen gibt es ${firstOff === 1 ? 'morgen' : 'am ' + esc(dayWord(firstOff, true))}.</div></div>` : '') +
    list.map((j, k) => journeyCard(j, k, names)).join('') + '<div class="hint">Tippe auf eine Verbindung für Steige und alle Halte · Umstiegszeit mind. 2 min</div>';
  bindFilter();
  routeState.results = { list, names, fromSpec, toSpec, title: `${A.name} → ${B.name}` };
}
/** Start/Ziel aus Schlüssel: Haltestelle, Adresse oder „Mein Standort“ */
function endpoint(key) {
  if (!key) return null;
  if (isPlaceKey(key)) {
    const p = parsePlaceKey(key); if (!p) return null;
    if (p.here) return { name: p.name, place: true, spec: async () => { const g = await locate(); return { lat: g.lat, lon: g.lon }; } };
    return { name: p.name, place: true, spec: async () => ({ lat: p.lat, lon: p.lon }) };
  }
  const s = D.byKey.get(key); if (!s) return null;
  return { name: s.name, spec: async () => ({ station: s.i }) };
}
function journeyCard(j, k, names) {
  const nm = (i) => (i < 0 ? names[i] : D.stations[i].name);
  const w = j.w;
  const dayTag = (s) => (Math.floor(s / 86400) > Math.floor(j.dep / 86400) ? ' <small>+1</small>' : '');
  const abs = (s) => (j.absDep ?? j.dep) + (s - j.dep); // Sekunden relativ zu heute 0 Uhr
  const rides = j.legs.filter((l) => !l.walk);
  const firstDl = rides[0] ? delayFor(w.trips[rides[0].trip], rides[0].from) : null;
  const summary = j.legs.map((l) => l.walk ? `${I.walk}${Math.max(1, Math.round((l.arr - l.dep) / 60))}'`
    : `<span class="thru-group">${(l.chain || [l.trip]).map((ti) => lineBadge(D.routes[w.trips[ti].r], 'sm')).join('<span class="thru" title="sitzen bleiben">·</span>')}</span>`).join(I.chev);
  const r0 = rides[0]; const t0 = r0 && w.trips[r0.trip];
  const p0 = r0 ? platformAt(t0, r0.from) : '';
  const where = r0 ? `ab ${esc(nm(r0.from))}${p0 ? ` <span class="plat">${esc(platLabel(D.routes[t0.r], p0))}</span>` : ''}` : '';
  return `<a class="card journey pressable" href="#/journey/${k}">
    ${(() => {
      const lv = Object.values(transferRisks(j)).reduce((a, r) => (RISK_ORDER[r.level] > RISK_ORDER[a] ? r.level : a), 'ok');
      const risk = lv === 'miss' ? '<span class="j-tag miss">❗ Anschluss nicht erreichbar</span>' : lv === 'risk' ? '<span class="j-tag risk">⚠ Anschluss gefährdet</span>' : lv === 'tight' ? '<span class="j-tag tight">⏱ Knapper Umstieg</span>' : '';
      const tag = j.tag ? `<span class="j-tag ${j.tag}">${j.tag === 'fast' ? '⚡ Am schnellsten' : '🛋 Ohne Umstieg'}</span>` : '';
      return tag || risk ? `<div class="j-tags">${tag}${risk}</div>` : '';
    })()}
    <div class="row1"><div class="times num">${j.dayOff > 0 ? `<span class="day-chip">${esc(dayWord(j.dayOff))}</span>` : ''}${hm(j.dep)} – ${hm(j.arr)}${dayTag(j.arr)}</div><div class="dur">${durTxt(j.arr - j.dep)}</div></div>
    <div class="legs">${summary}<span style="margin-left:auto">${j.changes <= 0 ? 'direkt' : j.changes + ' Umstieg' + (j.changes > 1 ? 'e' : '')}</span></div>
    ${settings.journeyBar ? journeyBar(j) : ''}
    ${(() => {
      // Start an Adresse/Standort: wann muss ich losgehen?
      const l0 = j.legs[0];
      if (!l0.walk || l0.from !== -1 || !r0) return '';
      const walkMin = Math.max(1, Math.round((l0.arr - l0.dep) / 60));
      const buf = Math.round((r0.dep - l0.arr) / 60);
      return `<div class="leave">${I.walk}<div><b>Losgehen ${hm(l0.dep)}</b>${names.today ? ' ' + relTxtShort(abs(l0.dep)) : ''}<div class="meta">${walkMin} min zu Fuß${l0.platform ? ' inkl. Weg zum Bahnsteig' : ''}${buf > 0 ? ` + ${buf} min Puffer` : ''}</div></div></div>`;
    })()}
    <div class="legs">${names.today ? (firstDl !== null ? `<span class="live"></span>` : '') + `${hm(r0 ? r0.dep : j.dep)} ${relTxtShort(abs(r0 ? r0.dep : j.dep) + (firstDl || 0))} ` : ''}${where} ${delayBadge(firstDl)}</div>
  </a>`;
}
/** Zeitstrahl: Fahrten in Linienfarbe, Fußwege gepunktet, Wartezeit als Lücke */
function journeyBar(j) {
  const total = Math.max(60, j.arr - j.dep);
  const pct = (s) => Math.max(0, Math.min(100, ((s - j.dep) / total) * 100));
  return `<div class="jbar" aria-hidden="true">${j.legs.map((l) => {
    const left = pct(l.dep), width = Math.max(1.5, pct(l.arr) - left);
    if (l.walk) return `<span class="seg-walk" style="left:${left}%;width:${width}%"></span>`;
    return `<span style="left:${left}%;width:${width}%;${lineVars(D.routes[j.w.trips[l.trip].r])}"></span>`;
  }).join('')}</div>`;
}
function relTxtShort(sec) {
  const m = Math.round((sec - nowSec()) / 60);
  if (m < -1) return ''; // schon vorbei (z. B. frühere Uhrzeit gewählt)
  if (m <= 0) return '· <b class="now">jetzt</b>';
  return m < 60 ? `· in ${m} min` : '';
}

// ============ Anschluss-Warnungen ============
// Für jeden Umstieg: geplante Zeit vs. benötigte Zeit (2 min am selben Halt, sonst Fußweg).
// Mit Live-Daten wird die Verspätung des Zubringers eingerechnet.
const MIN_CHANGE_S = 120, TIGHT_EXTRA_S = 60;
const RISK_ORDER = { ok: 0, tight: 1, risk: 2, miss: 3 };
function transferRisks(j) {
  const w = j.w; const out = {};
  let lastRide = null, walk = 0;
  j.legs.forEach((l, i) => {
    if (l.walk) { if (lastRide) walk += l.arr - l.dep; return; }
    if (lastRide) {
      const tA = w.trips[(lastRide.chain || [lastRide.trip]).at(-1)], tB = w.trips[l.trip];
      const dA = delayFor(tA, lastRide.to), dB = delayFor(tB, l.from);
      const railB = isRail(D.routes[tB.r]);
      const need = walk > 0 ? walk + (railB ? 120 : 0) : railB ? 240 : MIN_CHANGE_S; // Zug: Weg zum Bahnsteig
      const planned = l.dep - lastRide.arr;
      const live = dA !== null || dB !== null ? (l.dep + (dB || 0)) - (lastRide.arr + (dA || 0)) : null;
      let level = 'ok';
      if (live !== null && live < (walk > 0 ? walk : 0)) level = 'miss';
      else if (live !== null && live < need) level = 'risk';
      else if ((live ?? planned) < need + TIGHT_EXTRA_S) level = 'tight';
      out[i] = { level, planned, live, need, walk, dA, dB, at: l.from, lineA: D.routes[tA.r], lineB: D.routes[tB.r] };
    }
    lastRide = l; walk = 0;
  });
  return out;
}
function changeStep(rk) {
  const min = (s) => Math.round(s / 60);
  const where = esc(D.stations[rk.at]?.name || '');
  const base = rk.walk > 0 ? `${min(rk.planned)} min inkl. ${min(rk.walk)} min Fußweg` : `${min(rk.planned)} min Zeit`;
  let msg = '';
  if (rk.level === 'miss') msg = `${lineBadge(rk.lineA, 'sm')} hat ${rk.dA > 0 ? '+' + min(rk.dA) + ' min' : 'Verspätung'} – der Anschluss ${lineBadge(rk.lineB, 'sm')} wird voraussichtlich <b>nicht erreicht</b>.`;
  else if (rk.level === 'risk') msg = `${lineBadge(rk.lineA, 'sm')} hat ${rk.dA > 0 ? '+' + min(rk.dA) + ' min' : 'Verspätung'} – nur noch ca. ${Math.max(0, min(rk.live))} min zum Umsteigen. <b>Anschluss gefährdet.</b>`;
  else if (rk.level === 'tight') msg = rk.walk > 0 ? 'Knapper Anschluss mit Fußweg – zügig gehen.' : 'Knapper Anschluss – schon bei kleiner Verspätung wird es eng.';
  return `<div class="step change lvl-${rk.level}"><div class="ico">${rk.level === 'ok' ? I.clock : I.warn}</div><div class="grow"><b>Umsteigen in ${where}</b> · ${base}${msg ? `<div class="meta">${msg}</div>` : ''}</div></div>`;
}

// ============ Ansicht: Verbindungsdetails ============
function viewJourney(k) {
  const R = routeState.results; const j = R && R.list[k];
  if (!j) { location.replace('#/route'); return; }
  const w = j.w; const names = R.names;
  const nm = (i) => (i < 0 ? names[i] : D.stations[i].name);
  const pos = (i) => (i === -1 ? R.fromSpec : i === -2 ? R.toSpec : D.stations[i]);
  const meters = (a, b) => { const A = pos(a), B = pos(b); return A && B && A.lat !== undefined && B.lat !== undefined ? Math.round(distance(A.lat, A.lon, B.lat, B.lon) * 1.25 / 10) * 10 : null; };
  const parts = [];
  const risks = transferRisks(j);
  const worst = Object.values(risks).reduce((a, r) => (RISK_ORDER[r.level] > RISK_ORDER[a] ? r.level : a), 'ok');
  if (worst === 'risk' || worst === 'miss') parts.push(`<div class="risk-banner ${worst}">${I.warn}<div><b>${worst === 'miss' ? 'Anschluss wird voraussichtlich nicht erreicht' : 'Anschluss gefährdet'}</b><div class="meta">Wegen Verspätung reicht die Umsteigezeit evtl. nicht. Plane eine spätere Verbindung ein.</div></div></div>`);
  j.legs.forEach((l, i) => {
    const prev = j.legs[i - 1];
    if (l.walk) {
      const m = meters(l.from, l.to); const min = Math.max(1, Math.round((l.arr - l.dep) / 60));
      const next = j.legs[i + 1];
      if (i === 0 && l.from === -1 && next && !next.walk) {
        // Start an Adresse: Losgeh-Zeit mit Puffer
        const buf = Math.round((next.dep - l.arr) / 60);
        parts.push(`<div class="step walk leave-step"><div class="ico">${I.walk}</div><div class="grow"><b>Losgehen um ${hm(l.dep)}</b> ${names.today ? relTxtShort(l.dep + (j.absDep - j.dep)) : ''}
          <div class="meta">${min} min zu Fuß${m ? ` (ca. ${fmtDist(m)} Luftlinie)` : ''} von ${esc(nm(l.from))} zu ${esc(nm(l.to))}${l.platform ? ', inkl. ca. ' + Math.round(l.platform / 60) + ' min vom Eingang zum Bahnsteig' : ''} – du bist um ${hm(l.arr)} dort${buf > 0 ? `, ${buf} min bevor es losgeht` : ''}.</div></div></div>`);
        return;
      }
      parts.push(`<div class="step walk"><div class="ico">${I.walk}</div><div class="grow"><b>${min} min zu Fuß</b>${m ? ` · ca. ${fmtDist(m)}` : ''}<div class="meta">${esc(nm(l.from))} → ${esc(nm(l.to))}</div></div></div>`);
      return;
    }
    // Umstieg (mit Warnung, falls knapp oder durch Verspätung gefährdet)
    const rk = risks[i];
    if (rk) parts.push(changeStep(rk));
    const chain = l.chain || [l.trip];
    const t = w.trips[chain[0]], r = D.routes[t.r];
    const tEnd = w.trips[chain[chain.length - 1]];
    // Halte über alle Fahrten der Kette (bei „sitzen bleiben“ wechselt nur die Liniennummer)
    let stops = [];
    chain.forEach((ti, n) => {
      let s = tripStops(w, ti).map((x) => ({ ...x, ti }));
      if (n === 0) { const a0 = s.findIndex((x) => x.station === l.from && x.dep === l.dep); s = s.slice(Math.max(0, a0)); }
      if (n > 0) { const lastS = stops[stops.length - 1]; if (lastS && s[0] && lastS.station === s[0].station) { s[0] = { ...s[0], arr: lastS.arr, switchTo: ti }; stops.pop(); } }
      stops = stops.concat(s);
    });
    const a = 0;
    const b = stops.findIndex((s, n) => n > a && s.station === l.to && s.ti === chain[chain.length - 1]);
    const mid = stops.slice(a + 1, b);
    const dlA = delayFor(t, l.from), dlB = delayFor(tEnd, l.to);
    const pa = stops[a]?.plat || platformAt(t, l.from), pb = stops[b]?.plat || platformAt(tEnd, l.to);
    const switches = mid.filter((s) => s.switchTo !== undefined);
    const seatNote = switches.map((s) => { const nr = D.routes[w.trips[s.switchTo].r]; return `<div class="seat-note">${NI.seat}<span>In ${esc(nm(s.station))} wird der ${isRail(nr) ? 'Zug' : 'Bus'} zur Linie ${lineBadge(nr, 'sm')} → ${esc(w.trips[s.switchTo].h)}. <b>Sitzen bleiben.</b></span></div>`; }).join('');
    parts.push(`<div class="ride" style="${lineVars(r)}">
      <div class="ride-h">${lineBadge(r)}<div class="grow"><div class="title">${isRail(r) ? 'Zug' : 'Bus'} ${esc(r.short)} → ${esc(tEnd.h)}</div><div class="meta">${esc(r.long || '')}</div></div></div>
      ${seatNote}
      <div class="stopline end first"><div class="t">${hm(l.dep)}${dlA ? `<small style="color:var(--warn)">${hm(l.dep + dlA)}</small>` : ''}</div><div class="rail"><i></i></div>
        <div class="n"><b>${esc(nm(l.from))}</b>${pa ? `<span class="plat big">${esc(platLabel(r, pa))}</span>` : isRail(r) ? '<span class="plat unk">Gleis: siehe Anzeige</span>' : ''}<div class="meta">einsteigen ${delayBadge(dlA)}</div></div></div>
      ${mid.length ? `<details class="mid"><summary class="stopline"><div class="t"></div><div class="rail"></div><div class="n meta">${mid.length} Zwischenhalt${mid.length > 1 ? 'e' : ''} · ${durTxt(l.arr - l.dep)}</div></summary>
        ${mid.map((s) => `<div class="stopline small"><div class="t">${hm(s.dep)}</div><div class="rail"><i></i></div><div class="n">${esc(nm(s.station))}${s.switchTo !== undefined ? ` <span class="meta">· weiter als ${lineBadge(D.routes[w.trips[s.switchTo].r], 'sm')}</span>` : ''}</div></div>`).join('')}</details>`
        : `<div class="stopline"><div class="t"></div><div class="rail"></div><div class="n meta">ohne Zwischenhalt · ${durTxt(l.arr - l.dep)}</div></div>`}
      <div class="stopline end last"><div class="t">${hm(l.arr)}${dlB ? `<small style="color:var(--warn)">${hm(l.arr + dlB)}</small>` : ''}</div><div class="rail"><i></i></div>
        <div class="n"><b>${esc(nm(l.to))}</b>${pb ? `<span class="plat big">${esc(platLabel(D.routes[tEnd.r], pb))}</span>` : isRail(D.routes[tEnd.r]) ? '<span class="plat unk">Gleis: siehe Anzeige</span>' : ''}<div class="meta">aussteigen</div></div></div>
      <a class="ride-link" href="#/trip/${w.base}/${l.trip}/${l.from}">Ganzer Fahrtverlauf ${I.chev}</a>
    </div>`);
  });
  const day = j.dayOff > 0 ? `${dayWord(j.dayOff, true)}` : (names.today ? 'Heute' : '');
  view.innerHTML = `
    <div class="top"><button class="icon-btn card" data-back aria-label="Zurück">${I.back}</button><div style="flex:1;min-width:0"><div class="sub">${esc(day)}</div><h1 class="sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(R.title)}</h1></div></div>
    <div class="card journey-sum"><div class="times num">${hm(j.dep)} – ${hm(j.arr)}</div><div class="meta">${durTxt(j.arr - j.dep)} · ${j.changes <= 0 ? 'direkt' : j.changes + ' Umstieg' + (j.changes > 1 ? 'e' : '')}</div></div>
    <div class="card journey-steps">${parts.join('')}<div class="step goal"><div class="ico">${I.loc}</div><div class="grow"><b>Ankunft ${hm(j.arr)}</b><div class="meta">${esc(nm(j.legs[j.legs.length - 1].to))}</div></div></div></div>
    <div class="hint">Steige werden angezeigt, wo der Fahrplan sie enthält (v. a. an Bahnhöfen).</div>`;
  $('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/route'));
}

// ============ Bausteine für Einstellungsseiten ============
const sw = (key, on) => `<button class="switch ${on ? 'on' : ''}" data-sw="${key}" role="switch" aria-checked="${on}"></button>`;
const row = (title, meta, control, icon = '') => `<div class="srow">${icon ? `<span class="sicon">${icon}</span>` : ''}<div class="grow"><div class="stitle">${title}</div>${meta ? `<div class="meta">${meta}</div>` : ''}</div>${control || ''}</div>`;
const slider = (key, min, max, step, val, unit) => `<div class="slider-row"><input class="range" type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-range="${key}" data-unit="${unit}" style="--p:${Math.round(((val - min) / (max - min)) * 100)}%"><span class="slider-val" data-val="${key}">${unit === '%x' ? Math.round(val * 100) + ' %' : val + ' ' + unit}</span></div>`;
const group = (title, body, note = '') => `<div class="sgroup"><div class="section-h"><h2>${title}</h2></div><div class="card sbody">${body}</div>${note ? `<div class="snote">${note}</div>` : ''}</div>`;

/** Gemeinsame Klick-/Eingabe-Logik für Schalter, Segmente und Regler */
function bindControls(rerender) {
  view.onclick = (e) => {
    const sb = e.target.closest('.seg button');
    if (sb) {
      const sg = sb.closest('.seg'); haptic();
      $$('button', sg).forEach((b) => b.classList.toggle('on', b === sb)); layoutSegs(sg);
      setSetting(sg.dataset.seg, sb.dataset.v);
      if (sg.dataset.rerender) rerender(); else requestAnimationFrame(() => layoutSegs());
      return;
    }
    const t = e.target.closest('[data-sw]');
    if (t) { haptic(); const k = t.dataset.sw; setSetting(k, !settings[k]); t.classList.toggle('on', settings[k]); if (t.dataset.rerender) rerender(); return; }
    return view._click?.(e);
  };
  view.oninput = (e) => {
    const r = e.target.closest('[data-range]'); if (!r) return;
    const k = r.dataset.range, v = +r.value, unit = r.dataset.unit;
    setSetting(k, v);
    r.style.setProperty('--p', Math.round(((v - +r.min) / (+r.max - +r.min)) * 100) + '%');
    const out = $(`[data-val="${k}"]`); if (out) out.textContent = unit === '%x' ? Math.round(v * 100) + ' %' : v + ' ' + unit;
    layoutSegs();
  };
}

// ============ Ansicht: Personalisierung ============
function viewPersonalize() {
  const glass = settings.style === 'glass';
  const demoRoute = D.routes.find((r) => r.color) || D.routes[0] || { short: '10' };
  const demoRoute2 = D.routes.filter((r) => r.color)[3] || D.routes[3] || demoRoute;
  const presetOn = (p) => Object.entries(p.set).every(([k, v]) => settings[k] === v);
  const bgPrev = (id) => `bgprev-${id}`;
  view.innerHTML = `
    <div class="top"><div style="flex:1"><div class="sub">Mach die App zu deiner</div><h1>Personalisierung</h1></div></div>

    <div class="pv-wrap"><div class="card list preview">
      <div class="item dep">${lineBadge(demoRoute)}<div class="grow"><div class="title">Dornbirn Bahnhof</div><div class="meta"><span class="plat">Steig A</span>nächster Halt Schwarzach</div></div><div class="when"><div class="big num">4<small>min</small></div><div class="plan num"><s>08:12</s> <span class="delay late">+2</span></div></div></div>
      <div class="item dep">${lineBadge(demoRoute2)}<div class="grow"><div class="title">Lustenau Millennium Park</div><div class="meta">nächster Halt Dornbirn Marktplatz</div></div><div class="when"><div class="big num">11<small>min</small></div><div class="plan num">08:21 <span class="delay ok">pünktlich</span></div></div></div>
      ${settings.journeyBar ? `<div class="pv-bar"><div class="jbar"><span class="seg-walk" style="left:0;width:10%"></span><span style="left:12%;width:44%;${lineVars(demoRoute)}"></span><span style="left:60%;width:40%;${lineVars(demoRoute2)}"></span></div></div>` : ''}
    </div></div>

    ${group('Designs', `<div class="presets">${PRESETS.map((p) => `<button class="preset ${presetOn(p) ? 'on' : ''}" data-preset="${p.id}">
        <span class="preset-art" data-pstyle="${p.set.style}" data-ptheme="${p.set.theme}" style="--pa:${p.set.accent}"><i class="pb ${bgPrev(p.set.bg)}"></i><i class="pc"></i><i class="pd"></i></span>
        <span class="preset-name">${esc(p.name)}</span></button>`).join('')}</div>`, 'Ein Tipp setzt Stil, Farben, Form und Schrift auf einmal – danach kannst du alles einzeln anpassen.')}

    ${group('Stil', `${seg('style', [['glass', 'Liquid Glass'], ['matte', 'Matt'], ['oled', 'OLED']], settings.style).replace('data-seg="style"', 'data-seg="style" data-rerender="1"')}
      ${settings.style === 'oled' ? '<div class="snote" style="margin:10px 4px 0">OLED ist immer dunkel – echtes Schwarz spart Akku.</div>' : `<div style="height:12px"></div>${seg('theme', [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], settings.theme)}`}`)}

    ${group('Akzentfarbe', `<div class="swatches">${ACCENTS.map(([n, c]) => `<button class="swatch ${settings.accent.toLowerCase() === c.toLowerCase() ? 'on' : ''}" style="--c:${c}" data-accent="${c}" aria-label="${n}" title="${n}"></button>`).join('')}
        <label class="swatch custom ${ACCENTS.some(([, c]) => c.toLowerCase() === settings.accent.toLowerCase()) ? '' : 'on'}" style="--c:${settings.accent}" aria-label="Eigene Farbe"><input type="color" value="${settings.accent}" data-custom></label></div>`)}

    ${glass ? group('Hintergrund', `<div class="bgs">${BACKGROUNDS.map(([id, n]) => `<button class="bgtile ${settings.bg === id ? 'on' : ''}" data-bgset="${id}"><span class="bgtile-art ${bgPrev(id)}"></span><span>${esc(n)}</span></button>`).join('')}</div>
      ${row('Bewegter Hintergrund', 'Farbflächen schweben langsam', sw('bgMotion', settings.bgMotion))}`) : ''}

    ${glass ? group('Glas', `${row('Unschärfe', 'Wie stark der Hintergrund verschwimmt', '')}${slider('blur', 0, 40, 2, settings.blur, 'px')}
      ${row('Deckkraft', 'Wie milchig die Karten sind', '')}${slider('glass', 20, 95, 5, settings.glass, '%')}`) : ''}

    ${group('Form', `${row('Eckenradius', '', '')}${slider('radius', 6, 34, 2, settings.radius, 'px')}
      <div class="slabel">Kartengröße</div>${seg('cardSize', [['s', 'Klein'], ['m', 'Mittel'], ['l', 'Groß']], settings.cardSize)}
      <div class="slabel">Abstände</div>${seg('density', [['compact', 'Kompakt'], ['normal', 'Normal'], ['airy', 'Luftig']], settings.density)}`)}

    ${group('Schrift', `<div class="fonts">${[['system', 'System'], ['rounded', 'Rund'], ['serif', 'Serif'], ['mono', 'Mono']].map(([id, n]) => `<button class="fonttile ${settings.font === id ? 'on' : ''}" data-fontset="${id}"><span class="fonttile-aa" data-fprev="${id}">Aa</span><span>${n}</span></button>`).join('')}</div>
      ${row('Schriftgröße', '', '')}${slider('fontScale', 0.85, 1.3, 0.05, settings.fontScale, '%x')}
      ${row('Kräftige Überschriften', '', sw('boldTitles', settings.boldTitles))}`)}

    ${group('Linienfarben', seg('lineColors', [['line', 'Original'], ['accent', 'Akzent'], ['mono', 'Schlicht']], settings.lineColors).replace('data-seg="lineColors"', 'data-seg="lineColors" data-rerender="1"'), '„Original“ nutzt die Farben der Verkehrsbetriebe, wo vorhanden.')}

    ${group('Anzeige', `${row('Countdown', '„in 4 min“ statt Uhrzeit', sw('countdown', settings.countdown))}
      ${row('Zeitstrahl bei Verbindungen', 'Farbiger Balken mit Fahrt- und Gehzeiten', `<button class="switch ${settings.journeyBar ? 'on' : ''}" data-sw="journeyBar" data-rerender="1"></button>`)}
      ${row('Beschriftung in der Leiste', 'Sonst nur Symbole', `<button class="switch ${settings.tabLabels ? 'on' : ''}" data-sw="tabLabels" data-rerender="1"></button>`)}
      ${row('Begrüßung', 'Auf der Startseite, je nach Tageszeit', `<button class="switch ${settings.greeting ? 'on' : ''}" data-sw="greeting" data-rerender="1"></button>`)}
      ${settings.greeting ? `<input class="field" type="text" maxlength="24" placeholder="Dein Vorname (optional)" value="${esc(settings.name)}" data-name autocomplete="given-name">` : ''}`)}

    ${group('Bewegung', seg('motionLevel', [['full', 'Verspielt'], ['subtle', 'Dezent'], ['off', 'Aus']], settings.motionLevel), 'Steuert Übergänge, Fenster und Animationen in der ganzen App.')}

    <button class="btn ghost" data-reset style="margin-top:4px">Aussehen zurücksetzen</button>
    <div class="hint">Alles bleibt nur auf diesem Gerät.</div>`;

  bindControls(() => { view.classList.add('static'); viewPersonalize(); });
  view._click = (e) => {
    const p = e.target.closest('[data-preset]');
    if (p) { haptic(); setSettings(PRESETS.find((x) => x.id === p.dataset.preset).set); view.classList.add('static'); viewPersonalize(); toast('Design übernommen'); return; }
    const a = e.target.closest('[data-accent]');
    if (a) { haptic(); setSetting('accent', a.dataset.accent); view.classList.add('static'); viewPersonalize(); return; }
    const b = e.target.closest('[data-bgset]');
    if (b) { haptic(); setSetting('bg', b.dataset.bgset); $$('.bgtile').forEach((x) => x.classList.toggle('on', x === b)); return; }
    const f = e.target.closest('[data-fontset]');
    if (f) { haptic(); setSetting('font', f.dataset.fontset); $$('.fonttile').forEach((x) => x.classList.toggle('on', x === f)); layoutSegs(); return; }
    if (e.target.closest('[data-reset]')) { resetSettings(); view.classList.add('static'); viewPersonalize(); toast('Aussehen zurückgesetzt'); }
  };
  $('[data-custom]').oninput = (e) => { setSetting('accent', e.target.value); $('.swatch.custom').style.setProperty('--c', e.target.value); };
  $('[data-custom]').onchange = () => { view.classList.add('static'); viewPersonalize(); };
  const nm = $('[data-name]'); if (nm) nm.onchange = (e) => { setSetting('name', e.target.value.trim()); toast(settings.name ? `Hallo, ${settings.name}!` : 'Name entfernt'); };
  requestAnimationFrame(() => { layoutSegs(); moveTabIndicator(); });
}

// ============ Ansicht: Einstellungen ============
async function viewSettings() {
  const st = dataStatus(); const rt = rtState();
  const { CHANGELOG } = await import('./changelog.js');
  const ver = CHANGELOG[0];
  const nFav = favs.stations.length + favs.lines.length + favs.routes.length;
  const nRecent = (favs.recent || []).length + (favs.recentPlaces || []).length;
  const IC = {
    start: I.home, haptic: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M3 9v6M21 9v6"/></svg>',
    live: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>',
    cal: NI.calendar, news: NI.sparkle, update: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',
    trash: I.trash, hist: I.clock, box: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/></svg>', lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  };
  view.innerHTML = `
    <div class="top"><div style="flex:1"><div class="sub">App, Daten & Infos</div><h1>Einstellungen</h1></div></div>

    ${group('Allgemein', `${row('Startseite', 'Was beim Öffnen der App kommt', '', IC.start)}
      ${seg('startTab', [['route', 'Route'], ['abfahrten', 'Abfahrten']], settings.startTab)}
      ${row('Haptisches Feedback', 'Leichtes Tippen beim Bedienen (iPhone ab iOS 18, Android)', sw('haptics', settings.haptics), IC.haptic)}`)}

    ${group('Routen', `${row('Gehtempo', 'Für Fußwege zur Haltestelle und beim Umsteigen', '', I.walk)}
      ${seg('walkPace', [['slow', 'Gemütlich'], ['normal', 'Normal'], ['fast', 'Zügig']], settings.walkPace)}
      ${row('Puffer beim Losgehen', 'So viel früher bist du an der ersten Haltestelle', '', I.clock)}
      ${seg('startBuffer', [[0, 'Kein'], [2, '2 min'], [3, '3 min'], [5, '5 min']], settings.startBuffer)}`,
      'Gehzeiten rechnen mit Umwegen (Straßen, Kreuzungen). Bei Zügen kommen ca. 2 min vom Eingang zum Bahnsteig dazu, beim Umstieg auf einen Zug mind. 4 min.')}

    ${group('Live-Daten',`${row('Verspätungen', rt.configured ? (rt.ok ? '<span class="live"></span>verbunden' + (D.demo ? ' (simuliert)' : '') : 'nicht erreichbar') : 'Noch keine Echtzeit-Quelle – es gelten die Fahrplanzeiten', '', IC.live)}
      ${D.demo ? row('Simulierte Verspätungen', 'Nur im Demo-Modus', sw('demoLive', settings.demoLive)) : ''}
      <input class="field" type="url" inputmode="url" placeholder="GTFS-Realtime-URL (TripUpdates)" value="${esc(settings.rtUrl)}" data-rturl>`,
      `Die Adresse muss Browser-Zugriffe erlauben (CORS).${rt.error ? ' Letzter Fehler: ' + esc(rt.error) : ''}`)}

    ${group('Fahrplan', row(st.demo ? 'Demo-Daten' : `Gültig ${fmtKey(st.feedStart || st.from)} – ${fmtKey(st.feedEnd || st.to)}${st.stale ? ' · <b style="color:var(--bad)">abgelaufen</b>' : ''}`,
      `${D.stations.length} Haltestellen · ${D.routes.length} Linien · Stand ${new Date(st.generated).toLocaleDateString('de-AT')}`, '', IC.cal))}

    ${group('App', `<button class="srow pressable" data-news>${`<span class="sicon">${IC.news}</span>`}<div class="grow"><div class="stitle">Was ist neu</div><div class="meta">Version ${ver.version} · ${esc(ver.title)}</div></div>${I.chev}</button>
      <button class="srow pressable" data-update><span class="sicon">${IC.update}</span><div class="grow"><div class="stitle">Nach Updates suchen</div><div class="meta">Lädt die neueste Version der App</div></div>${I.chev}</button>`)}

    ${group('Daten & Speicher', `<button class="srow pressable" data-clear="recent"><span class="sicon">${IC.hist}</span><div class="grow"><div class="stitle">Verlauf löschen</div><div class="meta">${nRecent} zuletzt gesuchte Haltestellen & Adressen</div></div></button>
      <button class="srow pressable" data-clear="favs"><span class="sicon">${IC.trash}</span><div class="grow"><div class="stitle">Favoriten löschen</div><div class="meta">${nFav} Haltestellen, Linien & Wege</div></div></button>
      <button class="srow pressable" data-clear="cache"><span class="sicon">${IC.box}</span><div class="grow"><div class="stitle">Offline-Speicher leeren</div><div class="meta">Fahrpläne werden neu geladen</div></div></button>
      <button class="srow pressable danger" data-clear="all"><span class="sicon">${IC.trash}</span><div class="grow"><div class="stitle">Alles zurücksetzen</div><div class="meta">Einstellungen, Favoriten und Speicher – wie neu installiert</div></div></button>`)}

    ${group('Über', `${row('Datenschutz', 'Keine Konten, keine Cloud. Favoriten und Einstellungen bleiben nur auf diesem Gerät. Bei der Adresssuche wird nur der Suchtext an Photon (OpenStreetMap) geschickt.', '', IC.lock)}
      ${row('Datenquellen', st.demo ? 'Demo-Daten (erfunden).' : `${esc(D.meta.source || '')} · <a href="https://data.mobilitaetsverbuende.at/" target="_blank" rel="noopener" style="color:var(--accent)">Datenlizenz Mobilitätsverbünde Österreich</a>. Für die App umgewandelt (verändert). Keine Gewähr für Richtigkeit.`, '', IC.info)}`)}
    <div class="hint">Ländle Bus · Version ${ver.version}</div>`;

  bindControls(() => { view.classList.add('static'); viewSettings(); });
  view._click = async (e) => {
    if (e.target.closest('[data-news]')) { showWhatsNew(true); return; }
    if (e.target.closest('[data-update]')) {
      haptic(); toast('Suche nach Updates …');
      try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
      setTimeout(() => location.reload(), 600); return;
    }
    const c = e.target.closest('[data-clear]'); if (!c) return;
    const what = c.dataset.clear;
    if (what === 'recent') { favs.recent = []; favs.recentPlaces = []; saveFavs(); toast('Verlauf gelöscht'); viewSettings(); }
    if (what === 'favs' && confirm('Alle Favoriten (Haltestellen, Linien und Wege) löschen?')) { favs.stations = []; favs.lines = []; favs.routes = []; saveFavs(); toast('Favoriten gelöscht'); viewSettings(); }
    if (what === 'cache' && confirm('Offline gespeicherte Fahrpläne löschen? Sie werden beim nächsten Öffnen neu geladen.')) {
      for (const k of await caches.keys()) if (k.startsWith('data')) await caches.delete(k);
      toast('Offline-Speicher geleert'); setTimeout(() => location.reload(), 600);
    }
    if (what === 'all' && confirm('Wirklich ALLES zurücksetzen? Einstellungen, Favoriten, Verlauf und Offline-Speicher werden gelöscht.')) {
      Object.keys(localStorage).filter((k) => k.startsWith('vbus.')).forEach((k) => localStorage.removeItem(k));
      for (const k of await caches.keys()) await caches.delete(k);
      location.hash = '#/'; location.reload();
    }
  };
  $('[data-rturl]').onchange = async (e) => {
    setSetting('rtUrl', e.target.value.trim());
    const r = await refreshRealtime(true);
    toast(!settings.rtUrl ? 'Live-Feed entfernt' : r.ok ? `Live-Feed verbunden (${r.delays.size} Fahrten)` : 'Feed nicht erreichbar');
    viewSettings();
  };
  requestAnimationFrame(() => { layoutSegs(); moveTabIndicator(); });
}

function viewNotFound() {
  view.innerHTML = `<div class="card empty" style="margin-top:40px"><b>Nicht gefunden</b>Diese Seite gibt es (heute) nicht.<br><br><a class="btn" href="#/">Zur Startseite</a></div>`;
}

// ============ „Was ist neu“ ============
const NEWS_KEY = 'vbus.seenVersion';
const NI = {
  route: I.route, clock: I.clock, search: I.search, star: I.star, home: I.home, walk: I.walk,
  train: '<svg viewBox="0 0 24 24"><rect x="5.5" y="3.5" width="13" height="14" rx="3"/><path d="M5.5 11h13M9 21l1.5-3.5M15 21l-1.5-3.5"/><circle cx="9" cy="14.3" r=".9" fill="currentColor"/><circle cx="15" cy="14.3" r=".9" fill="currentColor"/></svg>',
  platform: '<svg viewBox="0 0 24 24"><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M10 8h4M12 8v6"/><path d="M4 21h16"/></svg>',
  seat: '<svg viewBox="0 0 24 24"><path d="M7 3v9a2 2 0 0 0 2 2h7l2 6M7 14l-1 6M9 9h6"/></svg>',
  sofa: '<svg viewBox="0 0 24 24"><path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4ZM6 19v2M18 19v2"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z"/><path d="M19 3v3M17.5 4.5h3"/></svg>',
};
async function showWhatsNew(force = false) {
  const { CHANGELOG, WELCOME } = await import('./changelog.js');
  const latest = CHANGELOG[0].version;
  const latestHash = String(JSON.stringify(CHANGELOG[0].items).split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7));
  const seen = +localStorage.getItem(NEWS_KEY) || 0;
  const changedLatest = seen === latest && localStorage.getItem(NEWS_KEY + '.hash') !== latestHash;
  const markSeen = () => { localStorage.setItem(NEWS_KEY, String(latest)); localStorage.setItem(NEWS_KEY + '.hash', latestHash); };
  if (!force && seen > latest) { markSeen(); return; }
  if (!force && seen === latest && !changedLatest) return;
  // Gruppen: ein Abschnitt pro Update. Wer länger nicht da war, sieht alle Updates seit dem letzten Besuch.
  let title, sub, groups;
  if (!seen && !force) {
    title = WELCOME.title; sub = 'Deine persönliche Bus- & Bahn-App für Vorarlberg';
    groups = [{ items: WELCOME.items }];
  } else {
    const news = force ? CHANGELOG.slice(0, 6) : changedLatest ? CHANGELOG.slice(0, 1) : CHANGELOG.filter((c) => c.version > seen);
    title = 'Was ist neu';
    sub = force ? 'Die letzten Updates' : news.length > 1 ? `${news.length} Updates seit deinem letzten Besuch` : news[0].title;
    const fmtD = (d) => new Date(d + 'T12:00').toLocaleDateString('de-AT', { day: 'numeric', month: 'long' });
    groups = news.map((c) => ({ head: news.length > 1 ? `<span class="news-v">Update ${c.version}</span><span class="news-vt">${esc(c.title)}</span><span class="news-vd">${esc(fmtD(c.date))}</span>` : '', items: c.items, app: c.app }));
  }
  // Neue App vorstellen: Karte + Knopf, der direkt zur App führt
  const app = (groups.find((g) => g.app) || {}).app;
  let n = 0; const stag = () => Math.min(n++, 10); // Animation gestaffelt, aber nicht ewig
  const root = document.createElement('div');
  root.className = 'news-root';
  root.innerHTML = `<div class="news-bg"></div>
    <div class="news card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="news-glow"></div>
      <div class="news-badge">${NI.sparkle}</div>
      <h2>${esc(title)}</h2><p class="news-sub">${esc(sub)}</p>
      <div class="news-list">${groups.map((g) => (g.head ? `<div class="news-head" style="--i:${stag()}">${g.head}</div>` : '') +
        (g.app ? `<a class="news-app" style="--i:${stag()}" href="${esc(g.app.url)}" target="_blank" rel="noopener"><img src="${esc(g.app.icon)}" alt=""><div><b>${esc(g.app.name)}</b><small>${esc(g.app.tagline)}</small></div><span>Öffnen</span></a>` : '') +
        g.items.map(([ic, h, txt]) => `<div class="news-item" style="--i:${stag()}"><span class="ico">${NI[ic] || NI.sparkle}</span><div><b>${esc(h)}</b><div class="meta">${esc(txt)}</div></div></div>`).join('')).join('')}</div>
      ${app ? `<a class="btn news-go" href="${esc(app.url)}" target="_blank" rel="noopener" style="--i:${stag()}">${esc(app.button)}</a>` : ''}
      <button class="btn ${app ? 'news-later' : ''}" data-ok style="--i:${stag()}">${app ? 'Später' : 'Los geht’s'}</button>
    </div>`;
  document.body.appendChild(root); lockScroll();
  const close = () => {
    haptic(); markSeen();
    root.classList.add('out'); setTimeout(() => { root.remove(); unlockScroll(); }, 380);
  };
  $('[data-ok]', root).onclick = close;
  root.querySelectorAll('a[target]').forEach((a) => a.addEventListener('click', markSeen)); // Link zur neuen App: gilt als gesehen
  $('.news-bg', root).onclick = close;
}

// ============ Router ============
async function route() {
  clearTimers(); view.onclick = null; view.oninput = null; view._click = null;
  view.classList.remove('static'); // Einblend-Animation nur beim Seitenwechsel, nicht beim Neuzeichnen
  unlockScroll(); // Sicherheitsnetz: nach einem Seitenwechsel ohne offenes Fenster nie gesperrt bleiben
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs || '');
  const tab = !parts[0] || parts[0] === 'route' || parts[0] === 'journey' ? 'route'
    : parts[0] === 'settings' ? 'settings' : parts[0] === 'style' ? 'style' : 'home';
  $$('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  moveTabIndicator();
  if (!D.ready) return;
  try {
    switch (parts[0]) {
      case undefined: await viewRoute(params); break; // Start = Route
      case 'abfahrten': await viewHome(); break;
      case 'style': viewPersonalize(); break;
      case 'journey': await viewJourney(+parts[1]); break;
      case 'station': await viewStation(+parts[1]); break;
      case 'trip': await viewTrip(parts[1], +parts[2], parts[3] !== undefined ? +parts[3] : undefined); break;
      case 'line': await viewLine(decodeURIComponent(parts[1])); break;
      case 'near': await viewNear(decodeURIComponent(parts.slice(1).join('/'))); break;
      case 'route': await viewRoute(params); break;
      case 'settings': viewSettings(); break;
      default: viewNotFound();
    }
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="card empty" style="margin-top:40px"><b>Da ist etwas schiefgelaufen</b>${esc(err.message)}<br><br><a class="btn" href="#/">Zur Startseite</a></div>`;
  }
  window.scrollTo({ top: 0 });
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && D.ready) route(); });

// Tab-Leiste: erneutes Tippen scrollt nach oben
$('.tabbar').addEventListener('click', (e) => {
  const a = e.target.closest('a'); if (!a) return; haptic();
  if (a.classList.contains('on') && location.hash === a.getAttribute('href')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});

// ============ Start ============
(async () => {
  view.innerHTML = '<div class="card list" style="margin-top:60px"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  try { await initData(); } catch (e) {
    view.innerHTML = `<div class="card empty" style="margin-top:60px"><b>Daten konnten nicht geladen werden</b>${esc(e.message)}<br>Bist du offline? Beim ersten Start braucht die App Internet.</div>`;
    return;
  }
  // Wunsch-Startseite
  if ((!location.hash || location.hash === '#/') && settings.startTab === 'abfahrten') history.replaceState(null, '', '#/abfahrten');
  route();
  requestAnimationFrame(() => moveTabIndicator());
  setTimeout(() => showWhatsNew().catch(() => {}), 450);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Neue Version installiert → einmal neu laden, damit sie sofort aktiv ist
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
