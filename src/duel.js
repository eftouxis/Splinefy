// ⚔️ 7 Wonders Duel: μέτρημα στο τέλος της παρτίδας και ιστορικό. Κοινός χώρος: φαίνεται και στους δύο.
// duel = μία παρτίδα {d, at, names: [2], how: pts | mil | sci, win: 0/1 (μόνο σε mil/sci), v: {κατηγορία: [2]}, mil: −10…10}
// v.gold = νομίσματα, όχι πόντοι. mil > 0: πόντοι στρατού για τον 1ο, < 0: για τον 2ο. Τα σύνολα δεν γράφονται, βγαίνουν πάντα από αυτά.
// Τα αποθηκευμένα ονόματα είναι τα ίδια με του Wizard (wizp).
import * as store from './store.js';
import { today } from './util.js';

export const SP = 'shared';
/** κλειδί, όνομα, χρώμα φύλλου */
export const CATS = [['blue', 'Μπλε', '#2f6fc4'], ['green', 'Πράσινες', '#2e9d5b'], ['yellow', 'Κίτρινες', '#e5b52c'], ['purple', 'Μωβ', '#7d4bb0'], ['wonder', 'Θαύματα', ''], ['prog', 'Δείκτες Προόδου', ''], ['gold', 'Νομίσματα', '']];
export const HOW = { pts: 'Πόντοι', mil: 'Στρατός', sci: 'Επιστήμη' };
const num = (x) => (x == null ? null : Number(x) || 0);
const clean = (g) => ({ ...g, mil: num(g.mil) || 0, v: Object.fromEntries(CATS.filter(([k]) => Array.isArray(g.v?.[k])).map(([k]) => [k, g.v[k].map(num)])) });
export const games = () => store.records('duel', [SP]).map(clean).sort((a, b) => b.at - a.at);
export const milPts = (g, i) => Math.max(0, i ? -g.mil : g.mil);
export const catPts = (g, k, i) => { const n = g.v[k]?.[i] || 0; return k === 'gold' ? Math.floor(n / 3) : n; };
export const total = (g, i) => CATS.reduce((s, [k]) => s + catPts(g, k, i), milPts(g, i));
/** ο νικητής: 0 ή 1, −1 = μοιρασμένη νίκη. Σε ισοπαλία μετράνε τα μπλε */
export function winner(g) {
  if (g.how !== 'pts') return g.win;
  const d = total(g, 0) - total(g, 1) || catPts(g, 'blue', 0) - catPts(g, 'blue', 1);
  return d > 0 ? 0 : d < 0 ? 1 : -1;
}
export const byBlue = (g) => g.how === 'pts' && total(g, 0) === total(g, 1) && winner(g) >= 0;
/** νίκες ανά ζευγάρι παικτών, όποιος κι αν γράφτηκε πρώτος */
export function tally() {
  const m = new Map();
  for (const g of games()) {
    const n = [...g.names].sort((a, b) => a.localeCompare(b, 'el')), k = JSON.stringify(n);
    const t = m.get(k) || { names: n, w: [0, 0], tie: 0 }, w = winner(g);
    if (w < 0) t.tie++; else t.w[n.indexOf(g.names[w])]++;
    m.set(k, t);
  }
  return [...m.values()];
}

const KEY = 'duelDraft';
export function draft() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; } }
export function setDraft(x) { try { if (x) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY); } catch (_) { /* */ } }
export const blank = (names = games()[0]?.names || ['', '']) => ({ names: [...names], how: 'pts', win: -1, v: {}, mil: 0 });
/** διόρθωση παρτίδας που σβήστηκε στο μεταξύ (από άλλη συσκευή): ξαναμπαίνει, με την ώρα που παίχτηκε */
export const save = ({ id, ...f }) => { const g = id && store.anyRecord(SP, id); return store.put(SP, id || null, g ? (g._x ? { type: 'duel', d: g.d, at: g.at, ...f } : f) : { type: 'duel', d: today(), at: Date.now(), ...f }); };
