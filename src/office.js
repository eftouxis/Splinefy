// Γραφείο (Β's business): client payments, office expenses, partners with a fee %,
// the salary she pays herself (an office expense that is her personal income), fixed-cost budget, office cushion.
// Everything lives in Β's personal space, so only she sees it.
import { PB, genN, spaceId } from './who.js';
import { records, state, putMany } from './store.js';
import { recurringMovements, dueList, REC_OK_FROM } from './ledger.js';
import { today, norm, dayOf } from './util.js';
import { tsOf } from './hlc.js';

export const OSP = spaceId(PB);
/** επαναλαμβανόμενα έξοδα γραφείου από αυτή την ημέρα και μετά μετράνε μόνο όταν Β πατήσει ✓ (τα παλιότερα μετρούσαν ήδη μόνα τους) */
export { REC_OK_FROM };
/** πάγια γραφείου «Πληρώνω εγώ» που ήρθε η ημέρα τους και περιμένουν ✓ (πληρώθηκε) */
export const recDue = () => dueList(true);
export const hasOffice = () => state.user === PB && !!state.data[OSP];
export const PAYS = ['Μετρητά', 'POS', 'IRIS', 'Εθνική', 'Revolut', 'IBAN'];
export const ECATS = ['Πάγια έξοδα', 'Marketing', 'Αμοιβή συνεργασίας', 'Πληρωμή Συνεργάτη', 'Εξοπλισμός γραφείου', 'ΕΦΚΑ / Φόροι', 'Λογιστής', 'Αγορές', 'Άλλο'];
/** expense categories (can be changed in the expense form → «✎ Κατηγορίες») */
/** κατηγορίες πληρωμής συνεργάτη: η φόρμα ρωτάει ποιον (αλλιώς η οφειλή δεν σβήνει) */
export const isPartCat = (c) => /συνεργ/.test(norm(c || ''));
export const ecats = () => (Array.isArray(pref().ecats) && pref().ecats.length ? pref().ecats : ECATS);
/** where a client heard about the office */
export const SRCS = ['Συνεργαζόμενος χώρος', 'Instagram', 'Facebook', 'TikTok', 'Google / αναζήτηση', 'Ιστοσελίδα', 'Σύσταση από πελάτη', 'Φίλοι / γνωστοί', 'Γιατρός / φαρμακείο', 'Ομιλία / εκδήλωση', 'Άλλο'];
/** «ποιος / ποιο;» under each source (free text, e.g. which client recommended, which doctor, which campaign) */
export const SRC_WHO = { Instagram: 'ποια ανάρτηση / διαφήμιση', Facebook: 'ποια ανάρτηση / διαφήμιση', TikTok: 'ποιο βίντεο / διαφήμιση', 'Google / αναζήτηση': 'τι έψαξε / ποια διαφήμιση', 'Ιστοσελίδα': 'ποια σελίδα / άρθρο', 'Σύσταση από πελάτη': 'ποιος πελάτης', 'Φίλοι / γνωστοί': 'ποιος', 'Γιατρός / φαρμακείο': 'ποιος γιατρός / ποιο φαρμακείο', 'Ομιλία / εκδήλωση': 'ποια ομιλία / εκδήλωση', 'Άλλο': 'από πού' };
/** what has been written before for a source (most used first), for suggestions */
export function srcWhos(src) {
  const m = new Map();
  for (const c of records('ocl', [OSP])) { if (c.src !== src || !c.srcWho) continue; const k = norm(c.srcWho).trim(); const x = m.get(k) || { v: c.srcWho.trim(), n: 0 }; x.n++; m.set(k, x); }
  if (src === 'Σύσταση από πελάτη') for (const c of clients()) { const k = norm(c.name).trim(); if (!m.has(k)) m.set(k, { v: c.name, n: 0 }); }
  return [...m.values()].sort((a, b) => b.n - a.n).map((x) => x.v);
}
/** a client's source: what the card says, otherwise the partner of their payments */
export function clientSource(name) {
  const c = clientCard(name); if (c?.src) return { src: c.src, part: c.srcPart || null, who: c.srcWho || null, set: true };
  const p = clientPays(name).find((r) => r.part); return p ? { src: 'Συνεργαζόμενος χώρος', part: p.part, set: false } : null;
}
/** how well each source brought clients in a period: new clients (first payment in the period), what they paid, who came back, what the advertising cost */
export const NO_SRC = 'Δεν έχει συμπληρωθεί';
export function sourceStats(from, to) {
  const t = today(); const G = new Map();
  const g = (k) => { if (!G.has(k)) G.set(k, { src: k, n: 0, sum: 0, inR: 0, pays: 0, back: 0, cost: 0, costs: [], subs: new Map(), list: [] }); return G.get(k); };
  const sub = (x, k) => { k = k || '—'; if (!x.subs.has(k)) x.subs.set(k, { k, n: 0, sum: 0, cost: 0 }); return x.subs.get(k); };
  for (const c of clients()) {
    if (!c.n || !c.first || c.first < from || c.first > to) continue;
    const s = clientSource(c.name); const pays = clientPays(c.name).filter((r) => r.d <= t);
    const sum = pays.reduce((a, r) => a + (r.a || 0), 0), inR = pays.filter((r) => r.d <= to).reduce((a, r) => a + (r.a || 0), 0);
    const x = g(s ? s.src : NO_SRC); const w = s ? (s.src === 'Συνεργαζόμενος χώρος' ? partner(s.part)?.name : s.who) : '';
    x.n++; x.sum += sum; x.inR += inR; x.pays += pays.length; if (pays.length > 1) x.back++;
    const y = sub(x, w && w.trim()); y.n++; y.sum += sum;
    x.list.push({ name: c.name, first: c.first, sum, n: pays.length, who: w || '' });
  }
  // the cost of each source in the period: expenses marked «Διαφήμιση για», and for partners their fees + the discounts their clients got
  for (const r of expenses()) { if (!r.asrc || r.sal || r.d < from || r.d > to) continue; const x = g(r.asrc); x.cost += r.a || 0; x.costs.push(r); }
  for (const r of incomes()) {
    if (!r.part || r.d < from || r.d > to) continue; const c = (r.fee || 0) + (r.disc || 0); if (!c) continue;
    const x = g('Συνεργαζόμενος χώρος'); x.cost += c; sub(x, partner(r.part)?.name).cost += c;
  }
  const list = [...G.values()].map((x) => ({ ...x, subs: [...x.subs.values()].sort((a, b) => b.n - a.n || b.sum - a.sum), list: x.list.sort((a, b) => (a.first < b.first ? 1 : -1)) }))
    .sort((a, b) => (a.src === NO_SRC) - (b.src === NO_SRC) || b.n - a.n || b.cost - a.cost);
  return { list, n: list.reduce((s, x) => s + x.n, 0), sum: list.reduce((s, x) => s + x.sum, 0), cost: list.reduce((s, x) => s + x.cost, 0) };
}
export const srcLabel = (s) => (!s ? '' : s.src === 'Συνεργαζόμενος χώρος' && s.part ? `🤝 ${partner(s.part)?.name || 'συνεργάτης'}` : s.src);
export const SALARY_CAT = `Μισθός ${genN(PB)}`;
const SAL_NAME = 'Μισθός από γραφείο';
export const COMM_CAT = 'Προμήθειες πληρωμών';
/** methods that may carry a commission */
export const FEE_PAYS = ['POS', 'IRIS', 'Revolut', 'Εθνική', 'IBAN'];
/** commission rates change only from a date on: [{from, rates:{POS:{p,f}}}] oldest first; earlier payments keep the older rates */
const feeHistory = (p) => (p?.pfh ? [...p.pfh] : p?.pfee ? [{ from: '2000-01-01', rates: p.pfee }] : []).sort((a, b) => (a.from < b.from ? -1 : 1));
const ratesAt = (h, d) => { let r = {}; for (const x of h) if (x.from <= d) r = x.rates; return r; };
export const payFeeHistory = () => feeHistory(pref());
export const payFees = (d = today()) => ratesAt(feeHistory(pref()), d);

