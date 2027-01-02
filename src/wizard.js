// 🧙 Wizard: σκορ για το παιχνίδι με τις προβλέψεις και τις μπάζες (3 ή 4 παίκτες). Κοινός χώρος: το ιστορικό φαίνεται και στους δύο.
// wiz = μία παρτίδα {d, at, names, rounds, dealer, rule, done: [{b: προβλέψεις, w: μπάζες, t: πότε γράφτηκε ο γύρος}]} · wizp = τα ονόματα των παικτών, τελευταίοι πρώτοι.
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
/** ο παίκτης της θέσης a πάει στη θέση b, οι ενδιάμεσοι κάνουν χώρο */
export const shift = (l, a, b) => { const o = [...l]; o.splice(b, 0, ...o.splice(a, 1)); return o; };
/** νέα σειρά στο τραπέζι, p[νέα θέση] = παλιά: μαζί με το όνομα πάνε προβλέψεις, μπάζες και όποιος μοιράζει τώρα */
export const reorder = (g, p) => { const at = (l) => p.map((i) => l[i]), r = g.done.length;
  return { names: at(g.names), done: g.done.map((d) => ({ ...d, b: at(d.b), w: at(d.w) })), dealer: dealFrom(g, r, p.indexOf(dealer(g, r))) }; };
/** γυναικείο όνομα; Από την κατάληξη: φωνήεν = γυναίκα (Μαρία, Ελένη, Φρόσω), αλλιώς άντρας (Νίκος, Μαξ, Μάριο) */
export const fem = (name) => { const w = name.trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^(αρτεμις|ιρις|θετις|αλκηστις)$/.test(w) || /[αηωιυεaeiy]$|ου$/.test(w); };
/** σειρά που λένε την πρόβλεψη: ξεκινά ο επόμενος από αυτόν που μοιράζει */
export const order = (g, r) => g.names.map((_, k) => (dealer(g, r) + 1 + k) % g.names.length);
/** κανόνας ±1: το σύνολο των προβλέψεων δεν γίνεται ίσο με τις μπάζες του γύρου */
export const clash = (g, b, n) => !!g.rule && sum(b) === n;

const hit = (d, i) => d.b[i] === d.w[i], top = (a) => { const m = Math.max(...a); return { n: m, who: a.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0) }; };
/** θέση του καθενός: 1 = πρώτος, ίδιοι πόντοι = ίδια θέση */
export const places = (g) => { const t = totals(g); return t.map((v) => 1 + t.filter((x) => x > v).length); };
/** 1 = προηγείται, -1 = τελευταίος, 0 = ενδιάμεσα ή όλοι ίσοι */
export const marks = (g) => { const t = totals(g), a = Math.max(...t), z = Math.min(...t); return t.map((v) => (!g.done.length || a === z ? 0 : v === a ? 1 : v === z ? -1 : 0)); };
/** σωστές προβλέψεις στη σειρά μέχρι και τον τελευταίο γύρο */
export const streak = (g, i) => { let n = 0; for (let r = g.done.length - 1; r >= 0 && hit(g.done[r], i); r--) n++; return n; };
/** το πιο ενδιαφέρον του τελευταίου γύρου: {k: all | none | lead | run | miss | last, i, n} ή null */
export function news(g) {
  const r = g.done.length, d = g.done[r - 1], ix = g.names.map((_, i) => i); if (!d) return null;
  if (ix.every((i) => hit(d, i))) return { k: 'all' }; if (!ix.some((i) => hit(d, i))) return { k: 'none' };
  const was = marks({ ...g, done: g.done.slice(0, -1) }), now = marks(g), only = (m, v) => (m.filter((x) => x === v).length === 1 ? m.indexOf(v) : -1);
  const a = only(now, 1); if (r > 1 && a >= 0 && was[a] !== 1) return { k: 'lead', i: a };
  const s = top(ix.map((i) => streak(g, i))); if (s.n >= 3 && s.who.length === 1) return { k: 'run', i: s.who[0], n: s.n };
  const o = top(ix.map((i) => Math.abs(d.b[i] - d.w[i]))); if (o.n >= 3 && o.who.length === 1) return { k: 'miss', i: o.who[0], n: o.n };
  const z = only(now, -1); return r > 1 && z >= 0 && was[z] !== -1 ? { k: 'last', i: z } : null;
}
/** για το τέλος: οι περισσότερες σωστές προβλέψεις, το μεγαλύτερο σερί, ο χειρότερος γύρος */
export function facts(g) {
  const ix = g.names.map((_, i) => i), cut = (r) => ({ ...g, done: g.done.slice(0, r + 1) }); let worst = { p: 0 };
  g.done.forEach((d, r) => ix.forEach((i) => { const p = pts(d.b[i], d.w[i]); if (p < worst.p) worst = { p, i, r }; }));
  return { hits: top(ix.map((i) => g.done.filter((d) => hit(d, i)).length)), run: top(ix.map((i) => Math.max(0, ...g.done.map((_, r) => streak(cut(r), i))))), worst };
}
const H = 3600000;
/** πότε τελείωσε και πόσα λεπτά κράτησε μια παρτίδα · null = δεν είναι γνωστό. Διάλειμμα πάνω από μία ώρα ανάμεσα σε δύο γύρους δεν μετράει.
 *  Παρτίδες πριν από την 3.157 δεν έχουν ώρα σε κάθε γύρο: μετράει η τελευταία φορά που γράφτηκαν οι γύροι τους. */
