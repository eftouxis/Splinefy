// Ledger logic — same rules as the Excel file (columns M..X).
import { PA, PB, KID } from './who.js';
import { records, setting, state, typeVersion } from './store.js';
import { today, addDays, addMonths, monthKey, monthLabel, MONTHS, norm, dayOf, nth } from './util.js';
import { tsOf } from './hlc.js';

export const KINDS = { exp: 'Έξοδο', inc: 'Έσοδο', trf: 'Μεταφορά' };

/** computed values of one movement (N amount±, P/Q Α paid/share, R/S Β paid/share, T παιδί, U/V/W/X views) */
/** part of an expense that other people (sister, friends…) owe back to the payer */
export function othSum(r) {
  if (!r.oth || !r.oth.length || r.kind !== 'Έξοδο') return 0;
  return r.oth.reduce((s, o) => s + (o.a != null ? o.a : (o.f || 0) * (r.a || 0)), 0);
}
function whoFor(r) { const fo = r.for || '', k = r.kind; return fo === KID ? KID : k === 'Έσοδο' ? (fo === 'Κοινό' ? 'Κοινό' : r.payer) : (fo || 'Κοινό'); }
export function fx(r, t = today()) {
  if (r.fx) return r.fx.O ? r.fx : { ...r.fx, O: whoFor(r) };      // frozen Excel rows have no O
  const a = (r.a || 0) - othSum(r), k = r.kind, p = r.payer, fo = r.for || '';
  const N = r.d > t ? 0 : (k === 'Έσοδο' ? -a : a);
  const O = fo === KID ? KID : k === 'Έσοδο' ? (fo === 'Κοινό' ? 'Κοινό' : p) : (fo || 'Κοινό');
  const both = r.d > t ? null : r.both ?? null, share = r.d > t ? null : r.share ?? null;      // μελλοντική κίνηση: ούτε τα μερίδια μετράνε ακόμα
  const P = both !== null && k !== 'Έσοδο' ? both : (p === PA ? N : 0);
  const Q = share !== null && O === 'Κοινό' && k === 'Έξοδο' ? share : N * (p === KID ? 0 : O === 'Κοινό' ? 0.5 : (O === PA || O === KID) ? 1 : 0);
  const R = both !== null && k !== 'Έσοδο' ? N - both : (p === PB ? N : 0);
  const S = share !== null && O === 'Κοινό' && k === 'Έξοδο' ? N - share : N * (p === KID ? 0 : O === 'Κοινό' ? 0.5 : O === PB ? 1 : 0);
  const T = p === KID ? N : (O === KID ? -N : 0);
  // ο Β πήρε χρήματα από τον λογαριασμό του παιδιού: τον κουμπαρά τον κρατάει ο Α, άρα ο Β του τα χρωστάει
  if (p === KID && O === PB && k === 'Μεταφορά') return { N, O, P: N, Q: 0, R: 0, S: N, T, U: 0, V: 0, W: 0, X: 0 };
  const U = k === 'Μεταφορά' || O === KID ? 0 : Q;
  const V = k === 'Μεταφορά' || O === KID ? 0 : S;
  const W = O === 'Κοινό' && k !== 'Μεταφορά' ? N : 0;          // shared expenses and shared income (e.g. rent)
  const X = O === KID && k !== 'Μεταφορά' ? N : 0;
  // «🏢 για το γραφείο»: still counts in who owes whom, but it is an expense of Β's office, not of her personal money
  // … unless «το χρωστάει το γραφείο»: then it is between the payer and the office, not between Α and Β
  if (r.ofc && r.ooff && k === 'Έξοδο' && p !== PB) return { N, O, P: 0, Q: 0, R: 0, S: 0, T, U: 0, V: 0, W, X };
  return { N, O, P, Q, R, S, T, U, V: r.ofc && k === 'Έξοδο' ? 0 : V, W, X };
}
export const VIEWS = [[PA, 'U'], [PB, 'V'], ['Κοινά', 'W'], [KID, 'X']];

/** «🧾 Πληρώνω εγώ» (vs «🔁 Αυτόματα»): the item waits for ✓ and counts on the day it was paid.
 *  Office expenses default to it (since REC_OK_FROM); household ones from the day they were switched (payFrom). */
