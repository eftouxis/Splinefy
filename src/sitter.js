// 🧸 Φύλαξη παιδιού: πότε ήρθε, πότε έφυγε, τι χρωστάμε και τι πληρώσαμε. Κοινός χώρος: το βλέπουν και οι δύο.
// Το όνομα και η τιμή ΔΕΝ είναι στον κώδικα: γράφονται στην πρώτη χρήση (sitset).
// sv = μία φορά {d, t1, t2: null όσο είναι ακόμα εδώ, rate: € την ώρα όπως ήταν τότε, note, cov: 1 = την κάλυψε προπληρωμή}
// Η πληρωμή είναι ένα κανονικό κοινό έξοδο (tx) με: sit = ποιες φορές πληρώνει, sitd = τι έβγαζαν οι ώρες, sitk: 1 = η διαφορά μένει στο υπόλοιπο
// (αλλιώς ήταν στρογγυλοποίηση και χάνεται), sith: 1 = παλιά πληρωμή χωρίς ώρες, μόνο για το ιστορικό (sitr = η τιμή της ώρας, για εκτίμηση των ωρών).
// Υπόλοιπο και «πληρωμένη» δεν γράφονται πουθενά: βγαίνουν από αυτά, άρα αν σβηστεί το έξοδο η φορά μένει πάλι απλήρωτη.
import * as store from './store.js';
import { today, round2, latin, pad, dShort, norm, uid, signLink } from './util.js';
import { oN } from './who.js';
import { categories, memory } from './ledger.js';

export const SP = 'shared', SET = 'sitset';
export const conf = () => { const r = store.records(SET, [SP])[0]; return r?.name && Number(r.rate) > 0 ? { name: r.name, rate: Number(r.rate) } : null; };
export const saveConf = (name, rate) => store.put(SP, SET, { type: SET, name, rate });
export const TITLE = 'Φύλαξη παιδιού';

const min = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
export const okTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** λεπτά· αν έφυγε «πριν» από την ώρα που ήρθε, έφυγε μετά τα μεσάνυχτα */
export const minutes = (v, t2 = v.t2) => (okTime(v.t1) && okTime(t2) ? (min(t2) - min(v.t1) + 1440) % 1440 : 0);
export const overnight = (v) => okTime(v.t1) && okTime(v.t2) && min(v.t2) < min(v.t1);
export const value = (v, t2 = v.t2) => round2((minutes(v, t2) * (Number(v.rate) || 0)) / 60);
/** πόσα λεπτά είναι εδώ, μετρώντας και τις μέρες (αν ξεχάστηκε ανοιχτή) */
export const since = (v) => Math.round((Date.parse(`${today()}T00:00Z`) - Date.parse(`${v.d}T00:00Z`)) / 60000) + min(nowHM()) - min(v.t1);

