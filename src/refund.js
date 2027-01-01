// ↩ Ακύρωση αγοράς και επιστροφή χρημάτων. Δύο βήματα: «Ακυρώθηκε» (τα χρήματα λείπουν ακόμα, μετράει κανονικά) → «Ήρθαν» (βγαίνει από τα έξοδα όσο επέστρεψε).
// Όταν έρθουν, γράφεται στην ίδια την κίνηση το ποσό που έμεινε: έτσι σύνολα, μερίδια, «ποιος χρωστάει» και οφειλές βγαίνουν σωστά παντού, στον μήνα της αγοράς.
// rf = { d: πότε ακυρώθηκε, w: πόσα περιμένω, by: ποιος το σημείωσε, g: πόσα ήρθαν, gd: πότε, o: τα ποσά πριν την επιστροφή }
import { PA, KID } from './who.js';
import * as store from './store.js';
import { today, addDays, round2 } from './util.js';
import { BOTH } from './ledger.js';

export const WARN = 14;      // τόσες μέρες χωρίς χρήματα: να το ψάξεις
export const waiting = (r) => !!r.rf && r.rf.g == null;
export const refunded = (r) => r.rf?.g != null;
/** επιστράφηκαν όλα: η κίνηση μένει μόνο για να φαίνεται */
export const gone = (r) => refunded(r) && !(r.a > 0.004);
/** ακυρώνονται τα έξοδα που έγιναν μία φορά (όχι τα επαναλαμβανόμενα, ούτε οι πληρωμές φύλαξης, που κλείνουν ώρες) */
export const can = (r) => r.kind === 'Έξοδο' && !r.rec && !r.occ && !r.sit && !r.sith;

const PARTS = ['share', 'both', 'credA', 'ivat'];
/** η κίνηση όπως ήταν πριν την επιστροφή */
export const orig = (r) => (refunded(r) ? { ...r, ...r.rf.o } : r);
/** αρχική κίνηση + επιστροφή g → όσα αλλάζουν πάνω της. Ό,τι μένει μοιράζεται με την ίδια αναλογία */
export function apply(r0, rf) {
  const g = round2(Math.min(rf.g, r0.a)), a = round2(r0.a - g), k = r0.a ? a / r0.a : 0, o = { a: r0.a }, set = { a };
  for (const f of PARTS) if (r0[f] != null) { o[f] = r0[f]; set[f] = round2(r0[f] * k); }
  if (r0.oth?.length) { o.oth = r0.oth; set.oth = r0.oth.map((x) => (x.a != null ? { ...x, a: round2(x.a * k) } : x)); }
  if (r0.fx) { o.fx = r0.fx; set.fx = Object.fromEntries(Object.entries(r0.fx).map(([f, v]) => [f, typeof v === 'number' ? v * k : v])); }      // παλιά κίνηση από τα Excel
  return { ...set, rf: { ...rf, g, o } };
}

/** οι κινήσεις της ίδιας αγοράς: όλες οι δόσεις μαζί, αλλιώς μόνο αυτή */
export function group(r) {
  const g = r.inst?.g; if (!g) return [r];
  return store.records('tx', [r._sp]).filter((x) => x.inst?.g === g).sort((a, b) => a.inst.i - b.inst.i);
}
const sum = (l, fn) => round2(l.reduce((s, x) => s + (fn(x) || 0), 0));
/** { total, wait, got } όλης της αγοράς */
export function sums(r) { const l = group(r); return { n: l.length, total: sum(l, (x) => orig(x).a), wait: sum(l, (x) => x.rf?.w), got: sum(l, (x) => x.rf?.g) }; }
/** v μοιρασμένο στις κινήσεις ανάλογα με το ποσό τους, με άθροισμα ακριβώς v */
function spread(l, v) {
  const C = l.map((x) => Math.round(orig(x).a * 100)), T = C.reduce((s, c) => s + c, 0), V = Math.round(v * 100); let run = 0, was = 0;
  return C.map((c) => { run += c; const at = T ? Math.round((V * run) / T) : 0, x = at - was; was = at; return x / 100; });
}
/** το ποσό της κίνησης φαίνεται και στο βιβλιάριο υγείας (σημειώσεις γιατρού): αλλάζει μαζί */
async function write(l, sets) {
  await store.putMany(l[0]._sp, l.map((x, i) => ({ id: x.id, set: sets[i] })));
  for (let i = 0; i < l.length; i++) if (l[i].hv && sets[i].a != null) { const h = store.records('hlog').find((x) => x.id === l[i].hv); if (h) await store.put(h._sp, h.id, { cost: sets[i].a }); }
}
/** «Ακυρώθηκε»: περιμένω w */
export function cancel(r, w, d = today()) {
  const l = group(r), ws = spread(l, w);
  return write(l, l.map((x, i) => ({ rf: { d, w: ws[i], by: store.state.user } })));
}
/** «Ήρθαν» g στις gd (και διόρθωση του ποσού αργότερα) */
export function arrived(r, g, gd = today()) {
  const l = group(r), gs = spread(l, g);
  return write(l, l.map((x, i) => apply(orig(x), { d: x.rf?.d || gd, w: x.rf?.w ?? gs[i], by: x.rf?.by || store.state.user, g: gs[i], gd })));
}
/** αποθήκευση από τη φόρμα (rec = τα αρχικά ποσά, was = ό,τι ήταν γραμμένο): η επιστροφή ξαναμπαίνει πάνω στα νέα ποσά */
export function keep(rec, rf, was) {
  if (rf.g != null) return apply(rec, rf);
  const all = Math.abs((was?.a || 0) - rf.w) < 0.005;      // περίμενα όλο το ποσό: ακολουθεί το νέο
  return { rf: { ...rf, w: all ? rec.a : Math.min(rf.w, rec.a) } };
}
/** ένα βήμα πίσω: ήρθαν → περιμένω → δεν ακυρώθηκε */
export function undo(r) {
  const l = group(r);
  return write(l, l.map((x) => (refunded(x) ? { ...x.rf.o, rf: { d: x.rf.d, w: x.rf.w, by: x.rf.by } } : { rf: null })));
}

/** όσες περιμένουν χρήματα και με αφορούν (πλήρωσα εγώ ή το σημείωσα εγώ), οι παλιότερες πρώτα· οι δόσεις μία φορά */
export function pending(t = today()) {
  const me = store.state.user, seen = new Set(), out = [];
  for (const r of store.records('tx')) {
    if (!waiting(r) || !(r.payer === me || r.payer === BOTH || r.both != null || r.rf.by === me || (r.payer === KID && me === PA))) continue;
    if (r.inst?.g) { if (seen.has(r.inst.g)) continue; seen.add(r.inst.g); }
    const days = Math.round((Date.parse(t) - Date.parse(r.rf.d)) / 864e5);
    out.push({ r, a: sums(r).wait, d: r.rf.d, days, late: days >= WARN, warn: addDays(r.rf.d, WARN) });
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
/** «Έλεγχος υπολοίπου»: τα χρήματα έφυγαν τη μέρα της αγοράς και γύρισαν τη μέρα της επιστροφής → [κίνηση, πρόσημο] */
export const steps = (r) => { if (!refunded(r)) return [[r, 1]]; const o = orig(r), gd = r.rf.gd > r.d ? r.rf.gd : r.d; return [[o, 1], [{ ...o, d: gd }, -1], [{ ...r, d: gd }, 1]]; };
