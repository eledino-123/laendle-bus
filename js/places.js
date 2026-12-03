// Adress- und Ortssuche über Photon (OpenStreetMap-Daten, https://photon.komoot.io).
// Orte werden als Schlüssel "@lat,lon|Name" gespeichert, der eigene Standort als "@here".

const BBOX = '9.45,46.78,10.30,47.65'; // Vorarlberg + Rand
const cache = new Map();

export async function searchAddresses(q, signal) {
  q = q.trim();
  if (q.length < 3) return [];
  if (cache.has(q)) return cache.get(q);
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=de&limit=7&bbox=${BBOX}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('Adresssuche nicht erreichbar');
  const j = await r.json();
  const seen = new Set();
  const out = [];
  for (const f of j.features || []) {
    const p = f.properties || {};
    if (p.osm_key === 'highway' && p.osm_value === 'bus_stop') continue; // Haltestellen kommen aus dem Fahrplan
    const [lon, lat] = f.geometry.coordinates;
    const street = [p.street, p.housenumber].filter(Boolean).join(' ');
    const place = [p.postcode, p.city || p.town || p.village || p.locality].filter(Boolean).join(' ');
    let name, sub;
    if (p.type === 'house') { name = street || p.name; sub = place; }
    else if (p.type === 'street') { name = p.name; sub = place; }
    else { name = p.name || street; sub = [street, place].filter(Boolean).join(', '); }
    if (!name) continue;
    const label = sub ? `${name}, ${sub.replace(/^\d{4}\s/, '')}` : name;
    const k = name + '|' + sub;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ name, sub, lat, lon, key: placeKey(lat, lon, label), kind: p.type === 'house' || p.type === 'street' ? 'addr' : 'poi' });
  }
  cache.set(q, out);
  return out;
}

export const placeKey = (lat, lon, name) => `@${lat.toFixed(5)},${lon.toFixed(5)}|${name}`;
export const isPlaceKey = (k) => typeof k === 'string' && k.startsWith('@');
export function parsePlaceKey(k) {
  if (k === '@here') return { here: true, name: 'Mein Standort' };
  const m = /^@(-?[\d.]+),(-?[\d.]+)\|(.*)$/.exec(k || '');
  return m ? { lat: +m[1], lon: +m[2], name: m[3] } : null;
}