export const REC_OK_FROM = '2026-12-08';
export const isManual = (def) => def.kind === 'Έξοδο' && (def.pay ? def.pay === 'manual' : !!def.biz);
/** ΕΦΚΑ is paid the month after the one it is for: 'YYYY-MM' of that month for the time planned on day d, else null (taxes, ΕΝΦΙΑ… have no month) */
export const efkaMonth = (name, d, unit = 'm', every = 1) => (/εφκα/.test(norm(name)) && unit === 'm' && Number(every) === 1 ? addMonths(`${d.slice(0, 7)}-01`, -1).slice(0, 7) : null);
/** recurring definitions expanded into dated movements (with one-off overrides) */
/** biz: false = personal/household items, true = only office (Γραφείο) items, 'all' = both */
// kept until a recurring item changes (a new purchase does not touch them): one page asks for the same list many times
const RC = new Map(); let rcV = '';
export function recurringMovements(until = addDays(today(), 60), biz = false) {
  const v = `${typeVersion('rec', 'recx')}|${today()}`; if (v !== rcV) { RC.clear(); rcV = v; }
  const k = `${until}|${biz}`; let l = RC.get(k);
  if (!l) {
    const near = addDays(today(), 60);           // τα ως 60 μέρες μπροστά βγαίνουν μία φορά για όλους· κάθε σελίδα παίρνει από εκεί το κομμάτι της
    if (until > near) l = expand(until, biz).out;
    else { let N = RC.get('near'); if (!N) RC.set('near', (N = expand(near, 'all'))); l = N.out.filter((r, i) => N.src[i][0] <= until && (biz === 'all' || N.src[i][1] === !!biz)); }
    RC.set(k, l);
  }
  return l.slice();
}
/** μοιρασιά επαναλαμβανόμενου, ως μέρος του ποσού (ακολουθεί κάθε νέο ποσό): shf = το μέρος του Α, bof = όσα πλήρωσε ο Α όταν πληρώνουν «Και οι 2» (αν λείπει: από μισά) */
export const BOTH = 'Και οι 2';
export const splitRec = (r) => ({ shf: r.kind === 'Έξοδο' && r.for === 'Κοινό' && r.share != null && r.a ? r.share / r.a : null, bof: r.kind === 'Έξοδο' && r.payer === BOTH && r.both != null && r.a ? r.both / r.a : null });
function splitOf(def, payer, fo, a) {
  if (def.kind !== 'Έξοδο') return {}; const c = (x) => Math.round(a * x * 100) / 100;
  return { ...(def.shf != null && fo === 'Κοινό' ? { share: c(def.shf) } : {}), ...(payer === BOTH ? { both: c(def.bof ?? 0.5) } : {}) };
}
/** out: οι κινήσεις · src: για την καθεμία [αρχική μέρα, του γραφείου;] */
function expand(until, biz) {
  const out = [], src = [], near = addDays(today(), 60);
  const overrides = new Map(records('recx').map((x) => [x.id, x]));
  for (const def of records('rec')) {
    if (biz !== 'all' && !!def.biz !== !!biz) continue;
    if (!def.start || !def.a && def.a !== 0) continue;
    const every = def.every || 1, unit = def.unit || 'm';
    const born = def._t?.type, bornD = born ? dayOf(tsOf(born)) : '';
    const man = isManual(def), mFrom = def.payFrom || REC_OK_FROM, t = today();
    for (let n = 0; n < 20000; n++) {
      const d = nth(def, n);
      if (d > until || (def.end && d > def.end) || (n >= 1000 && d > near)) break;      // ως 1000 φορές προς το μέλλον, αλλά πάντα μέχρι σήμερα
      const oid = `${def.id}@${d}`; const ov = overrides.get(oid) || {}; src.push([d, !!def.biz]);
      if (ov.skip) { out.push({ id: oid, type: 'tx', d, a: 0, desc: def.name, cat: def.cat, kind: def.kind, payer: def.payer, for: def.for, rec: def.id, skipped: true, _sp: def._sp }); continue; }
      // income taxed later at the tax return (e.g. rent): only the net counts; the tax waits in Οφειλές → Εφορία
      const gross = ov.a ?? def.a, tx = def.tax && def.kind === 'Έσοδο' ? def.tax : 0;
      const taxA = Math.round(gross * tx * 100) / 100;
      out.push({ id: oid, type: 'tx', d: ov.d || d, a: tx ? Math.round((gross - taxA) * 100) / 100 : gross, ...(tx ? { gross, taxA } : {}), desc: def.name, cat: def.cat, kind: def.kind, payer: ov.payer || def.payer, ...splitOf(def, ov.payer || def.payer, ov.for ?? def.for, gross),
                 for: ov.for ?? def.for, rec: def.id, bill: def.bill, oth: ov.oth !== undefined && ov.oth !== null ? (ov.oth.length ? ov.oth : null) : def.oth, _sp: def._sp, ofc: def.ofc || null, ooff: def.ooff || null, asrc: def.asrc || null, salary: def.salary || null, biz: def.biz || null, ok: ov.ok || null, note: ov.note || null, pm: ov.pm === '-' ? null : ov.pm || efkaMonth(def.name, d, unit, every),
                 man: man || null,
                 // ✓: ταξινομείται σαν να γράφτηκε τη στιγμή του ✓ · πρώτη φορά (κίνηση με «↻ Επαναλαμβάνεται», βλ. adoptFirst): τη στιγμή που καταχωρίστηκε
                 ...(ov.ok && ov._t?.ok ? { _t: { type: ov._t.ok } } : n === 0 && bornD && bornD >= d ? { _t: { type: born }, _cu: def._cu } : {}),
                 pend: man && !ov.ok && d >= mFrom && (ov.d || d) <= t ? 1 : null });
    }
  }
  return { out, src };
}