export function played(g) {
  if (!over(g) || !g.done.length || !g.at) return null;
  const t = g.done.map((d) => d.t || 0), end = t[t.length - 1] || parseInt(String(g._t?.done || '').split('.')[0], 36) || 0;
  if (!(end > g.at)) return null;
  const all = t.every(Boolean), ms = all ? sum(t.map((x, i) => x - (i ? t[i - 1] : g.at)).filter((x) => x > 0 && x <= H)) : end - g.at;
  return ms > 0 && (all || ms <= 12 * H) ? { end, min: Math.max(1, Math.round(ms / 60000)) } : null;
}
export const players = () => store.records('wizp', [SP])[0]?.list || [];
export const setPlayers = (list) => store.put(SP, 'wizp', { type: 'wizp', list });
export const create = (f) => store.put(SP, null, { type: 'wiz', d: today(), at: Date.now(), done: [], ...f });

const KEY = 'wizDraft', PREV = 'wizPrev', zeros = (g) => g.names.map(() => 0);
/** ο τρέχων γύρος: ph b = προβλέψεις, w = μπάζες · k: ποιων οι μπάζες μπήκαν (των άλλων το w είναι η προεπιλογή, δηλαδή η πρόβλεψη)
 * s: ποιοι είπαν πρόβλεψη (το 0 είναι κι αυτό πρόβλεψη) · e: ποιου ο αριθμός διορθώνεται
 * u: τα προηγούμενα βήματα για την αναίρεση · re: ο γύρος είχε γραφτεί και ξανάνοιξε */
export function draft(g) {
  let x = null; try { x = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* */ }
  return x && x.id === g.id && x.r === g.done.length && x.b?.length === g.names.length ? { ...x, s: x.s || x.b.map((v) => x.ph === 'w' || v > 0), k: x.k || x.b.map(() => false), ...(x.k ? {} : { u: [], w: [...x.b] }) } : { id: g.id, r: g.done.length, ph: 'b', b: zeros(g), w: zeros(g), s: g.names.map(() => false), k: g.names.map(() => false) };
}
const snap = ({ ph, b, w, s, k, e }) => ({ ph, b: [...b], w: [...w], s: [...s], k: [...k], e: e ?? null });
/** το πρόχειρο μετά την αλλαγή fn, με το προηγούμενο βήμα φυλαγμένο */
export function stepTo(x, fn) { const y = { ...x, ...snap(x), u: [...(x.u || []), snap(x)].slice(-40) }; fn(y); return y; }
/** ένα βήμα πίσω μέσα στον γύρο · null = δεν έχει άλλο */
export function back(g, x) {
  const u = x.u || []; if (u.length) return { ...x, ...u[u.length - 1], u: u.slice(0, -1) };
  if (x.ph === 'w') { const j = order(g, x.r).filter((i) => x.k[i]).pop(); return j === undefined ? { ...x, ph: 'b', e: null } : { ...x, e: null, k: x.k.map((v, i) => v && i !== j) }; }
  const i = order(g, x.r).filter((k) => x.s[k]).pop(); if (i === undefined) return null;
  return { ...x, e: null, s: x.s.map((v, k) => v && k !== i), b: x.b.map((v, k) => (k === i ? 0 : v)) };
}
/** τι κάνει η «Αναίρεση»: 'step' μέσα στον γύρο, 'round' ανοίγει ξανά τον τελευταίο γραμμένο (μία φορά, για να μη σβήνονται γύροι στη σειρά).
 *  Παρτίδα που τελείωσε δεν έχει αναίρεση: ό,τι είναι λάθος διορθώνεται από τον Πίνακα */