/** «μεμονωμένη πληρωμη», «πακέτο για 4 φορές» … → a few groups for the statistics */
export function svcGroup(s) {
  const t = norm(s || '').trim();
  if (!t) return 'Χωρίς υπηρεσία';
  if (/πρωτη/.test(t)) return 'Πρώτη συνεδρία';
  if (/προκαταβολ|προπληρωμ|εξοφλησ|υπολοιπ|αποπληρωμ/.test(t)) return 'Πακέτο (προκαταβολή / εξόφληση)';
  const m = t.match(/(\d+)\s*(φορ|φ\b|συνεδρ)/); if (/πακετο|συνεδριες|φορες/.test(t) && m) return `Πακέτο ${m[1]} φορές`;
  if (/πακετο/.test(t)) return 'Πακέτο';
  if (/μεμον|μεμων|μεμονομ/.test(t)) return 'Μεμονωμένη συνεδρία';
  return s.trim();
}
const ym = (d) => d.slice(0, 7);
/** expenses marked «🏢 για το γραφείο» in the household money (tx + recurring), as office expenses */
function viaSharedList() {
  const m = (r, rec) => ({ id: r.id, type: 'oex', d: r.d, desc: r.desc, cat: r.cat, a: r.a, pay: r.payer !== PB ? `πλήρωσε ${r.payer}` : null, payer: r.payer, ooff: r.ooff && r.payer !== PB ? 1 : null, inv: r.inv || null, ivat: r.ivat ?? null, rec, pm: r.pm || null, _sp: r._sp, _t: r._t, ext: true });
  return records('tx').filter((r) => r.ofc && r.kind === 'Έξοδο').map((r) => m(r, undefined))
    .concat(recurringMovements('2100-01-01', false).filter((r) => r.ofc && !r.skipped && !r.pend && r.kind === 'Έξοδο').map((r) => m(r, r.rec)));
}
/** VAT inside an invoice: what was written, else computed from the total */
export const invVat = (r) => (r.ivat != null ? r.ivat : (r.a || 0) - (r.a || 0) / (1 + vatRate()));
/** what the office owes to people who paid office expenses for it («το χρωστάει το γραφείο») minus repayments — visible to both */
export function officeDebts(t = today()) {
  const m = new Map(); const add = (p, k, v) => { const x = m.get(p) || { who: p, spent: 0, paid: 0, items: [], reps: [] }; x[k] += v; m.set(p, x); return x; };
  for (const r of viaSharedList()) if (r.ooff && r.d <= t) add(r.payer, 'spent', r.a || 0).items.push(r);
  for (const r of records('orep')) if (r.d <= t) add(r.to, 'paid', r.a || 0).reps.push(r);
  return [...m.values()].map((x) => ({ ...x, owed: Math.round((x.spent - x.paid) * 100) / 100 }));
}
/** card / IRIS commissions of some payments, per month and method */
function commissions(inc) {
  const hist = feeHistory(pref()), comm = new Map();
  for (const r of inc) {
    const f = ratesAt(hist, r.d)[r.pay]; if (!f || (!f.p && !f.f) || !r.a) continue; const k = `${ym(r.d)}|${r.pay}`;
    const x = comm.get(k) || { m: ym(r.d), pay: r.pay, a: 0, base: 0, n: 0 }; x.a += r.a * (f.p || 0) + (f.f || 0); x.base += r.a; x.n++; comm.set(k, x);
  }
  return [...comm.values()];
}
let C = { v: -1 };
function build() {
  const v0 = `${state.version}|${today()}`; if (C.v === v0) return C;
  const sp = [OSP];
  const parts = records('opart', sp).sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const pById = new Map(parts.map((p) => [p.id, p]));
  const inc = records('oin', sp).map((r) => ({ ...r, fee: r.fee != null ? r.fee : (r.part && pById.get(r.part) ? (r.a || 0) * (pById.get(r.part).pct || 0) : 0) }));
  const t = today();
  // what the form wrote on the recurring item itself (invoice, VAT, partner, payment method, note) goes to each of its times
  const defs = new Map(records('rec', sp).map((r) => [r.id, r]));
  const recEx = recurringMovements('2100-01-01', true).filter((r) => !r.skipped && !r.pend).map((r) => { const f = defs.get(r.rec) || {};
    return { id: r.id, type: 'oex', d: r.d, desc: r.desc, cat: r.cat, a: r.a, rec: r.rec, pm: r.pm || null, _sp: r._sp, _t: r._t, part: f.part || null, asrc: r.asrc || null, pay: f.how || null, note: r.note || f.note || null,
      inv: f.inv || null, ivat: f.inv && f.ivat != null ? (f.a && r.a !== f.a ? Math.round((f.ivat * r.a * 100) / f.a) / 100 : f.ivat) : null }; });
  const salary = recurringMovements('2100-01-01', false).filter((r) => r.salary && !r.skipped && r._sp === OSP).map((r) => ({ id: r.id, type: 'oex', d: r.d, desc: `Μισθός ${genN(PB)}`, cat: SALARY_CAT, a: r.a, rec: r.rec, _sp: r._sp, sal: true }));
  // expenses marked «🏢 για το γραφείο» in the shared/personal money (e.g. a phone bill paid by Α for Β)
  const viaShared = viaSharedList();
  // card / IRIS commissions: one computed expense per month and method, from the rates in the office settings
  const commEx = commissions(inc).map((x) => { const end = `${x.m}-${String(new Date(Number(x.m.slice(0, 4)), Number(x.m.slice(5)), 0).getDate()).padStart(2, '0')}`;
    return { id: `comm-${x.m}-${x.pay}`, type: 'oex', d: end < t ? end : t, desc: `Προμήθεια ${x.pay} (${x.n} πληρωμές, ${Math.round(x.base)} €)`, cat: COMM_CAT, a: Math.round(x.a * 100) / 100, pay: x.pay, comm: true, _sp: OSP }; });
  const exp = records('oex', sp).concat(recEx, salary, viaShared, commEx);
  inc.sort((a, b) => (a.d < b.d ? 1 : -1)); exp.sort((a, b) => (a.d < b.d ? 1 : -1));
  // έτοιμα μία φορά ανά αλλαγή: ως σήμερα, και πληρωμές / καρτέλα ανά πελάτη (αλλιώς κάθε πελάτης ξαναδιάβαζε όλες τις πληρωμές)
  const byCl = new Map(), cards = new Map();
  for (const r of inc) { const k = clKey(r.cl || ''); (byCl.get(k) || byCl.set(k, []).get(k)).push(r); }
  for (const c of records('ocl', sp)) { const k = clKey(c.name); if (!cards.has(k)) cards.set(k, c); }
  C = { v: v0, parts, pById, inc, exp, incT: inc.filter((r) => r.d <= t), expT: exp.filter((r) => r.d <= t), byCl, cards, t };
  return C;
}
export const partners = () => build().parts;
export const partner = (id) => build().pById.get(id);
/** payments up to today (future recurring items are only «coming») */
export const incomes = (all = false) => (all ? build().inc : build().incT).slice();
export const expenses = (all = false) => (all ? build().exp : build().expT).slice();
export const salaryDef = () => records('rec', [OSP]).find((r) => r.salary && !(r.end && r.end < today())) || records('rec', [OSP]).find((r) => r.salary) || null;
export const pref = () => records('opref', [OSP]).find((r) => r.id === 'office') || { goal: 0, open: 0 };
/** VAT rate for receipts (setting, default 24%) */
export const vatRate = () => { const v = pref().vat; return v != null ? v : 0.24; };
/** a payment split: with a receipt the amount includes VAT; without one it is all net */
export function split(a, rcpt, rate = vatRate()) { const net = rcpt ? a / (1 + rate) : a; return { net, vat: a - net }; }
export { SAL_NAME };

