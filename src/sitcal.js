// 🧸📅 Φύλαξη παιδιού και κοινό ημερολόγιο (Google, μέσα από το script του calendar.js):
// 1) μια φορά που έκλεισε γράφεται εκεί με τις πραγματικές ώρες· αν υπήρχε ήδη γεγονός με το όνομα εκείνη τη μέρα, διορθώνεται αυτό.
// 2) γεγονός με το όνομα: στην ώρα του ο χρόνος ξεκινάει μόνος του (auto). Αν το γεγονός σβηστεί, ακυρωθεί (❌) ή αλλάξει ώρα, ο χρόνος ακολουθεί.
//    Έξοδο δεν γράφεται ποτέ μόνο του: μόνο από την πληρωμή, αφού πατηθεί «Έφυγε».
// Στην εγγραφή sv: ge = το γεγονός, gt = οι ώρες που γράφτηκαν εκεί, gn: 1 = το φτιάξαμε εμείς, go = οι ώρες που είχε πριν (αν ήταν δικό του), au = η ώρα που ξεκίνησε μόνη της από το ημερολόγιο.
import * as store from './store.js';
import * as X from './calendar.js';
import * as S from './sitter.js';
import { chosen } from './calexp.js';
import { today, eur, addDays, iso, pad, signLink } from './util.js';

const PREF = 'sitcal', NO = 'sitno', H = 36e5;
const mine = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
const pref = () => (mine() ? store.records('pref', [mine()]).find((r) => r.id === PREF) : null) || null;
/** ποιο ημερολόγιο: αυτό που διάλεξε ('-' = κανένα), αλλιώς το μοναδικό που έχει ήδη διαλέξει για τα έξοδα (το κοινό του σπιτιού) */
export function cal() { if (!X.ready()) return ''; const p = pref()?.cal; if (p) return p === '-' ? '' : p; const c = chosen(); return c.length === 1 ? c[0] : ''; }
export const setCal = (id) => (mine() ? store.put(mine(), PREF, { type: 'pref', cal: id || '-' }) : null);

const span = (v) => [new Date(`${v.d}T${v.t1}`).getTime(), new Date(`${S.overnight(v) ? addDays(v.d, 1) : v.d}T${v.t2}`).getTime()];
const sig = (v) => { const [a, b] = span(v); return `${a}|${b}`; };
const ms = (x) => new Date(x).getTime();
/** ποιο γεγονός του ημερολογίου είναι αυτή η φορά (l = τα γεγονότα γύρω από τη μέρα) */
export function match(v, l) {
  const own = v.ge && l.find((e) => e.id === v.ge && X.dayOf(e.a, e.ad) === v.d); if (own) return own;
  const used = new Set(S.visits().filter((x) => x.ge && x.id !== v.id && x.d === v.d).map((x) => x.ge)), [a, b] = span(v);
  const far = (e) => (e.ad ? 3 * H : Math.max(0, ms(e.a) - b, a - ms(e.b)));                     // πόσο απέχει από τις ώρες· ολοήμερο: μόνο αν δεν υπάρχει κοντινότερο
  return l.filter((e) => X.dayOf(e.a, e.ad) === v.d && !(e.ad && X.dayOf(e.b, 1, true) > v.d) && !X.isX(e) && !e.bt && !used.has(e.id) && S.named(X.title(e)) && far(e) <= 4 * H)
    .sort((x, y) => far(x) - far(y) || Math.abs(ms(x.a) - a) - Math.abs(ms(y.a) - a))[0] || null;
}
export const todo = () => { const from = addDays(today(), -14); return S.closed().filter((v) => v.d >= from && v.gt !== sig(v)); };
export let err = '';
let busy = false, again = false;
/** γράφει στο ημερολόγιο ό,τι έκλεισε ή άλλαξε τις τελευταίες 14 μέρες, και όσα έκλεισε ο άλλος. Χωρίς ίντερνετ: την επόμενη φορά */
export async function push() {
  if (busy) { again = true; return; } const c = cal(); if (!c || !S.conf() || !(todo().length || gone().length)) return;
  busy = true;
  try {
    for (const v of todo()) {
      const g = sig(v), [a, b] = span(v).map((x) => new Date(x).toISOString()), e = match(v, await X.readCal(c, v.d, addDays(v.d, 1)));
      const same = e && !e.ad && ms(e.a) === ms(a) && ms(e.b) === ms(b);
      const r = same ? e : await X.save(e, { cal: c, s: e ? e.s : S.conf().name, l: e?.l || '', n: e?.n || '', ad: 0, a, b });
      await store.put(S.SP, v.id, { ge: r.id, gt: g, ...(!e ? { gn: 1 } : v.gn || v.go ? {} : { go: JSON.stringify([e.a, e.b, e.ad ? 1 : 0]) }) });
    }
    for (const v of gone()) await drop(v);                                        // και όσες σβήστηκαν στο μεταξύ
    err = '';
  } catch (x) { err = x instanceof TypeError ? '' : x.message || String(x); } finally { busy = false; }
  if (again) { again = false; await push(); }
}
const recs = () => [...(store.state.data[S.SP]?.recs.values() || [])].filter((r) => r.type === 'sv');
/** φορές που σβήστηκαν, αλλά το γεγονός τους είναι ακόμα στο ημερολόγιο (σβήστηκαν όσο γραφόταν, χωρίς ίντερνετ, ή από άλλη συσκευή) */
export const gone = () => { const from = addDays(today(), -14); return recs().filter((v) => v._x && v.ge && v.gt && v.d >= from); };
/** μετά τη διαγραφή μιας φοράς: το γεγονός σβήνεται αν το φτιάξαμε εμείς, αλλιώς παίρνει πίσω τις ώρες που είχε. Ό,τι μένει στο ημερολόγιο δεν ξαναξεκινάει τον χρόνο.
 *  Αν δεν γίνει τώρα (χωρίς ίντερνετ), το ge μένει και το ξαναδοκιμάζει η push. Με «Αναίρεση» ξαναγράφεται */
