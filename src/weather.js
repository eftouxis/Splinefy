// Καιρός: κορυφή της Αρχικής (μέγιστη, τώρα, βροχή, αέρας) και σελίδα #/weather (ώρα με την ώρα, 7 μέρες). Στοιχεία από το Open-Meteo (δωρεάν, χωρίς κλειδί).
// Η περιοχή δεν είναι στον κώδικα: τη διαλέγει ο καθένας και μένει στον προσωπικό του χώρο. Στο Open-Meteo πάει μόνο το σημείο της περιοχής.
import * as store from './store.js';
import { goalSpace } from './plan.js';
import { isApp, appVersion } from './native.js';

const KEY = 'weather7', KEEP = 8, FRESH = 20 * 60000, LIVE = 90 * 60000, RETRY = 2 * 60000;
/** κωδικός WMO → rain | snow | '' */
export const wet = (c) => ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || (c >= 95 && c <= 99) ? 'rain' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : '');
export const icon = (c, day = true) => (c >= 95 ? '⛈️' : wet(c) === 'snow' ? '🌨️' : wet(c) ? '🌧️' : c >= 45 ? '🌫️' : c === 3 ? '☁️' : c === 2 ? (day ? '⛅' : '☁️') : day ? '☀️' : '🌙');

/** {name, lat, lon} ή {off: 1} ή null (δεν έχει διαλέξει ακόμα) */
export const place = () => store.records('pref', [goalSpace()]).find((r) => r.id === 'weather') || null;
export const setPlace = (p) => store.put(goalSpace(), 'weather', { type: 'pref', off: 0, ...p });
/** οι περιοχές του· η πρώτη είναι της Αρχικής */
export const places = () => { const p = place(); return Array.isArray(p?.places) ? p.places.filter(has) : has(p) ? [{ name: p.name, lat: p.lat, lon: p.lon }] : []; };
/** name/lat/lon = η πρώτη, για συσκευή που έχει ακόμα την προηγούμενη έκδοση */
export const setPlaces = (l) => setPlace({ places: l, name: l[0]?.name || '', lat: l[0]?.lat ?? null, lon: l[0]?.lon ?? null });
const has = (p) => !!p && p.lat != null && p.lon != null;
// «Εκεί που βρίσκομαι»: ισχύει για αυτή τη συσκευή. Το σημείο δεν συγχρονίζεται και δεν μπαίνει στα δεδομένα· αν δεν υπάρχει τοποθεσία, δείχνει την περιοχή
const GEO = 'weatherGeo', MOVE = 15 * 60000, LOST = 3 * 3600000;
const geo = () => { try { return JSON.parse(localStorage.getItem(GEO)) || null; } catch (_) { return null; } };
const keep = (g) => localStorage.setItem(GEO, JSON.stringify(g));
export const hereOn = () => !!geo();
export const hereOff = () => localStorage.removeItem(GEO);
/** σημείο με ακρίβεια περίπου χιλιομέτρου. Λάθη: 'apk' (παλιά εφαρμογή κινητού), 'denied', 'none' */
const locate = () => new Promise((res, rej) => {
  const fail = (c) => rej(Object.assign(new Error(c), { code: c }));
  if (isApp && appVersion() < 21) { fail('apk'); return; }
  if (!navigator.geolocation) { fail('none'); return; }
  navigator.geolocation.getCurrentPosition((x) => res({ lat: Math.round(x.coords.latitude * 100) / 100, lon: Math.round(x.coords.longitude * 100) / 100 }), (e) => fail(e.code === 1 ? 'denied' : 'none'), { enableHighAccuracy: false, maximumAge: 10 * 60000, timeout: 15000 });
});
export async function useHere() { const x = await locate(); keep({ ...x, at: Date.now() }); if (place()?.off) await setPlace({}); }
/** το σημείο που δείχνει η Αρχική */
export const spot = () => { const g = geo(), p = place(); return has(g) ? g : has(p) ? p : null; };
export const spotName = () => (has(geo()) ? 'εδώ που είσαι' : place()?.name || '');
export const where = (p) => `${p.lat},${p.lon}`;