/** «💳 Σε δόσεις»: μία κίνηση → n μηνιαίες. Κάθε ποσό της (μερίδια, πιστωτικό, ΦΠΑ, ό,τι χρωστάνε άλλοι) μοιράζεται κι αυτό, και το άθροισμα βγαίνει ακριβώς */
export function installments(rec, n) {
  const C = Math.round(rec.a * 100), base = Math.floor(C / n), upTo = (i) => (i >= n ? C : base * i), g = `i${Date.now().toString(36)}`;
  const cut = (v, i) => { if (v == null) return null; const V = Math.round(v * 100), at = (j) => Math.round((V * upTo(j)) / C); return (at(i + 1) - at(i)) / 100; };
  return Array.from({ length: n }, (_, i) => ({ ...rec, d: addMonths(rec.d, i), a: (upTo(i + 1) - upTo(i)) / 100, desc: `${rec.desc || rec.cat} (δόση ${i + 1}/${n})`,
    both: cut(rec.both, i), share: cut(rec.share, i), credA: cut(rec.credA, i), ivat: cut(rec.ivat, i), oth: rec.oth ? rec.oth.map((o) => (o.a != null ? { ...o, a: cut(o.a, i) } : { ...o })) : null,
    ...(i ? { cons: null, q: null, km: null } : {}),            // κατανάλωση, λίτρα και χιλιόμετρα: μία φορά, στην πρώτη δόση
    inst: { g, i: i + 1, n, total: rec.a } }));
}

/** all movements visible to the current user (records + recurring) */
let mvC = { v: '', l: [] };
export function movements() {
  const v = `${typeVersion('tx', 'rec', 'recx')}|${today()}`;
  if (mvC.v !== v) mvC = { v, l: records('tx').concat(recurringMovements().filter((r) => !r.pend)) };   // «Πληρώνω εγώ» items count only after ✓
  return mvC.l.slice();
}
/** «🧾 Για πληρωμή»: manual recurring items whose day came and wait for ✓ (biz: false household, true office) */
export const dueList = (biz = false) => recurringMovements(today(), biz).filter((r) => r.pend && !r.skipped).sort((a, b) => (a.d < b.d ? -1 : 1));

export function debt(list = movements()) {
  let ak = 0, ph = 0;
  for (const r of list) { if (r._sp !== 'shared') continue; const f = fx(r); ak += f.P - f.Q; ph += f.T; }
  return { aMinusShare: ak, kid: ph };
}

/** totals for one view over a date range */
export function totals(list, view, from, to) {
  const col = Object.fromEntries(VIEWS)[view];
  let inc = 0, exp = 0, save = 0, inv = 0; const byCat = new Map(), byInc = new Map();
  for (const r of list) {
    const d = r.md || r.d;                       // salaries: the month they concern (md), not the payment day
    if (d < from || d > to) continue;
    const f = fx(r); const v = f[col] || 0; if (!v) continue;
    if (r.kind === 'Έσοδο') inc += -v;
    else if (r.kind === 'Έξοδο' && SAVE.has(r.cat)) { save += v; if (r.cat === 'Επενδύσεις') inv += v; continue; }   // money put aside, not spent
    else if (r.kind === 'Έξοδο') exp += v;
    const cat = r.trip && r.kind === 'Έξοδο' ? 'Ταξίδι' : r.cat;
    if (r.kind === 'Έξοδο') byCat.set(cat, (byCat.get(cat) || 0) + v);
    else if (r.kind === 'Έσοδο') byInc.set(cat, (byInc.get(cat) || 0) - v);
  }
  return { inc, exp, save, inv, sav: save - inv, diff: inc - exp, byCat, byInc };
}
/** the movements behind one category of totals(): [{ r, v }], v = the part that counts in this view (same rules, so they add up to the same amount) */
export function catMoves(list, view, from, to, kind, cat) {
  const col = Object.fromEntries(VIEWS)[view], out = [];
  for (const r of list) {
    const d = r.md || r.d; if (r.kind !== kind || d < from || d > to || (kind === 'Έξοδο' && SAVE.has(r.cat))) continue;
    if ((r.trip && kind === 'Έξοδο' ? 'Ταξίδι' : r.cat) !== cat) continue;
    const v = fx(r)[col] || 0; if (v) out.push({ r, v: kind === 'Έσοδο' ? -v : v });
  }
  return out;
}

