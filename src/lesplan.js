// 🗓 Πρόγραμμα μαθητών από το ημερολόγιο: επαναλαμβανόμενο συμβάν ενός μαθητή = το εβδομαδιαίο του πρόγραμμα.
// Εδώ βγαίνει μόνο ΤΙ πρέπει να αλλάξει (καθαρός υπολογισμός)· το διάβασμα και το γράψιμο είναι στο gcal.js (syncPlan).
// Ποτέ δεν αλλάζει μέρα πριν από σήμερα: τα μαθήματα που έγιναν και τα υπόλοιπα μένουν όπως είναι.
import * as L from './lessons.js';
import { today, addDays } from './util.js';

const MIN = 3;                       // τόσες φορές για να θεωρηθεί πρόγραμμα, και τόσες εβδομάδες χωρίς συμβάν για να σταματήσει
const endOf = (s) => s.to || L.yEnd(L.yearOf(s.from));
const max = (a, b) => (a > b ? a : b), min = (a, b) => (a < b ? a : b);
const val = (e) => `${L.startsOf(e.time)[0]}|${Math.round(e.h * 60)}`;
/** οι ημερομηνίες μιας μέρας της εβδομάδας από a ως b, χωρίς τις αργίες (εκτός αν has(d)) */
function weeks(w, a, b, has = () => false) {
  const out = []; for (let d = addDays(a, (w - L.wdOf(a) + 7) % 7); d <= b; d = addDays(d, 7)) if (has(d) || L.holidayOn(d)?.kind !== 'αργία') out.push(d); return out;
}
const fort = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5) % 14 === 0;      // απέχουν ζυγές εβδομάδες
/** κάθε δεύτερη εβδομάδα; Επιστρέφει μια μέρα της σειράς, ή null. Ένα που μετακινήθηκε στην ενδιάμεση εβδομάδα δεν το χαλάει */
function biweekly(ds) {
  if (ds.length < MIN) return null; const a = ds.filter((d) => fort(d, ds[0])), b = ds.filter((d) => !fort(d, ds[0])), [on, off] = a.length >= b.length ? [a, b] : [b, a];
  const span = Math.round((Date.parse(ds[ds.length - 1]) - Date.parse(ds[0])) / 6048e5) + 1;
  return on.length >= MIN && (!off.length || (off.length === 1 && ds.length / span < 0.65)) ? on[0] : null;
}
/** η σταθερή ώρα: όσες φορές στο τέλος είναι ίδιες (εκεί το επαναλαμβανόμενο είναι απείραχτο), αλλιώς η πιο συχνή. Επιστρέφει {e, c}: συμβάν-δείγμα και από ποια μέρα ισχύει */
function steady(live) {
  const v = live.map(val), end = v.slice(-MIN); let b = end.every((x) => x === end[0]) ? end[0] : null;
  if (!b) { const n = {}; for (const x of v) n[x] = (n[x] || 0) + 1; b = [...v].reverse().sort((x, y) => n[y] - n[x])[0]; }
  const i = v.findIndex((x, k) => x === b && v.slice(k).filter((y) => y === b).length * 2 >= v.length - k);
  return { e: live[i], c: live[i].d };
}

/** ev: [{stu, d, h, time, x: ακυρωμένο, r: επαναλαμβανόμενο}] από λίγο πριν ως το to · busy(stu): δικές σου αλλαγές που δεν γράφτηκαν ακόμα · wait(stu, d): μέρα που δεν μπήκε ακόμα στο ημερολόγιο
 *  → [{stu, wd, kind: 'new'|'change'|'stop', c, time, h, was, ops: [{id, set}|{id, del}], clean: {from, to}}] */