const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
const read = (p) => (has(p) ? all()[where(p)] || null : null);
function write(s) {
  const m = Object.values({ ...all(), [s.w]: s }).sort((a, b) => b.at - a.at).slice(0, KEEP);
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(m.map((x) => [x.w, x])))); localStorage.removeItem('weather');
}
const num = (x) => (x == null || x === '' || !isFinite(x) ? null : Number(x));
/** km/h → μποφόρ */
export const bft = (v) => { if (v == null) return null; const i = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118].findIndex((x) => Math.round(v) < x); return i < 0 ? 12 : i; };
/** από πού φυσάει */
export const from = (g) => (g == null ? '' : ['Β', 'ΒΑ', 'Α', 'ΝΑ', 'Ν', 'ΝΔ', 'Δ', 'ΒΔ'][Math.round((((g % 360) + 360) % 360) / 45) % 8]);
/** απάντηση του Open-Meteo → όσα κρατάμε */
export function pack(j, at, p) {
  const c = j.current || {}, d = j.daily || {}, h = j.hourly || {}, days = {};
  (d.time || []).forEach((t, i) => { days[t] = { max: num(d.temperature_2m_max?.[i]), min: num(d.temperature_2m_min?.[i]), pop: num(d.precipitation_probability_max?.[i]), code: num(d.weather_code?.[i]), b: bft(num(d.wind_speed_10m_max?.[i])), g: num(d.wind_direction_10m_dominant?.[i]) }; });
  const hours = (h.time || []).map((t, i) => ({ h: String(t).slice(0, 13), t: num(h.temperature_2m?.[i]), code: num(h.weather_code?.[i]), pop: num(h.precipitation_probability?.[i]), b: bft(num(h.wind_speed_10m?.[i])), g: num(h.wind_direction_10m?.[i]), day: h.is_day?.[i] !== 0 })).filter((x) => x.t != null);
  return { at, w: where(p), off: num(j.utc_offset_seconds), t: num(c.temperature_2m), code: num(c.weather_code), b: bft(num(c.wind_speed_10m)), g: num(c.wind_direction_10m), day: c.is_day !== 0, days, hours };
}
/** η ώρα εκεί: «2026-05-20T14» */
const hourAt = (s) => new Date(Date.now() + (s.off ?? -new Date().getTimezoneOffset() * 60) * 1000).toISOString().slice(0, 13);
const dayAt = (s) => hourAt(s).slice(0, 10);
/** ήλιος, σύννεφα, βροχή…: το εφέ */
export const sky = (c, day = true) => wet(c) || (c >= 45 && c <= 48 ? 'fog' : c === 3 ? 'cloud' : !day ? 'night' : c === 2 ? 'part' : 'sun');
/** ό,τι δείχνει η Αρχική τώρα· null = δεν υπάρχει πρόγνωση για σήμερα. Το «τώρα» και το φόντο μόνο όσο η μέτρηση είναι πρόσφατη */
export function now(p = spot()) {
  const s = read(p); if (!s || place()?.off) return null;
  const d = s.days?.[dayAt(s)]; if (!d || d.max == null) return null;
  const live = Date.now() - s.at < LIVE && s.code != null;
  return { max: Math.round(d.max), min: d.min == null ? null : Math.round(d.min), t: live && s.t != null ? Math.round(s.t) : null, pop: d.pop, icon: icon((live ? s.code : d.code) ?? 0, live ? s.day : true), wet: live ? wet(s.code) : '',
    sky: live ? sky(s.code, s.day) : '', b: live ? s.b ?? null : null, from: live ? from(s.g) : '' };
}
/** για τη σελίδα: {at, today, days: [{d, max, min, pop, icon, b, g}], hours(d)}· οι ώρες της σημερινής: από τώρα και για 24 ώρες */
export function forecast(p) {
  const s = read(p); if (!s) return null; const h = hourAt(s), t = h.slice(0, 10);
  const days = Object.entries(s.days).filter(([d, x]) => d >= t && x.max != null).map(([d, x]) => ({ d, ...x, icon: icon(x.code ?? 0) })); if (!days.length) return null;
  return { at: s.at, today: t, days, hours: (d) => (d === t ? s.hours.filter((x) => x.h >= h).slice(0, 25) : s.hours.filter((x) => x.h.startsWith(d))).map((x) => ({ ...x, icon: icon(x.code ?? 0, x.day) })) };
}
const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const fresh = (p) => { const s = read(p); return !!s && Date.now() - s.at < FRESH && !!s.days?.[dayAt(s)]; };
const Q = '&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code,precipitation_probability,wind_speed_10m,wind_direction_10m,is_day'
  + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,wind_speed_10m_max,wind_direction_10m_dominant&timezone=auto&forecast_days=7';
const bring = async (p) => write(pack(await get(`https://api.open-meteo.com/v1/forecast?latitude=${Number(p.lat)}&longitude=${Number(p.lon)}${Q}`), Date.now(), p));
/** μια περιοχή της σελίδας· true = ήρθε καινούργιος, σφάλμα αν δεν απαντά */
export async function loadFor(p) { if (fresh(p)) return false; await bring(p); return true; }
let tried = { w: '', at: 0 };
/** φέρνει τον καιρό αν πάλιωσε ή αν άλλαξες μέρος· true = ήρθε καινούργιος */
export async function load() {
  const p = place(), g = geo(), t = Date.now(); if (p?.off || (!g && !has(p)) || navigator.onLine === false) return false;
  const moved = g && t - (g.at || 0) >= MOVE, key = `${g ? 'g' : ''}${spot() ? where(spot()) : ''}`; let to = spot(), ng = null;
  if ((fresh(to) && !moved) || (tried.w === key && t - tried.at < RETRY)) return false;
  tried = { w: key, at: t };
  if (moved) {
    const x = await locate().catch(() => null);
    if (x) { const near = has(g) && Math.abs(x.lat - g.lat) < 0.05 && Math.abs(x.lon - g.lon) < 0.05; ng = { ...(near ? { lat: g.lat, lon: g.lon } : x), at: Date.now() }; to = ng; }      // λίγα χιλιόμετρα: ίδιος καιρός
    else if (has(p) && t - (g.at || 0) > LOST) { ng = { at: g.at || 0 }; to = p; }                       // ώρες χωρίς τοποθεσία: η περιοχή
  }
  const save = () => { if (ng && geo()) keep(ng); };
  if (!to) return false;
  if (fresh(to)) { save(); return true; }
  try { await bring(to); save(); return true; } catch (_) { return false; }          // χωρίς ίντερνετ: μένει ό,τι υπάρχει
}
/** περιοχές με αυτό το όνομα */
export async function find(q) {
  const j = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=el`);
  return (j.results || []).map((r) => ({ name: String(r.name || ''), sub: [...new Set([r.admin3, r.admin1, r.country].filter((x) => x && x !== r.name))].join(', '), lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100 }));
}
/** <html data-sky="…">: υπάρχει φόντο καιρού στην Αρχική. data-wx="rain|snow": πέφτει κάτι (ο εποχικός στολισμός κρύβει τα δικά του) */
export function mark() { const n = now(), d = document.documentElement.dataset; if (n?.sky) d.sky = n.sky; else delete d.sky; if (n?.wet) d.wx = n.wet; else delete d.wx; }