/** categories that are savings / investments: they leave the account but are not spending */
export const SAVE = new Set(['Επενδύσεις', 'Αποταμίευση']);
export function categories(kind) {
  const cats = setting().cats || [];
  const out = cats.filter((c) => (!kind || c.kind === kind) && !c.hidden).map((c) => c.name);
  if ((!kind || kind === 'Έξοδο') && !cats.some((c) => c.name === 'Επενδύσεις')) out.push('Επενδύσεις');
  if ((!kind || kind === 'Έξοδο') && !cats.some((c) => c.name === 'Αποταμίευση')) out.push('Αποταμίευση');
  return out;
}

let kwC = { src: null, l: [], m: new Map() };
/** bill type («Είδος») from description keywords */
export function billType(desc) {
  const src = setting().billKw || []; if (kwC.src !== src) kwC = { src, m: new Map(), l: src.filter(([k]) => k).map(([k, v]) => [norm(k), v]) };
  const known = kwC.m.get(desc); if (known !== undefined) return known;
  const t = norm(desc);
  let hit = '';
  for (const [k, v] of kwC.l) if (t.includes(k)) hit = v;
  if (!hit && t.includes('κοινοχρηστ')) hit = 'Κοινόχρηστα';
  if (kwC.m.size > 5000) kwC.m.clear(); kwC.m.set(desc, hit);
  return hit;
}

// ── Κοινόχρηστα: ενδείξεις μετρητή (m0 πριν, m1 μετά), πάγιο (fix) και κατανάλωση (heat) σε €
export const isBld = (t) => /κοινοχρ/.test(norm(t || ''));
export const meterUnits = (m0, m1) => (m0 == null || m1 == null ? null : Math.round((m1 - m0) * 1000) / 1000);
const bldTx = (except) => records('tx').filter((r) => r.kind === 'Έξοδο' && r.id !== except && isBld(r.bill));
/** η τελευταία ένδειξη «μετά» ως εκείνη τη μέρα = το «πριν» του επόμενου */
export function lastMeter(d = today(), except = null) {
  let b = null;
  for (const r of bldTx(except)) if (r.m1 != null && r.d <= d && (!b || r.d > b.d || (r.d === b.d && r.m1 > b.m1))) b = r;
  return b ? b.m1 : null;
}
/** «Δεκέμβριος 2025» → «2025-12» (δύο μήνες μαζί: ο τελευταίος)· χωρίς περίοδο, ο προηγούμενος της πληρωμής */
export function periodMonth(period, d) {
  const t = norm(period || ''), y = (t.match(/\d{4}/g) || []).pop(); let i = -1, at = -1;
  MONTHS.forEach((m, k) => { const p = t.lastIndexOf(norm(m)); if (p > at) { at = p; i = k; } });
  return y && i >= 0 ? `${y}-${String(i + 1).padStart(2, '0')}` : addMonths(`${d.slice(0, 7)}-01`, -1).slice(0, 7);
}
/** ποιον μήνα αφορούν: τον προηγούμενο, ή αυτόν που πληρώνεις αν ο προηγούμενος έχει ήδη περαστεί */
export function bldPeriod(d = today(), except = null) {
  const [prev, cur] = [-1, 0].map((k) => monthLabel(addMonths(`${d.slice(0, 7)}-01`, k).slice(0, 7)));
  const has = (m) => bldTx(except).some((r) => norm(r.period || '') === norm(m));
  return has(prev) && !has(cur) ? cur : prev;
}

/** suggestions: last category / for / payer used with a description */
export function memory() {
  const m = new Map();
  const list = records('tx').filter((r) => r.desc).sort((a, b) => (a.d < b.d ? -1 : 1));
  for (const r of list) m.set(norm(r.desc), r);
  return m;
}
export { monthKey };
