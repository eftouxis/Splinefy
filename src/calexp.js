// 💶 Έξοδα από το ημερολόγιο: συμβάντα του Google ημερολογίου που μοιάζουν με έξοδο (π.χ. «Κούρεμα του παιδιού»).
// Στην ώρα τους: ειδοποίηση στο κινητό + κάρτα στην αρχική «πόσο και ποιος πλήρωσε». Λίστα στο #/calexp για έλεγχο.
// Αναγνώριση: λέξεις-κλειδιά ή ίδιος τίτλος με παλιό έξοδο· «είναι / δεν είναι έξοδο» από τη λίστα, ανά τίτλο (μετράει και για τις επόμενες φορές).
// Μόνο συμβάντα από τη μέρα που μπήκε η λειτουργία και μετά (since).
import * as store from './store.js';
import * as X from './calendar.js';
import { memory } from './ledger.js';
import { isLesson } from './gcal.js';
import { conf as sitConf, named } from './sitter.js';
import { norm, addDays, today } from './util.js';

const KW = /(κουρε|κομμωτ|κουρει|barber|γιατρ|παιδιατρ|οδοντ|ορθοδοντ|οφθαλμ|δερματολ|γυναικολ|καρδιολ|ορθοπαιδ|ωρλ|αλλεργιολ|ενδοκριν|μικροβιολ|αιματολ|φυσικοθερ|ψυχολογ|ψυχοθερ|λογοθερ|εργοθερ|διαιτολ|βετεριν|κτηνιατρ|κτεο|service|σερβις|συνεργει|λαστιχ|λαδια|πλυσιμο αυτοκ|μανικιουρ|πεντικιουρ|νυχια|μασαζ|αισθητικ|αποτριχ|φροντιστ|διδακτρ|συνδρομ|ενοικ|νοικι|ασφαλ|τελη κυκλ|εφορια|πληρωμ|πληρωσ|δοση )/;
const me = () => store.state.user;
const mine = () => store.state.spaces.find((s) => s.owner === me() && s.members.length === 1)?.id || null;
const P = () => (mine() ? store.records('pref', [mine()]).find((r) => r.id === 'calexp') : null) || {};
async function setP(f) { const sp = mine(); if (!sp) return; await store.put(sp, 'calexp', { type: 'pref', ...f }); }
const tk = (e) => norm(X.title(e)).replace(/[^a-z0-9α-ω ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const startMs = (e) => (e.ad ? new Date(`${e.a}T09:00`).getTime() : new Date(e.a).getTime());
export const dayOfE = (e) => X.dayOf(e.a, e.ad);
const lessonMemo = new Map();
const lesson = (e) => { const k = `${e.s}|${e.l || ''}`; if (!lessonMemo.has(k)) { let v = false; try { v = isLesson(X.title(e), e.l || ''); } catch (_) { /* */ } lessonMemo.set(k, v); } return lessonMemo.get(k); };
setInterval(() => lessonMemo.clear(), 60000).unref?.();
/** 🧸 φύλαξη παιδιού: την πληρωμή τη ρωτάει το «Έφυγε» της εφαρμογής της, όχι και από εδώ */
const sitter = (e) => !!sitConf() && named(X.title(e));
// γενέθλια, ακυρωμένα, αργίες, και τα ιδιαίτερα μαθήματα (μαθητής = έσοδο: αυτά τα ρωτάει το «Πλήρωσε;» των Μαθημάτων)
// μόνο τα ημερολόγια που διάλεξες (π.χ. το κοινό του σπιτιού) — κανένα = ανενεργό
export const chosen = () => P().cals || [];
export async function setCals(ids) { await setP({ cals: ids }); lessonMemo.clear(); mm = null; try { await loadHist(true); } catch (_) { /* */ } }
const skip = (e) => !chosen().includes(e.cal) || e.bt || X.isX(e) || /γενεθλ|birthday|contacts|holiday|αργι|εορτ/i.test(`${X.cal(e.cal)?.name || ''} ${e.cal}`) || lesson(e) || sitter(e);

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

// ίδιο όνομα; ίδιο, ή οι περισσότερες λέξεις κοινές, με ρίζα 5 γραμμάτων («Κούρεμα παιδιού» = «Κούρεμα του παιδιού» = «Παιδιού κούρεμα»)
const STOP = new Set(['και', 'του', 'της', 'των', 'τον', 'την', 'το', 'τα', 'τη', 'ο', 'η', 'οι', 'με', 'για', 'σε', 'στο', 'στη', 'στην', 'στον', 'απο', 'μου', 'σου']);
const words = (t) => t.split(' ').filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.slice(0, 5));
export function sameName(a, b) {
  if (!a || !b) return false; if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  const ws = words(s), wl = words(l); if (!ws.length) return false;
  if (ws.length === 1) return wl.length === 1 && ws[0] === wl[0];          // μία λέξη: μόνο ίδια (αλλιώς «Κούρεμα» θα έπιανε και το «Κούρεμα του παιδιού»)
  const set = new Set(wl); const hit = ws.filter((w) => set.has(w)).length;
  return hit >= 2 && hit / ws.length >= 0.6;
}
const clean = (s) => norm(s).replace(/[^a-z0-9α-ω ]+/g, ' ').replace(/\s+/g, ' ').trim();
const LSG = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (_) { return d; } };
// ---- ιστορικό: πότε έγινε κάθε συμβάν τους τελευταίους ~6 μήνες (μόνο τίτλος → μέρες), μία φορά τη μέρα από το script
const BACK = 183;
let hist = LSG('calx.hist', null);
export async function loadHist(force = false) {
  if (!X.ready() || (!force && hist && Date.now() - hist.at < 20 * 36e5)) return false;
  const t = today(); const from = addDays(t, -BACK - 10), to = addDays(t, -1);
  const idx = {};
  for (const e of await X.peek(from, to)) { if (skip(e)) continue; const n = tk(e); if (!n) continue; (idx[n] = idx[n] || []).push(dayOfE(e)); }
  hist = { at: Date.now(), from, idx }; try { localStorage.setItem('calx.hist', JSON.stringify(hist)); } catch (_) { /* γεμάτο */ }
  return true;
}
/** η προηγούμενη φορά του ίδιου συμβάντος (ιστορικό + ό,τι έχει η συσκευή) */
function prevDay(n, d) {
  let best = '';
  if (hist) for (const [k, ds] of Object.entries(hist.idx)) if (sameName(n, k)) for (const x of ds) if (x < d && x > best) best = x;
  for (const e of X.inRange(addDays(d, -60), addDays(d, -1), true)) { const x = dayOfE(e); if (x < d && x > best && !skip(e) && sameName(n, tk(e))) best = x; }
  return best;
}
/** ποιο έξοδο ανήκει σε ποιο συμβάν: έξοδο με το ίδιο όνομα από 6 μήνες πριν (εισιτήρια, παραστάσεις) ως 3 μέρες μετά,
 *  αλλά όχι πριν από την προηγούμενη φορά του ίδιου συμβάντος (το κούρεμα του προηγούμενου μήνα δεν μετράει για το επόμενο).
 *  Κάθε έξοδο πάει σε ένα μόνο συμβάν (το πρώτο χρονικά). Χωρίς ιστορικό (δεν φορτώθηκε ακόμα): μόνο 7 μέρες πριν. */