export async function drop(v) {
  const { id, ge, gn, go, gt, d, t1 } = v, c = cal(); if (!ge) return;
  try {
    if (!c) throw new TypeError('-');
    const e = (await X.readCal(c, d, addDays(d, 1))).find((x) => x.id === ge);
    if (e && gn) await X.del(e);
    else if (e && go && `${ms(e.a)}|${ms(e.b)}` === gt) {
      const [a, b, ad] = JSON.parse(go); await X.save(e, { cal: c, s: e.s, l: e.l, n: e.n, ad, a, b });
      if (!ad && ms(a) <= Date.now()) await sayNo(idOf(iso(new Date(a)), hm(a)));
    } else if (e) await sayNo(idOf(d, t1));
    await store.put(S.SP, id, { ge: null, gt: null, gn: null, go: null });
  } catch (_) { await sayNo(idOf(d, t1)); }
}
/** φορές και, αν δοθεί, το έξοδό τους, σε μία διαγραφή: μία «Αναίρεση» τα φέρνει όλα πίσω */
export async function remove(list, p = null) {
  const l = list.map((v) => ({ ...v }));
  await store.batch(async () => { for (const v of l) await store.del(S.SP, v.id); if (p) await store.del(p._sp, p.id); }, p ? `${p.desc || S.TITLE} · ${eur(p.a)} · έξοδο και ώρες` : null);
  for (const v of l) await drop(v);
}

