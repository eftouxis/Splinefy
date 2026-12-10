// 🥗 Διατροφή — εβδομαδιαίο πρόγραμμα (έρχεται ως .json από Ρυθμίσεις → Εισαγωγή), τι έφαγα σήμερα, 👍/👎 ανά γεύμα, βάρος.
// Όλα στον προσωπικό χώρο του καθενός. Στον κώδικα δεν υπάρχει κανένα προσωπικό στοιχείο.
import * as store from './store.js';
import { today } from './util.js';

export const me = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
const rec = (type) => { const sp = me(); return sp ? store.records(type, [sp]) : []; };
export const plan = () => rec('fplan').sort((a, b) => ((a._m || '') < (b._m || '') ? 1 : -1))[0] || null;
/** ημέρα του προγράμματος: 0 = Δευτέρα … 6 = Κυριακή */
export const dayIdx = (d = today()) => (new Date(`${d}T12:00`).getDay() + 6) % 7;
export const log = (d = today()) => rec('flog').find((r) => r.d === d) || null;
export async function toggleMeal(d, mi) {
  const l = log(d); const done = { ...(l?.done || {}) }; done[mi] = done[mi] ? null : 1;
  return store.put(me(), l?.id || `flog-${d}`, { type: 'flog', d, done });
}
export const prefs = () => rec('fpref')[0]?.v || {};
export async function rate(key, v) { const r = rec('fpref')[0]; const cur = r?.v || {}; return store.put(me(), r?.id || 'fpref', { type: 'fpref', v: { ...cur, [key]: cur[key] === v ? null : v } }); }
export const weights = () => rec('fweight').filter((r) => r.w > 0).sort((a, b) => (a.d < b.d ? -1 : 1));
export async function addWeight(d, w, fat = null) { return store.put(me(), `fw-${d}`, { type: 'fweight', d, w, fat }); }
export async function delWeight(id) { return store.del(me(), id); }
export const notes = () => rec('fpref')[0]?.n || {};
export async function note(key, t) { const r = rec('fpref')[0]; return store.put(me(), r?.id || 'fpref', { type: 'fpref', n: { ...(r?.n || {}), [key]: t } }); }
export async function setWater(d, n) { const l = log(d); return store.put(me(), l?.id || `flog-${d}`, { type: 'flog', d, water: Math.max(0, n) }); }
/** μετρήσεις σώματος: w κιλά, fat %, fkg λίπος kg, mus μυϊκή kg, visc σπλαχνικό, wat νερό %, waist μέση cm */
export const MEAS = [['w', 'Βάρος', 'kg', 2], ['fat', 'Λίπος', '%', 1], ['fkg', 'Λίπος', 'kg', 1], ['mus', 'Μυϊκή μάζα', 'kg', 1], ['visc', 'Σπλαχνικό λίπος', '', 0], ['wat', 'Νερό σώματος', '%', 1], ['waist', 'Μέση', 'cm', 0]];
export const measTxt = (r) => MEAS.filter(([k]) => r[k] != null && r[k] !== '').map(([k, l, u, d]) => `${l} ${Number(r[k]).toLocaleString('el-GR', { maximumFractionDigits: d })}${u ? ' ' + u : ''}`).join(' · ');
