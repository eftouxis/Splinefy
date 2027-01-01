// 🧙 Wizard: σκορ για το παιχνίδι με τις προβλέψεις και τις μπάζες (3 ή 4 παίκτες). Κοινός χώρος: το ιστορικό φαίνεται και στους δύο.
// wiz = μία παρτίδα {d, at, names, rounds, dealer, rule, done: [{b: προβλέψεις, w: μπάζες}]} · wizp = τα ονόματα των παικτών, τελευταίοι πρώτοι.
// Οι πόντοι δεν γράφονται πουθενά: βγαίνουν πάντα από τα done, άρα κάθε διόρθωση τους ξαναϋπολογίζει όλους.
// Ο γύρος που παίζεται τώρα μένει στη συσκευή (localStorage) και γράφεται στην παρτίδα μόλις κλείσει.
import * as store from './store.js';
import { today, nums } from './util.js';

export const SP = 'shared', NUM = [3, 4];
export const sum = (a) => a.reduce((x, y) => x + y, 0);
/** σωστή πρόβλεψη: 20 + 10 ανά μπάζα · λάθος: −10 για κάθε μπάζα διαφορά */
export const pts = (b, w) => (b === w ? 20 + 10 * w : -10 * Math.abs(b - w));
/** 60 φύλλα: 20 γύροι για 3, 15 για 4 */
export const maxRounds = (n) => Math.floor(60 / n);
const clean = (g) => ({ ...g, rounds: Number(g.rounds) || 0, dealer: Number(g.dealer) || 0, done: (g.done || []).map((r) => ({ ...r, b: nums(r.b), w: nums(r.w) })) });
export const games = () => store.records('wiz', [SP]).map(clean).sort((a, b) => b.at - a.at);
export const game = (id) => games().find((g) => g.id === id) || null;
export const over = (g) => g.done.length >= g.rounds;
export const totals = (g) => g.names.map((_, i) => sum(g.done.map((r) => pts(r.b[i], r.w[i]))));
export const winners = (g) => { const t = totals(g), m = Math.max(...t); return g.names.filter((_, i) => t[i] === m); };
export const dealer = (g, r) => (g.dealer + r) % g.names.length;
/** ποιος μοιράζει στον 1ο γύρο, ώστε στον γύρο r να μοιράζει ο i: από εκεί και πέρα συνεχίζει κανονικά με τη σειρά */
export const dealFrom = (g, r, i) => { const n = g.names.length; return (((i - r) % n) + n) % n; };
/** σειρά που λένε την πρόβλεψη: ξεκινά ο επόμενος από αυτόν που μοιράζει */
export const order = (g, r) => g.names.map((_, k) => (dealer(g, r) + 1 + k) % g.names.length);
/** κανόνας ±1: το σύνολο των προβλέψεων δεν γίνεται ίσο με τις μπάζες του γύρου */
export const clash = (g, b, n) => !!g.rule && sum(b) === n;

export const players = () => store.records('wizp', [SP])[0]?.list || [];
export const setPlayers = (list) => store.put(SP, 'wizp', { type: 'wizp', list });
export const create = (f) => store.put(SP, null, { type: 'wiz', d: today(), at: Date.now(), done: [], ...f });

const KEY = 'wizDraft', zeros = (g) => g.names.map(() => 0);
/** ο τρέχων γύρος: ph b = προβλέψεις, w = μπάζες · wt: οι μπάζες πειράχτηκαν (αλλιώς ξεκινούν από την πρόβλεψη) */
export function draft(g) {
  let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* */ }
  return x && x.id === g.id && x.r === g.done.length && x.b?.length === g.names.length ? x : { id: g.id, r: g.done.length, ph: 'b', b: zeros(g), w: zeros(g), wt: false };
}
export function setDraft(x) { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (_) { /* */ } }
