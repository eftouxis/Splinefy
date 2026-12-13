// 💶 Έξοδα από το ημερολόγιο: συμβάντα του Google ημερολογίου που μοιάζουν με έξοδο (π.χ. «Κούρεμα Φιλίππου»).
// Στην ώρα τους: ειδοποίηση στο κινητό + κάρτα στην αρχική «πόσο και ποιος πλήρωσε». Λίστα στο #/calexp για έλεγχο.
// Αναγνώριση: λέξεις-κλειδιά ή ίδιος τίτλος με παλιό έξοδο· «είναι / δεν είναι έξοδο» από τη λίστα, ανά τίτλο (μετράει και για τις επόμενες φορές).
// Μόνο συμβάντα από τη μέρα που μπήκε η λειτουργία και μετά (since).
import * as store from './store.js';
import * as X from './calendar.js';
import { memory } from './ledger.js';
import { norm, addDays, today } from './util.js';

const KW = /(κουρε|κομμωτ|κουρει|barber|γιατρ|παιδιατρ|οδοντ|ορθοδοντ|οφθαλμ|δερματολ|γυναικολ|καρδιολ|ορθοπαιδ|ωρλ|αλλεργιολ|ενδοκριν|μικροβιολ|αιματολ|φυσικοθερ|ψυχολογ|ψυχοθερ|λογοθερ|εργοθερ|διαιτολ|βετεριν|κτηνιατρ|κτεο|service|σερβις|συνεργει|λαστιχ|λαδια|πλυσιμο αυτοκ|μανικιουρ|πεντικιουρ|νυχια|μασαζ|αισθητικ|αποτριχ|φροντιστ|διδακτρ|συνδρομ|ενοικ|νοικι|ασφαλ|τελη κυκλ|εφορια|πληρωμ|πληρωσ|δοση )/;
const me = () => store.state.user;
const mine = () => store.state.spaces.find((s) => s.owner === me() && s.members.length === 1)?.id || null;
const P = () => (mine() ? store.records('pref', [mine()]).find((r) => r.id === 'calexp') : null) || {};
async function setP(f) { const sp = mine(); if (!sp) return; await store.put(sp, 'calexp', { type: 'pref', ...f }); }
const tk = (e) => norm(X.title(e)).replace(/[^a-z0-9α-ω ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const startMs = (e) => (e.ad ? new Date(`${e.a}T09:00`).getTime() : new Date(e.a).getTime());
export const dayOfE = (e) => X.dayOf(e.a, e.ad);
const skip = (e) => e.bt || X.isX(e) || /γενεθλ|birthday|contacts|holiday|αργι|εορτ/i.test(`${X.cal(e.cal)?.name || ''} ${e.cal}`);

/** από πότε μετράει (ορίζεται μία φορά, την πρώτη φορά που τρέχει) */
export function since() {
  const s = P().since; if (s) return s;
  const now = Date.now(); if (mine()) setP({ since: now }).catch(() => {}); return now;
}

let memo = null, memoAt = 0;
/** τα παλιά έξοδα ανά τίτλο (ξαναϋπολογίζεται το πολύ ανά 30″) */
function past() {
  if (memo && Date.now() - memoAt < 30000) return memo;
  const m = new Map();
  for (const [k, r] of memory()) if (r.kind === 'Έξοδο') { const t = k.replace(/[^a-z0-9α-ω ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (t.length >= 5) m.set(t, r); }
  memo = m; memoAt = Date.now(); return m;
}
/** είναι έξοδο; → {why: 'you'|'past'|'kw', last?, kw?} ή null */
export function judge(e) {
  if (skip(e)) return null;
  const t = tk(e); if (!t) return null;
  const p = P();
  if ((p.no || []).includes(t)) return null;
  const pm = past();
  const last = pm.get(t) || [...pm.entries()].find(([d]) => d.length >= 6 && (t.startsWith(d + ' ') || t.endsWith(' ' + d)))?.[1] || null;
  if ((p.yes || []).includes(t)) return { why: 'you', last };
  if (last) return { why: 'past', last };
  const m = t.match(KW); if (m) return { why: 'kw', kw: m[1].trim(), last: null };
  return null;
}
export const why = (j) => (j.why === 'you' ? 'το σημείωσες εσύ' : j.why === 'past' ? `όπως το έξοδο «${j.last.desc}»` : `λέξη «${j.kw}…»`);

/** καταχωρήθηκε ήδη; (από εδώ, ή υπάρχει έξοδο με ίδιο τίτλο τη μέρα του ή ως 3 μέρες μετά) */
function logged(e, k, txs) {
  if ((P().done || {})[k]) return true;
  const t = tk(e), d = dayOfE(e), d2 = addDays(d, 3);
  return txs.some((r) => r.d >= d && r.d <= d2 && r.desc && norm(r.desc).replace(/[^a-z0-9α-ω ]+/g, ' ').replace(/\s+/g, ' ').trim() === t);
}
const txsNear = (from) => store.records('tx').filter((r) => r.kind === 'Έξοδο' && r.d >= from);

/** επερχόμενα (days μέρες) που αναγνωρίστηκαν ως έξοδα, και τα υπόλοιπα */
export function upcoming(days = 60) {
  const t = today(), now = Date.now(); const yes = [], other = [];
  for (const e of X.inRange(t, addDays(t, days), true)) {
    if (startMs(e) < now - 60000) continue;
    const j = judge(e); if (j) yes.push({ e, j, k: X.keyOf(e) }); else if (!skip(e)) other.push({ e, k: X.keyOf(e) });
  }
  const by = (a, b) => startMs(a.e) - startMs(b.e);
  return { yes: yes.sort(by), other: other.sort(by) };
}
/** ήρθε η ώρα τους (τις τελευταίες 14 μέρες, μετά το since) και δεν έχουν καταχωρηθεί */
export function pending() {
  const now = Date.now(), t = today(), s = since(); const txs = txsNear(addDays(t, -16)); const out = [];
  for (const e of X.inRange(addDays(t, -14), t, true)) {
    const at = startMs(e); if (at > now || at < s || now - at > 14 * 864e5) continue;
    const j = judge(e); if (!j) continue; const k = X.keyOf(e);
    if (!logged(e, k, txs)) out.push({ e, j, k, at });
  }
  return out.sort((a, b) => b.at - a.at);
}
/** για τις ειδοποιήσεις: τα επόμενα 21 μέρες */
export function toNotify() {
  const s = since(); const txs = txsNear(addDays(today(), -3));
  return upcoming(21).yes.concat(pending()).filter((x) => startMs(x.e) >= s && !logged(x.e, x.k, txs));
}
/** η φόρμα εξόδου, έτοιμη: τίτλος, μέρα, ποιος πλήρωσε (το ποσό το γράφεις εσύ) */
export function formHash(x, payer) {
  const q = new URLSearchParams({ desc: X.title(x.e), d: dayOfE(x.e), ce: x.k }); if (payer) q.set('payer', payer);
  return `#/add/exp?${q}`;
}
export async function done(k) { const d = { ...(P().done || {}) }; const lo = addDays(today(), -60); for (const [kk, v] of Object.entries(d)) if (v < lo) delete d[kk]; d[k] = today(); await setP({ done: d }); }
/** «είναι έξοδο» / «δεν είναι» για όλα τα συμβάντα με αυτόν τον τίτλο· null = όπως το καταλαβαίνει μόνο του */
export async function mark(e, val) {
  const t = tk(e); const p = P(); const yes = (p.yes || []).filter((x) => x !== t), no = (p.no || []).filter((x) => x !== t);
  if (val === true) yes.push(t); if (val === false) no.push(t);
  await setP({ yes, no });
}
export const noList = () => P().no || [];
export async function unNo(t) { await setP({ no: (P().no || []).filter((x) => x !== t) }); }
export const findKey = (k) => X.inRange(addDays(today(), -20), addDays(today(), 60), true).find((e) => X.keyOf(e) === k) || null;