export function planOps(ev, to, busy = () => false, wait = () => false) {
  const t = today(), out = [];
  for (const st of L.students()) {
    const mine = ev.filter((e) => e.stu === st.id); if (!mine.length || busy(st.id)) continue;
    for (const Y of new Set([L.yearOf(t), L.yearOf(to)])) for (let w = 1; w <= 7; w++) {
      const lo = max(max(t, L.yStart(Y)), st.start || ''), hi = min(min(to, L.yEnd(Y)), st.end || '9999'); if (lo > hi) continue;
      const all = mine.filter((e) => L.wdOf(e.d) === w && e.d >= L.yStart(Y) && e.d <= hi).sort((a, b) => (a.d < b.d ? -1 : 1));
      const fut = all.filter((e) => e.d >= lo), act = L.slots(st.id).filter((s) => s.wd === w && endOf(s) >= lo && s.from <= L.yEnd(Y)).sort((a, b) => (a.from < b.from ? -1 : 1));
      if (fut.filter((e) => !e.x).some((e, i, l) => i && l[i - 1].d === e.d)) continue;      // δύο μαθήματα την ίδια μέρα: το αφήνει στον έλεγχο της κάθε μέρας
      const keep = act[act.length - 1], bi = biweekly(fut.filter((e) => e.r).map((e) => e.d)), nw = bi ? 2 : null;
      const mineWk = (d) => (bi ? fort(d, bi) : fut.filter((e) => e.r).length >= MIN || !keep || L.onWeek(keep, d));      // εβδομάδα που περιμένουμε μάθημα
      const live = fut.filter((e) => e.r && !e.x && (!bi || fort(e.d, bi)));
      const last = all[all.length - 1], y1 = addDays(t, -1);
      // σταμάτησε: μετά το τελευταίο επαναλαμβανόμενο έχει τουλάχιστον 3 εβδομάδες (χωρίς αργίες) χωρίς τίποτα
      const ended = (last ? last.r : mine.some((e) => e.r && !e.x && e.d >= lo)) && weeks(w, max(last ? addDays(last.d, 1) : lo, lo), hi).filter((d) => mineWk(d) && !wait(st.id, d)).length >= MIN;
      const stop = ended ? max(last?.d || '', y1) : null;
      const has = new Set(fut.map((e) => e.d)), rec = fut.filter((e) => e.r).length;
      const weekly = live.length >= MIN && (bi || rec / weeks(w, live[0].d, live[live.length - 1].d, (d) => has.has(d)).length > 0.6);
      const push = (kind, x, ops) => { if (ops.length) out.push({ stu: st.id, wd: w, kind, ops, ...x }); };
      if (!weekly) {
        if (stop && act.length) push('stop', { c: stop, was: { time: act[act.length - 1].time || '' } }, act.flatMap((s) => (s.from > stop ? [{ id: s.id, del: true }] : endOf(s) > stop ? [{ id: s.id, set: { to: stop } }] : [])));
        continue;
      }
      const { e, c } = steady(live), du = L.priceAt(st, c).dur, h = du && Math.abs(du - e.h) < 1 / 60 + 1e-9 ? du : e.h;
      const end = stop || L.yEnd(Y), ops = [], id = `sc:${st.id}:${w}:${c}`;
      const same = keep && (keep.nw === 2 ? 2 : null) === nw && (!bi || L.onWeek(keep, c)) && Math.abs((keep.h || st.dur || 1) - e.h) < 1 / 60 + 1e-9 && L.startsOf(keep.time)[0] === L.startsOf(e.time)[0];
      const set = { type: 'sched', stu: st.id, wd: w, h, time: e.time, nw, from: c, to: end };
      // όσα προγράμματα της ίδιας μέρας πέφτουν πάνω στο νέο (π.χ. δύο συσκευές) τελειώνουν πριν από αυτό
      const from = keep && same && keep.from <= c && endOf(keep) >= c ? keep.from : c;
      for (const s of act.slice(0, -1)) { const cut = max(addDays(from, -1), y1); if (s.from > cut) ops.push({ id: s.id, del: true }); else if (endOf(s) > cut) ops.push({ id: s.id, set: { to: cut } }); }
      if (!keep || endOf(keep) < c) ops.push({ id, set });
      else if (same) {
        const f = {}; if (keep.from > c) f.from = c;
        if (stop ? endOf(keep) !== stop : live.filter((x) => x.d > endOf(keep)).length > 1) f.to = end;
        if (Object.keys(f).length) ops.push({ id: keep.id, set: f });
      } else if (keep.from >= c) ops.push({ id: keep.id, set });
      else ops.push({ id: keep.id, set: { to: addDays(c, -1) } }, { id, set });
      push(keep ? (same && stop ? 'stop' : 'change') : 'new', { c: same && stop ? stop : c, time: e.time, h, nw, was: keep ? { time: keep.time || '', h: keep.h || st.dur || 1 } : null, clean: { from: c, to: end, nw, wd: w } }, ops);
    }
  }
  return out;
}