let mm = null;
function matches() {
  if (mm && Date.now() - mm.at < 1000) return mm.m;
  const t = today(); const m = new Map(); const used = new Set();
  const txs = txsNear(addDays(t, -14 - BACK)).filter((r) => r.desc).map((r) => ({ r, n: clean(r.desc) }));
  const evs = X.inRange(addDays(t, -14), addDays(t, 60), true).filter((e) => judge(e)).sort((a, b) => startMs(a) - startMs(b));
  // επαναλαμβανόμενα έξοδα (π.χ. συνδρομή) με το ίδιο όνομα, ενεργά τη μέρα του συμβάντος: δεν ρωτάει καθόλου
  const recs = store.records('rec').filter((r) => r.kind === 'Έξοδο' && r.name).map((r) => ({ r, n: clean(r.name) }));
  for (const e of evs) {
    const n = tk(e), d = dayOfE(e), pv = prevDay(n, d);
    const rc = recs.find((x) => (!x.r.end || x.r.end >= addDays(d, -45)) && (!x.r.start || x.r.start <= addDays(d, 45)) && sameName(n, x.n));
    if (rc) { m.set(X.keyOf(e), { desc: rc.r.name, a: rc.r.a, rec: 1 }); continue; }
    let lo = hist ? addDays(d, -BACK) : addDays(d, -7); if (pv && addDays(pv, 4) > lo) lo = addDays(pv, 4);
    const hi = addDays(d, 3);
    const c = txs.filter((x) => !used.has(x.r) && x.r.d >= lo && x.r.d <= hi && sameName(n, x.n))
      .sort((a, b) => Math.abs(Date.parse(a.r.d) - Date.parse(d)) - Math.abs(Date.parse(b.r.d) - Date.parse(d)))[0];
    if (c) { used.add(c.r); m.set(X.keyOf(e), c.r); }
  }
  mm = { at: Date.now(), m }; return m;
}
export const loggedTx = (e) => matches().get(X.keyOf(e)) || null;
function logged(e, k) { return !!(P().done || {})[k] || !!loggedTx(e); }
export const txsNear = (from) => store.records('tx').filter((r) => r.kind === 'Έξοδο' && r.d >= from && !r.skipped);

/** επερχόμενα (days μέρες) που αναγνωρίστηκαν ως έξοδα, και τα υπόλοιπα */
export function upcoming(days = 60) {
  const t = today(), now = Date.now(); const yes = [], other = [];
  for (const e of X.inRange(t, addDays(t, days), true)) {
    if (startMs(e) < now - 60000) continue;
    const j = judge(e); if (j) yes.push({ e, j, k: X.keyOf(e) }); else if (!skip(e)) other.push({ e, k: X.keyOf(e) });
  }
  for (const x of yes) x.lg = (P().done || {})[x.k] ? {} : loggedTx(x.e);
  const by = (a, b) => startMs(a.e) - startMs(b.e);
  return { yes: yes.sort(by), other: other.sort(by) };
}
/** ήρθε η ώρα τους (τις τελευταίες 14 μέρες, μετά το since) και δεν έχουν καταχωρηθεί */
export function pending() {
  const now = Date.now(), t = today(), s = since(); const out = [];
  for (const e of X.inRange(addDays(t, -14), t, true)) {
    const at = startMs(e); if (at > now || at < s || now - at > 14 * 864e5) continue;
    const j = judge(e); if (!j) continue; const k = X.keyOf(e);
    if (!logged(e, k)) out.push({ e, j, k, at });
  }
  return out.sort((a, b) => b.at - a.at);
}
/** για τις ειδοποιήσεις: τα επόμενα 21 μέρες */
export function toNotify() {
  const s = since();
  return upcoming(21).yes.concat(pending()).filter((x) => startMs(x.e) >= s && !logged(x.e, x.k));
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