/** totals for a date range */
export function totals(from, to) {
  let inc = 0, rcpt = 0, exp = 0, sal = 0, fee = 0, n = 0, net = 0, vat = 0, disc = 0, inv = 0, ivat = 0, ninv = 0; const rate = vatRate(); const bySvc = new Map(), byCat = new Map(), byPay = new Map();
  for (const r of incomes()) {
    const d = r.md || r.d; if (d < from || d > to) continue;
    inc += r.a || 0; n++; if (r.rcpt) rcpt += r.a || 0; fee += r.fee || 0; disc += r.disc || 0;
    const sp = split(r.a || 0, r.rcpt, r.vr != null ? r.vr : rate); net += sp.net; vat += sp.vat;
    const g = svcGroup(r.svc); bySvc.set(g, (bySvc.get(g) || 0) + (r.a || 0));
    byPay.set(r.pay || '—', (byPay.get(r.pay || '—') || 0) + (r.a || 0));
  }
  for (const r of expenses()) {
    if (r.d < from || r.d > to) continue;
    if (r.sal) { sal += r.a || 0; continue; }
    if (r.inv) { inv += r.a || 0; ivat += invVat(r); ninv++; }
    exp += r.a || 0; byCat.set(r.cat || 'Άλλο', (byCat.get(r.cat || 'Άλλο') || 0) + (r.a || 0));
  }
  return { inc, rcpt, exp, sal, fee, n, net, vat, disc, inv, ivat, ninv, res: inc - exp - sal, bySvc, byCat, byPay };
}
/** money of the office now: what it had on a day + what came in − what went out since then.
 *  On that same day, only what was written after the amount was counted (asAt). Office expenses paid with someone's personal money
 *  never left the office account: they leave it when the office pays them back (orep). */