/** κάτω από τόσα λεπτά είναι λάθος πάτημα: δεν γράφεται */
export const SHORT = 2;
/** όλες οι φορές, η πιο πρόσφατη πρώτη */
export const visits = () => store.records('sv', [SP]).slice().sort((a, b) => (a.d + a.t1 < b.d + b.t1 ? 1 : -1));
export const openVisits = () => visits().filter((v) => !v.t2);
export const closed = () => visits().filter((v) => v.t2);
/** οι πληρωμές, η πιο πρόσφατη πρώτη (και οι παλιές, χωρίς ώρες) */
export const payments = () => store.records('tx').filter((r) => r.kind === 'Έξοδο' && (r.sit || r.sith)).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
/** φορά → η πληρωμή της */
export const paidBy = () => { const m = new Map(); for (const p of payments()) for (const id of p.sit || []) m.set(id, p); return m; };
/** τι δόθηκε για μια φορά: {a: το ποσό της πληρωμής, n: πόσες φορές πλήρωσε μαζί}· null αν δεν έχει δική της πληρωμή */
export const given = (v, by = paidBy()) => { const p = by.get(v.id); return p ? { a: p.a || 0, n: p.sit.length, d: p.d } : null; };
/** οι φορές μιας πληρωμής που υπάρχουν ακόμα */
export const paidVisits = (p) => (p?.sit?.length ? visits().filter((v) => p.sit.includes(v.id)) : []);
/** το έξοδο που σβήνεται μαζί με τη φορά· αν πλήρωσε και άλλες φορές που υπάρχουν, μένει (null) */
export const ownPay = (v) => { const p = paidBy().get(v.id); return p && paidVisits(p).length === 1 ? p : null; };
/** το ποσό που δείχνει η λίστα: ό,τι δόθηκε, ή η αξία των ωρών όταν η πληρωμή ήταν για πολλές φορές μαζί ή δεν έγινε ακόμα */
export const shown = (v, by = paidBy()) => { const g = given(v, by); return g?.n === 1 ? g.a : value(v); };
export const unpaid = () => { const m = paidBy(); return closed().filter((v) => !m.has(v.id) && !v.cov); };
/** πόσο υπόλοιπο έσβησε μια πληρωμή */
const credit = (p) => (p.sith ? 0 : p.sitk ? p.a || 0 : p.sitd || 0);
/** στρογγυλοποίηση μιας πληρωμής: + δώσαμε παραπάνω, − λιγότερα */
export const rounding = (p) => (p.sith || p.sitk ? 0 : round2((p.a || 0) - (p.sitd || 0)));
/** παλιά πληρωμή: περίπου πόσα λεπτά ήταν, από το ποσό, στο κοντινότερο μισάωρο */
export const guess = (p) => { const r = Number(p.sitr) || conf()?.rate; return p.sith && r ? Math.round(((p.a || 0) / r) * 2) * 30 : 0; };
export const olds = () => payments().filter((p) => p.sith);
const sum = (l, f) => round2(l.reduce((s, x) => s + f(x), 0));
/** τι χρωστάμε (αρνητικό: έχουμε προπληρώσει) */
export const balance = () => round2(sum(closed(), value) - sum(payments(), credit));
/** ό,τι έμεινε από πριν, εκτός από τις απλήρωτες φορές */
export const carry = () => round2(balance() - sum(unpaid(), value));
export const dueFor = (list) => round2(sum(list, value) + carry());

/** σύνολα από–έως: λεπτά και αξία από τις ώρες, πόσα πληρώθηκαν. Οι παλιές πληρωμές μπαίνουν με τις ώρες της εκτίμησης (est = πόσα λεπτά είναι από εκτίμηση) */
export function totals(from, to) {
  const v = closed().filter((x) => x.d >= from && x.d <= to), p = payments().filter((x) => x.d >= from && x.d <= to);
  const o = p.filter((x) => x.sith), est = o.reduce((s, x) => s + guess(x), 0);
  return { est, min: est + v.reduce((s, x) => s + minutes(x), 0), val: round2(sum(v, value) + sum(o, (x) => x.a || 0)), paid: sum(p, (x) => x.a || 0) };
}
/** άλλη φορά που πέφτει πάνω σε αυτήν, για να μη γραφτεί δύο φορές */
export function overlap(v) {
  const at = (x) => { const s = Date.parse(`${x.d}T00:00Z`) / 60000 + min(x.t1); return [s, s + Math.max(1, minutes(x))]; }, [s, e] = at(v);
  return closed().find((x) => { if (x.id === v.id) return false; const [a, b] = at(x); return s < b && a < e; }) || null;
}
/** προτάσεις ποσού: ακριβώς, και στα κοντινά στρογγυλά */
export const rounds = (a) => [...new Set([a, Math.floor(a), Math.ceil(a), Math.floor(a / 5) * 5, Math.ceil(a / 5) * 5])].filter((x) => x > 0).sort((x, y) => x - y);
/** μεγάλη διαφορά δεν είναι στρογγυλοποίηση: μένει στο υπόλοιπο, εκτός αν πει κάτι άλλο */
export const keepDiff = (a, due) => due <= 0 || Math.abs(a - due) > 5;

