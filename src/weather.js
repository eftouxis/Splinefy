// Καιρός στην κορυφή της Αρχικής: μέγιστη της ημέρας, τώρα, πιθανότητα βροχής. Στοιχεία από το Open-Meteo (δωρεάν, χωρίς κλειδί).
// Η περιοχή δεν είναι στον κώδικα: τη διαλέγει ο καθένας και μένει στον προσωπικό του χώρο. Στο Open-Meteo πάει μόνο το σημείο της περιοχής.
import * as store from './store.js';
import { goalSpace } from './plan.js';
import { today } from './util.js';
import { isApp, appVersion } from './native.js';

const KEY = 'weather', FRESH = 20 * 60000, LIVE = 90 * 60000, RETRY = 2 * 60000;
/** κωδικός WMO → rain | snow | '' */
export const wet = (c) => ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || (c >= 95 && c <= 99) ? 'rain' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : '');
export const icon = (c, day = true) => (c >= 95 ? '⛈️' : wet(c) === 'snow' ? '🌨️' : wet(c) ? '🌧️' : c >= 45 ? '🌫️' : c === 3 ? '☁️' : c === 2 ? (day ? '⛅' : '☁️') : day ? '☀️' : '🌙');

/** {name, lat, lon} ή {off: 1} ή null (δεν έχει διαλέξει ακόμα) */
export const place = () => store.records('pref', [goalSpace()]).find((r) => r.id === 'weather') || null;
export const setPlace = (p) => store.put(goalSpace(), 'weather', { type: 'pref', off: 0, ...p });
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
const spot = () => { const g = geo(), p = place(); return has(g) ? g : has(p) ? p : null; };
export const spotName = () => (has(geo()) ? 'εδώ που είσαι' : place()?.name || '');
const where = (p) => `${p.lat},${p.lon}`;

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (_) { return null; } };
const num = (x) => (x == null || x === '' || !isFinite(x) ? null : Number(x));
/** απάντηση του Open-Meteo → όσα κρατάμε */
export function pack(j, at, p) {
  const c = j.current || {}, d = j.daily || {}, days = {};
  (d.time || []).forEach((t, i) => { days[t] = { max: num(d.temperature_2m_max?.[i]), pop: num(d.precipitation_probability_max?.[i]), code: num(d.weather_code?.[i]) }; });
  return { at, w: where(p), t: num(c.temperature_2m), code: num(c.weather_code), day: c.is_day !== 0, days };
}
/** ό,τι δείχνει η Αρχική τώρα· null = δεν υπάρχει πρόγνωση για σήμερα. Το «τώρα» και το φόντο μόνο όσο η μέτρηση είναι πρόσφατη */
export function now() {
  const p = spot(), s = read(); if (!p || place()?.off || !s || s.w !== where(p)) return null;
  const d = s.days?.[today()]; if (!d || d.max == null) return null;
  const live = Date.now() - s.at < LIVE && s.code != null;
  return { max: Math.round(d.max), t: live && s.t != null ? Math.round(s.t) : null, pop: d.pop, icon: icon((live ? s.code : d.code) ?? 0, live ? s.day : true), wet: live ? wet(s.code) : '' };
}
const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
let tried = { w: '', at: 0 };
/** φέρνει τον καιρό αν πάλιωσε ή αν άλλαξες μέρος· true = ήρθε καινούργιος */
export async function load() {
  const p = place(), g = geo(), t = Date.now(); if (p?.off || (!g && !has(p)) || navigator.onLine === false) return false;
  const s = read(), fresh = (x) => !!x && !!s && s.w === where(x) && t - s.at < FRESH && !!s.days?.[today()];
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
  try {
    const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${Number(to.lat)}&longitude=${Number(to.lon)}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,precipitation_probability_max,weather_code&timezone=auto&forecast_days=2`);
    save(); localStorage.setItem(KEY, JSON.stringify(pack(j, Date.now(), to))); return true;
  } catch (_) { return false; }          // χωρίς ίντερνετ: μένει ό,τι υπάρχει
}
/** περιοχές με αυτό το όνομα */
export async function find(q) {
  const j = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=el`);
  return (j.results || []).map((r) => ({ name: String(r.name || ''), sub: [...new Set([r.admin3, r.admin1, r.country].filter((x) => x && x !== r.name))].join(', '), lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100 }));
}
/** βροχή / χιόνι τώρα → <html data-wx="…"> (το διαβάζει και ο εποχικός στολισμός, για να μην πέφτουν δύο πράγματα μαζί) */
export function mark() { const k = now()?.wet, d = document.documentElement; if (k) d.dataset.wx = k; else delete d.dataset.wx; }