export function balance() {
  const p = pref(), t = today(), st = (k) => p._t?.[k] || '';
  // compared by the change stamps, which stay in order also between devices with different clocks
  let at = p.asAt ? st('asAt') : st('open') > st('asOf') ? st('open') : st('asOf');
  if (!p.asOf || !at || dayOf(p.asAt || tsOf(at)) !== p.asOf) at = '~';
  const on = (r) => r.d <= t && (!p.asOf || r.d > p.asOf || (r.d === p.asOf && (r._t?.type || '') > at));
  const sum = (l) => l.reduce((s, r) => s + (r.a || 0), 0);
  const inc = incomes().filter(on);
  return (p.open || 0) + sum(inc) - sum(commissions(inc).map((x) => ({ a: Math.round(x.a * 100) / 100 })))
    - sum(expenses().filter((r) => !r.ext && !r.comm && on(r))) - sum(records('orep').filter(on));
}
/** before a partner's fee changes: old payments without a written fee keep the fee they had until now */
export async function freezeFees(id) {
  const pct = partner(id)?.pct || 0;
  const l = records('oin', [OSP]).filter((r) => r.part === id && r.fee == null);
  if (l.length) await putMany(OSP, l.map((r) => ({ id: r.id, set: { fee: Math.round((r.a || 0) * pct * 100) / 100 } })));
}
/** the money of a payment (typed = the price before the discount). An old payment keeps its amount, fee and VAT rate unless the amount, the partner or the discount changed */
export function payCalc({ typed, part, dsc, svc, rcpt, was }) {
  const pp = partner(part), old = was && (was.part || '') === (part || '') ? was : null, r2 = (x) => Math.round(x * 100) / 100;
  const vr = rcpt ? (was?.rcpt ? was.vr ?? null : vatRate()) : null, oDsc = !!(old?.list && old.disc);
  if (old && typed === (oDsc ? old.list : old.a) && (dsc ?? oDsc) === oDsc) return { a: old.a, list: old.list ?? null, disc: old.disc ?? null, fee: old.fee ?? null, vr };
  const a = dsc && pp?.disc ? discPrice(typed, pp.disc, svc) : typed;
  const pct = old && old.fee != null && old.a ? (Math.abs(old.fee / old.a - (pp?.pct || 0)) < 0.001 ? pp?.pct || 0 : old.fee / old.a) : pp?.pct || 0;
  return { a, list: a < typed ? typed : null, disc: a < typed ? r2(typed - a) : null, fee: pp ? r2(a * pct) : null, vr };
}
/** what is owed to each partner: fees from their clients − what was paid to them */
export function partnerStatus(id) {
  const fees = incomes().filter((r) => r.part === id).reduce((s, r) => s + (r.fee || 0), 0);
  const paid = expenses().filter((r) => r.part === id).reduce((s, r) => s + (r.a || 0), 0);
  const n = incomes().filter((r) => r.part === id).length;
  return { fees, paid, owed: fees - paid, n };
}
/** a partner's clients (their source is this place, from the card or from payments through it) and what came through it */
export function partnerClients(id) {
  const t = today(), y = t.slice(0, 4); const list = [];
  for (const c of clients()) { if (!c.n) continue; const s = clientSource(c.name); if (s?.src !== 'Συνεργαζόμενος χώρος' || s.part !== id) continue;
    const ps = clientPays(c.name).filter((r) => r.d <= t); list.push({ name: c.name, first: c.first, n: ps.length, sum: ps.reduce((a, r) => a + (r.a || 0), 0) }); }
  const via = incomes().filter((r) => r.part === id);
  return { list: list.sort((a, b) => (a.first < b.first ? 1 : -1)), n: list.length, ny: list.filter((c) => c.first.startsWith(y)).length, sum: list.reduce((a, c) => a + c.sum, 0),
    back: list.filter((c) => c.n > 1).length, pays: via.length, viaSum: via.reduce((a, r) => a + (r.a || 0), 0), disc: via.reduce((a, r) => a + (r.disc || 0), 0), fees: via.reduce((a, r) => a + (r.fee || 0), 0) };
}
/** a new place that recommended a client: no fee, the usual client discount (15%) */
export const NEW_PART_DISC = 0.15;
/** one client = the same words in any order («Όνομα Επώνυμο» = «Επώνυμο Όνομα») */
const CK = new Map();
export const clKey = (name) => { let k = CK.get(name); if (k === undefined) { if (CK.size > 20000) CK.clear(); CK.set(name, (k = norm(name).trim().split(/\s+/).sort().join(' '))); } return k; };
/** clients: name → {name, n, sum, first, last, svc} */
export function clients() {
  const m = new Map();
  for (const r of incomes(true)) {
    if (!r.cl) continue; const k = clKey(r.cl);
    const x = m.get(k) || { name: r.cl.trim(), n: 0, sum: 0, first: r.d, last: r.d, lastSvc: '', lastA: 0 };
    x.n++; x.sum += r.a || 0; if (r.d < x.first) x.first = r.d; if (r.d >= x.last) { x.last = r.d; x.name = r.cl.trim(); x.lastSvc = r.svc || ''; x.lastA = r.a || 0; }
    m.set(k, x);
  }
  // the client list (cards with phone / e-mail, also people who never paid through the app yet)
  for (const c of records('ocl', [OSP])) {
    const k = clKey(c.name); const x = m.get(k);
    if (x) x.card = c; else m.set(k, { name: c.name.trim(), n: 0, sum: 0, first: '', last: '', lastSvc: '', lastA: 0, card: c });
  }
  return [...m.values()];
}
/** a client's card by name (also with first/last name the other way round) */
export const clientCard = (name) => build().cards.get(clKey(name)) || null;
export const clientPays = (name) => (build().byCl.get(clKey(name)) || []).slice();
/** rename a client everywhere (payments, card, special prices, «ποιος πελάτης» of others). When the new name is another client, the two become one */
export async function renameClient(from, to) {
  to = to.trim(); const kf = clKey(from), c = clientCard(from), o = clKey(to) === kf ? null : clientCard(to); const ch = [];
  for (const r of clientPays(from)) if (r.cl !== to) ch.push({ id: r.id, set: { cl: to } });
  for (const x of records('ocl', [OSP])) if (x.src === 'Σύσταση από πελάτη' && x.srcWho && clKey(x.srcWho) === kf) ch.push({ id: x.id, set: { srcWho: to } });
  if (c && !o) ch.push({ id: c.id, set: { name: to } });
  if (c && o) {
    const set = {}; for (const f of ['phone', 'email']) if (!o[f] && c[f]) set[f] = c[f];
    if (!o.src && c.src) Object.assign(set, { src: c.src, srcWho: c.srcWho ?? null, srcPart: c.srcPart ?? null });
    const more = [c.phone && o.phone && c.phone !== o.phone ? c.phone : '', c.email && o.email && c.email !== o.email ? c.email : '', c.note && c.note !== o.note ? c.note : ''].filter(Boolean);
    if (more.length) set.note = [o.note, ...more].filter(Boolean).join(' · ');
    if (Object.keys(set).length) ch.push({ id: o.id, set });
    ch.push({ id: c.id, del: true });
  }
  const cp = { ...(pref().cprices || {}) }; let n = 0;
  for (const [k, v] of Object.entries(cp)) { const i = k.lastIndexOf('|'); if (clKey(k.slice(0, i)) !== kf) continue; delete cp[k]; const nk = `${norm(to).trim()}${k.slice(i)}`; if (cp[nk] == null) cp[nk] = v; n++; }
  if (n) ch.push({ id: 'office', set: { type: 'opref', cprices: cp } });
  if (ch.length) await putMany(OSP, ch, { quiet: true });
}
/** τιμοκατάλογος: οι υπηρεσίες με την τιμή τους (Β τις ορίζει στο «💶 Τιμές») */
export const priceList = () => (Array.isArray(pref().prices) ? pref().prices : []);
const cpKey = (cl, svc) => `${norm(cl || '').trim()}|${svcGroup(svc || '')}`;
const cpFind = (m, cl, svc) => { const k = cpKey(cl, svc); if (m[k] != null) return k; const g = k.slice(k.lastIndexOf('|')), c = clKey(cl || ''); return Object.keys(m).find((x) => x.endsWith(g) && clKey(x.slice(0, x.lastIndexOf('|'))) === c) || k; };
/** ειδική τιμή ενός πελάτη για μια υπηρεσία (αν έχει οριστεί) */
export const clientPrice = (cl, svc) => { const m = pref().cprices || {}; return m[cpFind(m, cl, svc)] ?? null; };
export const cpUpdate = (cl, svc, price) => { const m = { ...(pref().cprices || {}) }; const k = cpFind(m, cl, svc); if (price == null) delete m[k]; else m[k] = price; return { cprices: m }; };
/** η τιμή που προτείνεται: του πελάτη → του τιμοκαταλόγου → η συνηθισμένη από το ιστορικό */
export function priceFor(cl, svc) {
  if (!svc) return null;
  const c = cl ? clientPrice(cl, svc) : null; const l = priceList().find((x) => svcGroup(x.name) === svcGroup(svc))?.price ?? null;
  if (c != null) return { price: c, src: 'client', list: l };
  if (l != null) return { price: l, src: 'list', list: l };
  const u = services().find((x) => x.name === svcGroup(svc))?.price; return u ? { price: u, src: 'usual', list: null } : null;
}
/** the usual 15% client discount is rounded to the nearest 5 € (halfway: down), for prices that are whole fives; a row of «💶 Τιμές» can set its own */
const round15 = (p) => (p >= 20 && p % 5 === 0 ? Math.ceil(Math.round(p * 85) / 500 - 0.5) * 5 : null);
const is15 = (d) => Math.abs((d || 0) - 0.15) < 1e-6;
/** the price with a partner discount: at 15% her rounded price (price list row with the same price → nearest 5 €), otherwise the exact percentage */
export function discPrice(list, disc, svc) {
  if (!list || !disc) return list;
  if (is15(disc)) {
    const pl = priceList().filter((x) => x.price === list && x.dp != null);
    const e = (svc && pl.find((x) => svcGroup(x.name) === svcGroup(svc))) || pl[0];
    if (e) return e.dp;
    if (round15(list) != null) return round15(list);
  }
  return Math.round(list * (1 - disc) * 100) / 100;
}
/** the suggested 15% price for a price-list row (shown pre-filled in «💶 Τιμές») */
export const disc15Default = (price) => (price ? round15(price) : null);
/** most used services (as written) and the usual price of each */
export function services() {
  const m = new Map();
  for (const r of incomes(true).slice(0, 400)) {
    const s = (r.svc || '').trim(); if (!s) continue; const k = svcGroup(s);
    const x = m.get(k) || { name: k, n: 0, prices: new Map() }; const pr = r.list || r.a; x.n++; x.prices.set(pr, (x.prices.get(pr) || 0) + 1); m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.n - a.n).map((x) => ({ name: x.name, n: x.n, price: [...x.prices.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] }));
}
export function months(y) { const t = today(); return Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).filter((m) => m <= ym(t)); }
export function monthTotals(m) { return totals(`${m}-01`, `${m}-31`); }
export const fixed = () => records('ofix', [OSP]).sort((a, b) => (b.m || 0) - (a.m || 0));
/** a client's open balance = what the latest payment says («μετά από αυτή: μου χρωστάει 5» = +5, «του χρωστάω 5» = −5) */
export function clientDue(name) { const l = clientPays(name)[0]; return l && l.due ? l.due : 0; }
/** payments marked «🧾 απόδειξη» whose receipt has not been issued yet (oldest first) — Β issues them later, all together */
export const pendingReceipts = () => incomes(true).filter((r) => r.rcpt && r.rpend).sort((a, b) => (a.d < b.d ? -1 : 1));
export function clientsWithDue() {
  const m = new Map();
  for (const r of incomes(true)) { if (!r.cl) continue; const k = clKey(r.cl); if (!m.has(k)) m.set(k, r); }   // newest first
  return [...m.values()].filter((r) => r.due && Math.abs(r.due) > 0.004).map((r) => ({ name: r.cl.trim(), due: r.due, d: r.d }));
}
/** movements for a period ('YYYY-MM' or 'YYYY') and a filter: in, ex, rcpt, sal, svc:<group>, cat:<cat>, pay:<method>, part:<id> */
export function filtered(period, f = '') {
  const inP = (d) => d.startsWith(period);
  const [k, ...rest] = f.split(':'); const v = rest.join(':');
  let inc = incomes(true).filter((r) => inP(r.md || r.d)), exp = expenses(true).filter((r) => inP(r.d));
  if (k === 'in') exp = [];
  else if (k === 'ex') { inc = []; exp = exp.filter((r) => !r.sal); }
  else if (k === 'inv') { inc = []; exp = exp.filter((r) => r.inv); }
  else if (k === 'rcpt') { inc = inc.filter((r) => r.rcpt); exp = []; }
  else if (k === 'sal') { inc = []; exp = exp.filter((r) => r.sal); }
  else if (k === 'svc') { inc = inc.filter((r) => svcGroup(r.svc) === v); exp = []; }
  else if (k === 'pay') { inc = inc.filter((r) => (r.pay || '—') === v); exp = []; }
  else if (k === 'part') { inc = inc.filter((r) => r.part === v); exp = exp.filter((r) => r.part === v); }
  else if (k === 'cat') { inc = []; exp = exp.filter((r) => !r.sal && (r.cat || 'Άλλο') === v); }
  return { inc, exp };
}
export const FILTER_LABEL = (f) => { const [k, ...r] = (f || '').split(':'); const v = r.join(':'); return ({ in: 'Μόνο έσοδα', ex: 'Μόνο έξοδα', rcpt: '🧾 Μόνο με απόδειξη', inv: '📑 Αγορές με τιμολόγιο', sal: 'Μόνο μισθός', svc: `Υπηρεσία: ${v}`, pay: `Τρόπος: ${v}`, part: `Συνεργάτης: ${partner(v)?.name || ''}`, cat: `Κατηγορία: ${v}` })[k] || ''; };