export function category() {
  const cats = categories('Έξοδο'), last = payments()[0]?.cat || memory().get(norm(conf()?.name || ''))?.cat;
  return [last, 'Οικογένεια', 'Διάφορα'].find((c) => c && cats.includes(c)) || cats[0] || 'Διάφορα';
}
const dm = (d) => dShort(d).split(' ')[1];
/** το κοινό έξοδο. keep: η διαφορά μένει στο υπόλοιπο */
export function pay({ list, a, payer, d = today(), cat = category(), keep = false }) {
  const due = dueFor(list), l = [...list].sort((x, y) => (x.d + x.t1 < y.d + y.t1 ? -1 : 1));
  const note = !l.length ? null : l.length <= 3 ? l.map((v) => `${dm(v.d)} ${v.t1}–${v.t2}`).join(', ') : `${l.length} φορές, ${dm(l[0].d)}–${dm(l[l.length - 1].d)}`;
  return store.put(SP, null, { type: 'tx', kind: 'Έξοδο', d, a, desc: conf()?.name || TITLE, cat, payer, for: 'Κοινό', note, sit: l.map((v) => v.id), sitd: due, sitk: keep ? 1 : null });
}
/** φορές που τις καλύπτει ό,τι έχουμε προπληρώσει: κλείνουν χωρίς νέο έξοδο */
export const cover = (list) => store.putMany(SP, list.map((v) => ({ id: v.id, set: { cov: 1 } })));

// ---- παλιές πληρωμές που είναι ήδη στα έξοδα: μπαίνουν στο ιστορικό χωρίς να μετρήσουν δεύτερη φορά ----
const flat = (s) => latin(s).replace(/ntz/g, 'tz');
/** το όνομα υπάρχει σε αυτό το κείμενο; (σε κάθε πτώση, και greeklish) */
export function named(s) { const n = flat((conf()?.name || '').trim().split(/\s+/)[0] || '').replace(/[aeiou]?s?$/, ''); return n.length >= 3 && flat(s).split(/[^a-z0-9]+/).some((x) => x.startsWith(n)); }
/** έξοδα με το όνομα (σε κάθε πτώση, και greeklish), ή με τη λέξη q */
export function oldOnes(q = '') {
  const w = flat(q).trim();
  return store.records('tx').filter((r) => r.kind === 'Έξοδο' && !r.sit && !r.sith && r.d <= today() && ((t) => (w ? flat(t).includes(w) : named(t)))(`${r.desc || ''} ${r.note || ''}`))
    .sort((a, b) => (a.d < b.d ? 1 : -1));
}
export const adopt = async (list) => { for (const r of list) await store.put(r._sp, r.id, { sith: 1, sitr: conf()?.rate || null }); };
export const unadopt = (r) => store.put(r._sp, r.id, { sith: null, sitr: null });
// ---- κουμπιά του widget (Android): σύνδεσμοι που κάνουν κάτι, με τον κωδικό της συσκευής (util signLink) ----
/** ο κωδικός που θα πάρει η επόμενη φορά: έτσι ο ίδιος σύνδεσμος, αν ξανανοίξει μόνος του, δεν ξεκινάει δεύτερη */
function nextId() {
  let id = null; try { id = localStorage.getItem('sitNext'); } catch (_) { /* */ }
  if (!id || store.anyRecord(SP, id)) { id = uid(); try { localStorage.setItem('sitNext', id); } catch (_) { /* */ } }
  return id;
}
export const arrive = (id = null) => (!conf() || openVisits().length || (id && store.anyRecord(SP, id)) ? null : store.put(SP, id, { type: 'sv', d: today(), t1: nowHM(), t2: null, rate: conf().rate }));
/** {name, in, out: τα κουμπιά, hin, open: {at: από πότε (ms), from, hout}} */
export function widget() {
  const c = conf(); if (!c) return {}; const o = openVisits()[0];
  return { name: c.name, in: `Ήρθε ${oN(c.name)}`, out: `Έφυγε ${oN(c.name)}`, ...(o ? { open: { at: new Date(`${o.d}T${o.t1}`).getTime(), from: o.t1, hout: signLink(`#/sitter/out/${o.id}`) } } : { hin: signLink(`#/sitter/in/${nextId()}`) }) };
}
/** γραμμή στις Εφαρμογές */
export const badge = () => { if (!conf()) return ''; const o = openVisits()[0]; if (o) return `Εδώ από τις ${o.t1}`; const b = balance(); return b > 0.004 ? `Χρωστάμε ${b.toFixed(2).replace('.', ',')} €` : ''; };