// ---- ο χρόνος από το ημερολόγιο ----
/** ως πόσες ώρες μετά την αρχή του γεγονότος ξεκινάει ακόμα μόνος του */
export const LATE = 16 * H;
const noRec = () => store.records('pref', [S.SP]).find((r) => r.id === NO);
const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const idOf = (d, t) => `svc-${d}-${t.replace(':', '')}`;
const ours = (e, c) => e.cal === c && !e.ad && !e.bt && !X.isX(e) && S.named(X.title(e));
/** γεγονότα με το όνομα που δεν έχουν γίνει ώρες εδώ, από τις τελευταίες 14 μέρες και μετά: [{d, t1, t2, a, b, id: της φοράς, ge}] */
export function plans(days = 21, now = Date.now()) {
  const c = cal(); if (!c || !S.conf()) return []; const t = today(), no = new Set(noRec()?.keys || []), old = new Set(S.olds().map((p) => p.d)), dead = new Set(gone().map((v) => `${v.ge}|${v.gt}`));
  const vs = S.visits().map((v) => [ms(`${v.d}T${v.t1}`), v.t2 ? span(v)[1] : now, v.ge]);
  return X.inRange(addDays(t, -14), addDays(t, days), true).filter((e) => ours(e, c)).map((e) => { const a = ms(e.a), b = ms(e.b), d = iso(new Date(a)); return { a, b, d, t1: hm(a), t2: hm(b), id: idOf(d, hm(a)), ge: e.id }; })
    .filter((x) => !no.has(x.id) && !dead.has(`${x.ge}|${x.a}|${x.b}`) && !store.anyRecord(S.SP, x.id) && !(x.b < now && old.has(x.d)) && !vs.some(([s, f]) => s < x.b && f > x.a - 2 * H)).sort((x, y) => x.a - y.a);
}
export const next = () => plans().find((x) => x.a > Date.now() - LATE) || null;
/** ήταν στο ημερολόγιο, αλλά η εφαρμογή δεν άνοιξε τότε: δεν ξέρουμε αν ήρθε */
export const missed = () => plans(0).filter((x) => x.a <= Date.now() - LATE);
/** σταθερός κωδικός: από δύο συσκευές, ή από widget και εφαρμογή, γίνεται μία φορά */
const begin = (d, t1, ge = null) => (S.openVisits().length || !S.conf() || store.anyRecord(S.SP, idOf(d, t1)) ? null : store.put(S.SP, idOf(d, t1), { type: 'sv', d, t1, t2: null, rate: S.conf().rate, ge, au: t1 }));
/** «Έφυγε» από το widget, πριν προλάβει η εφαρμογή να ξεκινήσει τον χρόνο */
export const ensure = async (id) => { const m = /^svc-(\d{4}-\d\d-\d\d)-(\d\d)(\d\d)$/.exec(id); if (m && m[1] <= today()) await begin(m[1], `${m[2]}:${m[3]}`); };
export const past = (x) => store.put(S.SP, x.id, { type: 'sv', d: x.d, t1: x.t1, t2: x.t2, rate: S.conf().rate, ge: x.ge });
export const sayNo = async (id) => (noRec()?.keys || []).includes(id) ? null : store.put(S.SP, NO, { type: 'pref', keys: [...(noRec()?.keys || []), id].slice(-100) });

let wait = 0, checking = false;
/** κάθε λίγα δευτερόλεπτα όσο η εφαρμογή είναι ανοιχτή. Πριν ξεκινήσει ή όσο τρέχει, ξαναδιαβάζει το ημερολόγιο (το πολύ κάθε 2΄): μπορεί να άλλαξε από αλλού */
export async function auto() {
  const c = cal(); if (!c || checking || Date.now() < wait) return;
  const now = Date.now(), run = S.openVisits().find((v) => v.au && v.ge && v.t1 === v.au), due = S.openVisits().length ? null : plans(0).filter((x) => x.a <= now && x.a > now - LATE).pop();
  if (!run && !due) return;
  checking = true; wait = now + 2 * 60000;
  try {
    const d = (run || due).d, t1 = (run || due).t1, ge = (run || due).ge; let l = null;
    try { l = await X.readCal(c, d, addDays(d, 1)); } catch (x) { if (!(x instanceof TypeError)) throw x; }      // χωρίς ίντερνετ: ό,τι ξέρει η συσκευή
    const there = !l || l.some((e) => e.id === ge && ours(e, c) && iso(new Date(e.a)) === d && hm(e.a) === t1);
    if (there) { if (due) await begin(d, t1, ge); return; }
    const v = run && S.openVisits().find((x) => x.id === run.id); if (v && v.t1 === v.au) await store.del(S.SP, v.id, { quiet: true });      // σβήστηκε ή άλλαξε ώρα: αν έχει νέα ώρα, ξεκινάει από εκείνη
    await X.fetchRange(d, addDays(today(), 7)); wait = 0;
  } catch (_) { /* ξανά σε 2΄ */ } finally { checking = false; }
}
/** από το παρασκήνιο: φρέσκο ημερολόγιο, ο χρόνος, και ό,τι δεν γράφτηκε ακόμα εκεί */
export async function bg() { if (!cal() || !S.conf()) return; await X.fetchRange(today(), addDays(today(), 7)).catch(() => {}); await auto(); await push(); }
/** για το widget: η επόμενη φορά, ώστε να δείξει τον χρόνο στην ώρα του και με κλειστή εφαρμογή */
export const widget = () => { const x = S.openVisits().length ? null : next(); return x ? { next: { at: x.a, until: x.a + LATE, from: x.t1, hout: signLink(`#/sitter/out/${x.id}`) } } : {}; };