export const canUndo = (g, x) => (over(g) ? '' : back(g, x) ? 'step' : g.done.length && !x.re ? 'round' : '');
export async function undo(g) {
  const x = draft(g), k = canUndo(g, x); if (k === 'step') { setDraft(back(g, x)); return; }
  if (k !== 'round') return;
  const d = g.done[g.done.length - 1];
  let p = null; try { p = JSON.parse(localStorage.getItem(PREV)); } catch (_) { /* */ }
  const r = g.done.length - 1, same = p?.x?.id === g.id && p.x.r === r && p.t === d.t && `${p.b}|${p.w}` === `${d.b}|${d.w}`;      // ο γύρος δεν διορθώθηκε στο μεταξύ
  const o = order(g, r), yes = d.b.map(() => true);
  setDraft({ ...(same ? p.x : { id: g.id, r, ph: 'w', b: [...d.b], w: [...d.w], s: yes, k: yes.map((_, i) => o.indexOf(i) < o.length - 2), e: null, u: [] }), re: true });
  await store.put(SP, g.id, { done: g.done.slice(0, -1) });
}
/** ποιος λέει τώρα πρόβλεψη · null = είπαν όλοι */
export const turn = (g, x) => x.e ?? order(g, x.r).find((i) => !x.s[i]) ?? null;
/** από τις προβλέψεις στις μπάζες: προεπιλογή του καθενός η πρόβλεψή του */
export const toTricks = (x) => { x.w = x.w.map((v, i) => (x.k[i] ? v : x.b[i])); x.ph = 'w'; x.e = null; };
/** όσες μπάζες μένουν για τον i, αφού βγουν όσες μπήκαν στους άλλους */
export const most = (x, i) => x.r + 1 - sum(x.w.filter((_, j) => x.k[j] && j !== i));
/** ο i έκανε v μπάζες. Ό,τι βγαίνει μόνο του συμπληρώνεται: του τελευταίου είναι όσες μένουν, και αν δεν μένει καμία οι υπόλοιποι έχουν 0. true = μπήκαν όλες */
export function take(x, i, v) {
  x.w[i] = v; x.k[i] = true; x.e = null;
  const rest = x.k.map((y, j) => (y ? -1 : j)).filter((j) => j >= 0), left = most(x, -1);
  if (rest.length === 1 || left === 0) for (const j of rest) { x.w[j] = left; x.k[j] = true; }
  return x.k.every(Boolean);
}
/** ο γύρος τελείωσε: γράφεται στην παρτίδα · was: το πρόχειρο πριν από το τελευταίο πάτημα, για την αναίρεση */
export async function close(g, x, was) {
  const d = { b: x.b, w: x.w, t: Date.now() };
  try { localStorage.setItem(PREV, JSON.stringify({ t: d.t, b: d.b, w: d.w, x: was })); } catch (_) { /* */ }
  await store.put(SP, g.id, { done: [...g.done, d] });
}
/** κανόνας ±1: τι δεν επιτρέπεται να πει ο i, που προβλέπει τελευταίος · null = ό,τι θέλει */
export function banned(g, x, i) {
  const n = x.r + 1, left = n - sum(x.b.filter((_, k) => k !== i));
  return g.rule && i === dealer(g, x.r) && x.s.every((v, k) => v || k === i) && left >= 0 ? left : null;
}
/** νέα σειρά σε παρτίδα που παίζεται, μαζί με τον γύρο που γράφεται τώρα · v: άλλα πεδία που αλλάζουν μαζί */
export function reseat(g, p, v = {}) {
  const x = draft(g); setDraft({ ...x, b: p.map((i) => x.b[i]), w: p.map((i) => x.w[i]), s: p.map((i) => x.s[i]), k: p.map((i) => x.k[i]), e: x.e == null ? null : p.indexOf(x.e), u: [] });
  return store.put(SP, g.id, { ...reorder(g, p), ...v });
}
export function setDraft(x) { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (_) { /* */ } }
