// 🔟 Phase 10: σκορ και φάσεις για 2 έως 4 παίκτες. Κοινός χώρος: το ιστορικό φαίνεται και στους δύο. Τα ονόματα είναι τα ίδια με του Wizard (wizp).
// p10 = μία παρτίδα {d, at, names, dealer, tb: ποιος κέρδισε την ισοπαλία, done: [{o: ποιος βγήκε, f: έκανε τη φάση, p: πόντοι από όσα έμειναν}]}
// Φάσεις, σύνολα και νικητής δεν γράφονται πουθενά: βγαίνουν πάντα από τα done, άρα κάθε διόρθωση τα ξαναϋπολογίζει όλα.
// Ο γύρος που παίζεται τώρα μένει στη συσκευή (localStorage) και γράφεται στην παρτίδα μόλις κλείσει.
import * as store from './store.js';
import { today, nums } from './util.js';

export const SP = 'shared', NUM = [2, 3, 4], LAST = 10;
export const PHASES = ['2 τριάδες', '1 τριάδα + κέντα 4', '1 τετράδα + κέντα 4', 'Κέντα 7', 'Κέντα 8', 'Κέντα 9', '2 τετράδες', '7 φύλλα ίδιου χρώματος', '1 πεντάδα + 1 ζευγάρι', '1 πεντάδα + 1 τριάδα'];
/** ένα παράδειγμα για την εικόνα κάθε φάσης: ομάδες από [αριθμός, χρώμα 0–3]. Ανάμεικτα χρώματα όπου το χρώμα δεν μετράει */
const set = (n, k, c = 0) => Array.from({ length: k }, (_, i) => [n, (i + c) % 4]), run = (n, k) => Array.from({ length: k }, (_, i) => [n + i, (i * 3 + 1) % 4]);
export const SHOW = [[set(5, 3), set(9, 3, 1)], [set(8, 3), run(3, 4)], [set(6, 4), run(2, 4)], [run(3, 7)], [run(2, 8)], [run(1, 9)], [set(4, 4), set(11, 4)],
  [[1, 3, 4, 6, 8, 9, 12].map((n) => [n, 1])], [set(7, 5), set(2, 2, 1)], [set(10, 5), set(3, 3, 1)]];
/** πόντοι ανά φύλλο που έμεινε στο χέρι */
export const CARDS = [[5, '1–9'], [10, '10–12'], [15, 'Skip'], [25, 'Wild']];
const clean = (g) => ({ ...g, dealer: Number(g.dealer) || 0, done: (g.done || []).map((r) => ({ ...r, p: nums(r.p) })) });
export const games = () => store.records('p10', [SP]).map(clean).sort((a, b) => b.at - a.at);
export const game = (id) => games().find((g) => g.id === id) || null;

/** πόσες φάσεις έχει κάνει ο καθένας πριν από τον γύρο r */
export const before = (g, r) => g.names.map((_, i) => g.done.slice(0, r).filter((x) => x.f[i]).length);
/** η παρτίδα κλείνει στον πρώτο γύρο που κάποιος κάνει τη Φάση 10 (−1: παίζεται ακόμα). Γύροι μετά από αυτόν (ύστερα από διόρθωση) δεν μετρούν */
export function endAt(g) {
  const c = g.names.map(() => 0);
  return g.done.findIndex((x) => { x.f.forEach((f, i) => { if (f) c[i]++; }); return c.some((n) => n >= LAST); });
}
export const over = (g) => endAt(g) >= 0;
export const played = (g) => { const e = endAt(g); return e < 0 ? g.done : g.done.slice(0, e + 1); };
export const totals = (g) => g.names.map((_, i) => played(g).reduce((s, x) => s + x.p[i], 0));
export const phases = (g) => before(g, played(g).length);
/** κατάταξη: πρώτα οι περισσότερες φάσεις, μετά οι λιγότεροι πόντοι */
export function rank(g) {
  const t = totals(g), c = phases(g), w = winner(g);
  return g.names.map((_, i) => i).sort((a, b) => (b === w) - (a === w) || c[b] - c[a] || t[a] - t[b]);
}
export function leaders(g) { const t = totals(g), c = phases(g), m = Math.max(...c), l = g.names.map((_, i) => i).filter((i) => c[i] === m), p = Math.min(...l.map((i) => t[i])); return l.filter((i) => t[i] === p); }
/** νικητής, ή null όσο παίζεται ή όσο μένει ισοπαλία (τότε όσοι ισοβαθμούν ξαναπαίζουν τη Φάση 10) */
export function winner(g) { if (!over(g)) return null; const l = leaders(g); return l.length === 1 ? l[0] : l.includes(g.tb) ? g.tb : null; }
export const dealer = (g, r) => (g.dealer + r) % g.names.length;
/** σειρά παιχνιδιού: ξεκινά ο επόμενος από αυτόν που μοιράζει */
export const order = (g, r) => g.names.map((_, k) => (dealer(g, r) + 1 + k) % g.names.length);

export const empty = (g) => ({ o: null, f: g.names.map(() => false), p: g.names.map(() => 0) });
/** ένας βγήκε (έχει κάνει τη φάση, 0 πόντοι), σε όλους τους άλλους έμεινε τουλάχιστον ένα φύλλο */
export const okPts = (n) => Number.isInteger(n) && n > 0 && n % 5 === 0;
export const missing = (x) => (x.o === null ? 'Πάτα ποιος βγήκε' : x.p.some((n, i) => i !== x.o && !n) ? 'Λείπουν πόντοι' : x.p.some((n, i) => i !== x.o && !okPts(n)) ? 'Οι πόντοι είναι πάντα πολλαπλάσιο του 5' : '');
export const create = (f) => store.put(SP, null, { type: 'p10', d: today(), at: Date.now(), done: [], tb: null, ...f });

const KEY = 'p10Draft';
export function draft(g) {
  let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* */ }
  return x && x.id === g.id && x.r === g.done.length && x.p?.length === g.names.length ? x : { id: g.id, r: g.done.length, ...empty(g) };
}
export function setDraft(x) { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (_) { /* */ } }
