// Lessons engine — same rules as the lessons Excel:
// weekly schedule → lessons (not on «αργία» days) · per-day overrides (extra / cancelled / other hours)
// value = hours × price per hour · balance = opening + lessons up to today − payments.
import { PA, spaceId } from './who.js';
import { records, state, typeVersion } from './store.js';
import { today, addDays, parseISO, iso, pad, eur } from './util.js';

export const LSP = spaceId(PA);              // private space of Α
export const hasLessons = () => state.user === PA && !!state.data[LSP];
export const DAYNAMES = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];

// ---- school year: 16 June Y → 15 June Y+1 (winter schedule from 1 September) ----
export const yearOf = (d) => { const y = Number(d.slice(0, 4)); return d.slice(5) >= '06-16' ? y : y - 1; };
export const yStart = (Y) => `${Y}-06-16`;
export const yEnd = (Y) => `${Y + 1}-06-15`;
export const winter = (Y) => `${Y}-09-01`;
export const yLabel = (Y) => `${Y}–${String(Y + 1).slice(2)}`;
/** the 13 month keys of a school year (June … June) */
export const yMonths = (Y) => Array.from({ length: 13 }, (_, i) => { const d = new Date(Y, 5 + i, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
const wd = (d) => { const x = parseISO(d).getDay(); return x === 0 ? 7 : x; };   // 1 = Monday … 7 = Sunday
export const wdOf = wd;
export const eom = (m) => { const [y, mo] = m.split('-').map(Number); return `${m}-${pad(new Date(y, mo, 0).getDate())}`; };
export const isoWeekStart = (d) => addDays(d, 1 - wd(d));

/** Orthodox Easter (same formula as the Excel) */
export function easter(y) {
  const a = (19 * (y % 19) + 15) % 30, b = (2 * (y % 4) + 4 * (y % 7) - a + 34) % 7;
  const m = Math.floor((a + b + 114) / 31), d = ((a + b + 114) % 31) + 1;
  return addDays(`${y}-${pad(m)}-${pad(d)}`, 13);
}
const workdayBefore = (d) => { let x = addDays(d, -1); while (wd(x) > 5) x = addDays(x, -1); return x; };
/** automatic holidays of a school year: kind «αργία» (no lessons), «γιορτή», «ειδική» (only shown) */
export function autoHolidays(Y) {
  const e0 = easter(Y), e1 = easter(Y + 1), Z = Y + 1;
  const agiasmos = (() => { const d = `${Y}-09-11`; return wd(d) === 6 ? addDays(d, 2) : wd(d) === 7 ? addDays(d, 1) : d; })();
  const trion = wd(`${Z}-01-30`) > 5 ? workdayBefore(`${Z}-01-30`) : `${Z}-01-30`;
  return [
    [addDays(e0, 50), null, 'Αγίου Πνεύματος', 'αργία'], [`${Y}-08-15`, null, 'Δεκαπενταύγουστος', 'αργία'],
    [agiasmos, null, 'Αγιασμός', 'γιορτή'], [workdayBefore(`${Y}-10-28`), null, 'Γιορτή 28ης Οκτωβρίου', 'γιορτή'],
    [`${Y}-10-28`, null, '28η Οκτωβρίου', 'αργία'], [`${Y}-11-17`, null, 'Πολυτεχνείο', 'αργία'],
    [`${Y}-12-24`, `${Z}-01-07`, 'Διακοπές Χριστουγέννων', 'αργία'], [trion, null, 'Τριών Ιεραρχών (σχολική γιορτή)', 'γιορτή'],
    [`${Z}-01-30`, null, 'Τριών Ιεραρχών', 'αργία'], [addDays(e1, -59), null, 'Τσικνοπέμπτη', 'ειδική'],
    [addDays(e1, -48), null, 'Καθαρά Δευτέρα', 'αργία'], [workdayBefore(`${Z}-03-25`), null, 'Γιορτή 25ης Μαρτίου', 'γιορτή'],
    [`${Z}-03-25`, null, '25η Μαρτίου', 'αργία'], [addDays(e1, -6), addDays(e1, 7), 'Διακοπές Πάσχα', 'αργία'],
    [`${Z}-05-01`, null, 'Πρωτομαγιά', 'αργία'], [addDays(e1, 50), null, 'Αγίου Πνεύματος', 'αργία'],
  ].map(([from, to, name, kind]) => ({ id: `auto:${Y}:${name}:${from}`, from, to: to || from, name, kind, auto: true }));
}
/** all holidays of a school year: automatic (unless switched off) + own */
export function holidays(Y) {
  const off = new Set(records('holoff', [LSP]).map((r) => r.key));
  const own = records('hol', [LSP]).filter((h) => h.from <= yEnd(Y) && (h.to || h.from) >= yStart(Y)).map((h) => ({ ...h, to: h.to || h.from }));
  return autoHolidays(Y).map((h) => ({ ...h, off: off.has(`${h.name}:${h.from}`) })).concat(own).sort((a, b) => (a.from < b.from ? -1 : 1));
}
/** οι ώρες έναρξης ενός μαθήματος: «17:00–18:00» → ['17:00'] · δύο την ίδια μέρα «17:00–18:00 · 19:00–20:00» → ['17:00', '19:00'] */
export const startsOf = (time) => String(time || '').split('·').map((x) => { const m = x.match(/(\d{1,2})[:.](\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; }).filter(Boolean);
/** ώρες δύο μαθημάτων της ίδιας μέρας σε μία γραμμή, με τη σειρά τους */
export const joinTimes = (...ts) => ts.flatMap((t) => String(t || '').split('·')).map((x) => x.trim()).filter(Boolean).sort((a, b) => ((startsOf(a)[0] || '') < (startsOf(b)[0] || '') ? -1 : 1)).join(' · ');
/** λήξη σε λεπτά της ημέρας (δύο μαθήματα: η λήξη του τελευταίου)· null χωρίς ώρα */
const endMin = (l) => {
  const p = String(l.time || '').split('·'); const s = startsOf(l.time); if (!s.length) return null;
  const min = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  if (p.length > 1) { const e = p[p.length - 1].match(/[–-]\s*(\d{1,2})[:.](\d{2})/); if (e) return min(`${e[1].padStart(2, '0')}:${e[2]}`); }
  return min(s[0]) + (l.h || 1) * 60;
};
const RANK = { 'αργία': 3, 'γιορτή': 2, 'ειδική': 1 };

/** πρώτη μέρα ενός προγράμματος από την a και μετά. sl.nw = 2: κάθε δεύτερη εβδομάδα, μετρώντας από το πρώτο του μάθημα (sl.from) */
const slotDay = (sl, a) => addDays(a, (sl.wd - wd(a) + 7) % 7);
/** η d πέφτει σε εβδομάδα αυτού του προγράμματος; (πάντα ναι όταν είναι κάθε εβδομάδα) */
export const onWeek = (sl, d) => sl.nw !== 2 || Math.round((Date.parse(d) - Date.parse(slotDay(sl, sl.from))) / 864e5) % 14 === 0;
/** «κάθε δεύτερη εβδομάδα» όπου γράφεται το πρόγραμμα */
export const everyTxt = (sl) => (sl.nw === 2 ? 'κάθε δεύτερη εβδομάδα' : '');

// ---- cached computation (rebuilt when the data changes) ----
let cache = { v: -1 }, pays0 = '', at = -1, day = '';
function build() {
  if (at === state.version && day === today()) return cache;
  // το πρόγραμμα και τα μαθήματα ξαναβγαίνουν μόνο όταν αλλάξουν τα ίδια· μια νέα κίνηση αλλάζει μόνο τις πληρωμές
  const v0 = `${typeVersion('student', 'sched', 'lx', 'hol', 'holoff')}|${today()}`, p0 = typeVersion('tx', 'lpay');
  if (cache.v !== v0) { cache = plan(v0); pays0 = ''; }
  if (pays0 !== p0) { pays0 = p0; const { byId } = cache; cache.pays = records('tx', [LSP]).filter((r) => r.stu && byId.has(r.stu)).concat(records('lpay', [LSP]).filter((r) => byId.has(r.stu))); cache.payBy = group(cache.pays); }
  at = state.version; day = today(); return cache;
}
const group = (l) => { const m = new Map(); for (const x of l) (m.get(x.stu) || m.set(x.stu, []).get(x.stu)).push(x); return m; };
function plan(v0) {
  const all = records('student', [LSP]).sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const byId = new Map(all.map((s) => [s.id, s]));
  const students = all.filter((s) => !s.archived);               // archived = old school years (from the old Excel files)
  const archive = all.filter((s) => s.archived);
  const slots = records('sched', [LSP]).filter((s) => byId.has(s.stu));
  const lx = records('lx', [LSP]).filter((x) => byId.has(x.stu));
  // holidays for every school year that has a slot or a lesson
  const years = new Set([yearOf(today())]);
  for (const s of slots) { years.add(yearOf(s.from)); if (s.to) years.add(yearOf(s.to)); }
  for (const x of lx) years.add(yearOf(x.d));
  const hol = new Map();                                   // date -> {name, kind}
  for (const Y of years) for (const h of holidays(Y)) {
    if (h.off) continue;
    for (let d = h.from; d <= h.to; d = addDays(d, 1)) { const cur = hol.get(d); if (!cur || RANK[h.kind] > RANK[cur.kind]) hol.set(d, h); }
  }
  // scheduled lessons
  const L = new Map();                                     // `${stu}|${d}` -> lesson
  const skip = new Map();                                  // μαθήματα του προγράμματος που «πέφτουν» σε αργία (διακοπές): αν μπει μάθημα εκείνη τη μέρα είναι κανονικό, κοντά της = μεταφορά
  for (const sl of slots) {
    const st = byId.get(sl.stu);
    let from = sl.from || yStart(yearOf(today())); if (st.start && st.start > from) from = st.start;
    let to = sl.to || yEnd(yearOf(sl.from || today())); if (st.end && st.end < to) to = st.end;
    for (let d = slotDay(sl, sl.from || from); d <= to; d = addDays(d, sl.nw === 2 ? 14 : 7)) {
      if (d < from) continue;
      const key = `${sl.stu}|${d}`; const cur = L.get(key);
      const h = sl.h || st.dur || 1;
      if (hol.get(d)?.kind === 'αργία') { const k0 = skip.get(key); if (k0) k0.h += h; else skip.set(key, { stu: sl.stu, d, h, time: sl.time || '' }); continue; }
      if (cur && sl.time && (String(sl.id).startsWith('sc:') || String(cur.slot).startsWith('sc:')) && startsOf(cur.time).includes(startsOf(sl.time)[0])) continue;      // ίδια μέρα και ώρα δύο φορές στο πρόγραμμα (π.χ. το έβαλαν δύο συσκευές) = ένα μάθημα
      if (cur) { cur.h += h; cur.sched += h; cur.time = joinTimes(cur.time, sl.time); } else L.set(key, { stu: sl.stu, d, h, sched: h, time: sl.time || '', slot: sl.id });
    }
  }
  for (const x of lx) {
    const key = `${x.stu}|${x.d}`; const cur = L.get(key);
    if (cur) { cur.oh = cur.h; cur.otime = cur.time; cur.h = x.h || 0; cur.ov = x.id; if (x.time) cur.time = x.time; if (x.v != null) cur.fv = x.v; if (x.mv) cur.mv = x.mv; if (x.mvTo) cur.mvTo = x.mvTo; }
    else { const sk = skip.get(key); L.set(key, { stu: x.stu, d: x.d, h: x.h || 0, sched: sk ? sk.h : 0, time: x.time || '', ov: x.id, fv: x.v, mv: x.mv || null, ...(sk ? { onHol: 1 } : {}) }); }
  }
  const cancelled = [];                                          // προγραμματισμένα που ακυρώθηκαν (για το «δεν θα γίνει»)
  for (const [k, l] of L) if (!(l.h > 0)) { if (l.sched && !l.onHol) cancelled.push({ stu: l.stu, d: l.d, time: l.otime || l.time, h: 0, sched: l.oh || l.sched, ov: l.ov, v: 0, cancelled: 1, mvTo: l.mvTo || null }); L.delete(k); }
  // μεταφορά: έκτακτο μάθημα + ακυρωμένο μάθημα του προγράμματος του ίδιου μαθητή, ως 7 μέρες απόσταση → «μεταφέρθηκε», όχι έκτακτο
  const used = new Set(cancelled.filter((c) => c.mvTo).map((c) => `${c.stu}|${c.d}`));
  for (const l of L.values()) {
    if (l.sched || !(l.h > 0) || l.mv) continue;
    const near = cancelled.filter((c) => c.stu === l.stu && !c.mvTo && !used.has(`${c.stu}|${c.d}`) && Math.abs(Date.parse(c.d) - Date.parse(l.d)) <= 7 * 864e5)
      .sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(l.d)) - Math.abs(Date.parse(b.d) - Date.parse(l.d)))[0];
    if (near) { l.mv = near.d; near.mvTo = l.d; used.add(`${near.stu}|${near.d}`); continue; }
    // ή μάθημα του προγράμματος που έπεφτε σε διακοπές/αργία (π.χ. Πέμ 24/12 → έγινε Τετ 23/12): μεταφορά, όχι έκτακτο
    const hs = [...skip.values()].filter((c) => c.stu === l.stu && !L.has(`${c.stu}|${c.d}`) && !used.has(`${c.stu}|${c.d}`) && Math.abs(Date.parse(c.d) - Date.parse(l.d)) <= 7 * 864e5)
      .sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(l.d)) - Math.abs(Date.parse(b.d) - Date.parse(l.d)))[0];
    if (hs) { l.mv = hs.d; l.mvHol = 1; used.add(`${hs.stu}|${hs.d}`); }
  }
  const lessons = [...L.values()].map((l) => ({ ...l, v: l.fv != null ? l.fv : valueOf(byId.get(l.stu), l.d, l.h) }))
    .sort((a, b) => (a.d === b.d ? (a.time < b.time ? -1 : 1) : a.d < b.d ? -1 : 1));
  return { v: v0, students, archive, byId, slots, lx, hol, lessons, by: group(lessons), pays: [], payBy: new Map(), cancelled, labels: null };
}
export const students = () => build().students;
export const archive = () => build().archive;
const firstName = (s) => (s.full || s.name || '').trim().split(/\s+/)[0];
/** how a student is shown: first name; full name only when two active students share it */
/** διαδικτυακό μάθημα εκείνη τη μέρα (record «lonl», id lo:stu:d) */
export const online = (stu, d) => records('lonl', [LSP]).some((r) => r.stu === stu && r.d === d && r.on);
export function label(s) {
  if (!s) return '';
  const c = build();
  if (!c.labels) {
    c.labels = new Map(); const act = c.students.filter((x) => isActive(x));
    for (const x of c.students) {
      const f = firstName(x);
      const dup = isActive(x) && act.some((y) => y.id !== x.id && firstName(y) === f);
      c.labels.set(x.id, dup ? (x.full || x.name) : f);
    }
  }
  return c.labels.get(s.id) || firstName(s);
}
export const student = (id) => build().byId.get(id);
export const slots = (stu) => build().slots.filter((s) => !stu || s.stu === stu);
export const holidayOn = (d) => build().hol.get(d);
/** lessons (only those with hours > 0 unless all=true) */
export function lessons({ stu, from = '0000', to = '9999', all = false } = {}) {
  const c = build(); return (stu ? c.by.get(stu) || [] : c.lessons).filter((l) => l.d >= from && l.d <= to && (all || l.h > 0));
}
/** μαθήματα του προγράμματος που ακυρώθηκαν (για να φαίνονται διαγραμμένα στην εβδομάδα) */
export const cancelledIn = (from, to) => build().cancelled.filter((c) => c.d >= from && c.d <= to && cache.byId.get(c.stu));
export function payments(stu) {
  const c = build(); return (stu ? c.payBy.get(stu) || [] : c.pays).slice().sort((a, b) => (a.d < b.d ? 1 : -1));
}

/** πληρωμή με ίδιο ποσό την ίδια μέρα για τον ίδιο μαθητή (έλεγχος πριν την καταχώριση — να μη μπει κατά λάθος δύο φορές) */
export const samePay = (stu, a, d, exceptId = null) => build().pays.find((p) => p.stu === stu && p.d === d && Math.abs((p.a || 0) - a) < 0.005 && p.id !== exceptId) || null;
/** πιθανές διπλές πληρωμές (ίδιος μαθητής, ποσό, μέρα), εκτός από όσες σημειώθηκαν «είναι σωστές» (dupok) → [[p, p, …], …] */
export function dupPays() {
  const by = new Map(); const c = build(); const from = addDays(today(), -60);
  // μόνο πρόσφατες πληρωμές που μπήκαν από την εφαρμογή (tx), όχι το παλιό ιστορικό (lpay / αρχειοθετημένοι μαθητές, όλα με ημερομηνία 30/06)
  for (const p of c.pays) { if (p.dupok || !(p.a > 0) || p.type !== 'tx' || !p.d || p.d < from || c.byId.get(p.stu)?.archived) continue; const k = `${p.stu}|${p.d}|${Math.round(p.a * 100)}`; (by.get(k) || by.set(k, []).get(k)).push(p); }
  return [...by.values()].filter((l) => l.length > 1).sort((x, y) => (x[0].d < y[0].d ? 1 : -1));
}

/** price per hour at a date (price / duration; later price changes in «rates») */
export function rateAt(st, d) {
  if (!st) return 0;
  let price = st.price, dur = st.dur;
  for (const r of st.rates || []) if (r.from <= d) { price = r.price; dur = r.dur; }
  return price && dur ? price / dur : 0;
}
/** αξία μαθήματος: αν κρατάει όσο το κανονικό (±1΄) → ακριβώς η τιμή του μαθήματος· αλλιώς αναλογικά, στρογγυλεμένο στο λεπτό του ευρώ.
 *  (π.χ. 40 € για 1:20 → 40,00 και όχι 39,90 από στρογγυλέματα των ωρών) */
export function valueOf(st, d, h) {
  if (!st || !h) return 0; const { price, dur } = priceAt(st, d); if (!price || !dur) return 0;
  if (Math.abs(h - dur) < 1 / 60 + 1e-9) return price;
  return Math.round(price * (h / dur) * 100) / 100;
}
export const priceAt = (st, d = today()) => { let p = st.price, du = st.dur; for (const r of st.rates || []) if (r.from <= d) { p = r.price; du = r.dur; } return { price: p, dur: du }; };
/** φόρμα μαθητή: άλλαξε η τιμή ή η διάρκεια; Συγκρίνει ό,τι έγραψε με ό,τι ΕΔΕΙΧΝΕ η φόρμα (was), όχι με την αποθηκευμένη τιμή: το «1:20» διαβάζεται 1,33 και αποθηκευμένο 1,3333 θα έμοιαζε με αλλαγή.
 *  Ό,τι δεν άλλαξε κρατάει την ακριβή αποθηκευμένη τιμή του. null = καμία αλλαγή */
export function rateChange(pr, was, now) {
  const p = !pr.price || now.price !== was.price, d = !pr.dur || now.dur !== was.dur;
  return p || d ? { price: p ? now.price : pr.price, dur: d ? now.dur : pr.dur } : null;
}
/** σειρά της λίστας στην αρχική των Μαθημάτων: πρώτα όποιος έχει υπόλοιπο, τα μεγαλύτερα χρέη πάνω, μετά αλφαβητικά */
export const byDebt = (a, b) => (Math.abs(b.bal) > 0.005) - (Math.abs(a.bal) > 0.005) || b.bal - a.bal || a.s.name.localeCompare(b.s.name, 'el');
/** οι μαθητές που περνάνε με ◀ ▶ και σύρσιμο (ids): μόνο οι ενεργοί, με τη σειρά της αρχικής των Μαθημάτων. Από κάποιον που σταμάτησε (ακόμα κι αν χρωστάει) ή παλιά χρονιά: κανείς */
export function peers(id) {
  const act = students().filter((s) => isActive(s)); if (!act.some((s) => s.id === id)) return [];
  return act.map((s) => ({ s, bal: balance(s.id) })).sort(byDebt).map((x) => x.s.id);
}
/** «now» student: not stopped, and has a lesson in the last 45 / next 60 days or a running schedule (no yearly bookkeeping) */
export function isActive(st, d = today()) {
  if (st.end && st.end < d) return false;
  if (st.start && st.start > d && st.start > addDays(d, 60)) return false;
  if (st.start && st.start >= addDays(d, -45)) return true;
  if (slots(st.id).some((s) => !s.to || s.to >= d)) return true;
  return lessons({ stu: st.id, from: addDays(d, -45), to: addDays(d, 60) }).length > 0;
}

/** balance of a student: + he owes, − paid in advance */
/** a lesson counts (value, «χρωστάει», «✓ έγινε») once it has started: earlier days, or today after its start time */
export function started(l, now = new Date()) {
  const t = today(); if (l.d < t) return true; if (l.d > t) return false;
  const m = String(l.time || '').match(/(\d{1,2})[:.](\d{2})/); if (!m) return true;
  return Number(m[1]) * 60 + Number(m[2]) <= now.getHours() * 60 + now.getMinutes();
}
/** χρέος (+) ή προπληρωμή (−)· all: μετρά και όσα μαθήματα ως εκείνη τη μέρα δεν έχουν γίνει ακόμα («μετά το μάθημα») */
export function balance(stu, asOf = today(), all = false) {
  const st = student(stu); if (!st) return 0;
  const t = today();
  const done = lessons({ stu, to: asOf }).filter((l) => all || l.d < t || (l.d === t && started(l))).reduce((s, l) => s + l.v, 0);
  const paid = payments(stu).reduce((s, p) => s + (p.a || 0), 0);
  return (st.open || 0) + done - paid;
}
export function summary(stu) {
  const st = student(stu); const t = today();
  const bal = balance(stu); const rate = rateAt(st, t);
  const p = payments(stu);
  const next = lessons({ stu, from: addDays(t, 1) })[0];
  return { bal, rate, unpaidH: rate && bal > 0.005 ? bal / rate : 0, lastPay: p[0] || null, next };
}

/** index 0..12 of a date inside school year Y (June start … June end), or -1 */
export function monthIdx(Y, d) {
  if (d < yStart(Y) || d > yEnd(Y)) return -1;
  return (Number(d.slice(0, 4)) - Y) * 12 + Number(d.slice(5, 7)) - 6;
}
/** month totals of a school year: lessons value (with planned), received, salaries, extras */
export function yearStats(Y) {
  const months = yMonths(Y); const t = today();
  const out = months.map((m) => ({ m, les: 0, lesDone: 0, hours: 0, recv: 0, sal: 0, salGot: 0, salExp: 0, extra: 0, total: 0 }));
  const weeks = new Set();
  for (const l of lessons({ from: yStart(Y), to: yEnd(Y) })) {
    const r = out[monthIdx(Y, l.d)];
    r.les += l.v; r.hours += l.h; if (started(l)) r.lesDone += l.v;
    weeks.add(isoWeekStart(l.d));
  }
  // salaries: what you received, in the month it concerns (md); June salary belongs to the end of the year
  const sIdx = (d) => { const i = (Number(d.slice(0, 4)) - Y) * 12 + Number(d.slice(5, 7)) - 6; return i >= 1 && i <= 12 ? i : -1; };
  for (const tx of records('tx', [LSP])) {
    if (tx.kind !== 'Έσοδο') continue;
    if (tx.cat === 'Ιδιαίτερα') { const i = monthIdx(Y, tx.md || tx.d); if (i >= 0) out[i].recv += tx.a || 0; }
    else if (tx.cat === 'Μισθός') { const i = sIdx(tx.md || tx.d); if (i >= 0) { if (tx.extra) out[i].extra += tx.a || 0; else out[i].salGot += tx.a || 0; } }
  }
  // expected salaries
  for (const s of records('sal', [LSP])) { const i = sIdx(`${s.m}-01`); if (i >= 0) out[i].salExp += s.a || 0; }
  for (const r of out) {
    const ended = eom(r.m) < t;
    // ο αναμενόμενος μένει (και μετράει στις προβλέψεις) μέχρι να καταχωρίσεις τον μισθό εκείνου του μήνα — και αφού τελειώσει ο μήνας
    r.salPend = r.salExp > r.salGot + 0.5;
    r.sal = Math.max(r.salGot, r.salExp); r.salEst = r.salPend; r.salLate = ended && r.salPend;
  }
  for (const r of out) r.total = r.les + r.sal + r.extra;
  // old years (before the app): the monthly totals of the Excel history are the official ones
  const lh = records('lhist', [LSP]).find((h) => h.y === Y); let excel = false;
  if (lh && !students().some((s) => s.start && yearOf(s.start) <= Y && (!s.end || yearOf(s.end) >= Y) && lessons({ stu: s.id, from: yStart(Y), to: yEnd(Y) }).length)) {
    excel = true;
    out.forEach((r, i) => { r.les = lh.m[i] || 0; r.sal = 0; r.extra = 0; r.salEst = false; r.total = r.les; });
  }
  const sum = (f) => out.reduce((s, r) => s + r[f], 0);
  const workMonths = weeks.size / 4.35;
  return { Y, excel, months: out, les: sum('les'), sal: sum('sal'), extra: sum('extra'), recv: sum('recv'), total: sum('total'),
           weeks: weeks.size, workMonths, avgWork: workMonths ? sum('les') / workMonths : 0 };
}
/** totals per month for old years (history) and computed years */
export function history() {
  const old = records('lhist', [LSP]).map((h) => ({ Y: h.y, m: h.m.map((x) => x ?? null), old: true }));
  const have = new Set(old.map((h) => h.Y));
  const first = lessons({}).length ? yearOf(lessons({})[0].d) : yearOf(today());
  for (let Y = first; Y <= yearOf(today()); Y++) if (!have.has(Y)) { const s = yearStats(Y); old.push({ Y, m: s.months.map((r) => r.total), old: false }); }
  return old.sort((a, b) => a.Y - b.Y).map((h) => ({ ...h, total: h.m.reduce((s, x) => s + (x || 0), 0) }));
}
export { wd, iso };

// ---- notes per lesson / student: «για την επόμενη φορά» (shown until ticked) and general notes (grades, what we did)
export const notes = (stu = null) => records('lnote', [LSP]).filter((n) => !stu || n.stu === stu).sort((a, b) => (a.d === b.d ? 0 : a.d < b.d ? 1 : -1));
export const openNotes = (stu = null) => notes(stu).filter((n) => n.imp && !n.done);
/** the student's next lesson on or after a day (for «την επόμενη φορά») */
export function nextLessonFrom(stu, d) { return lessons({ stu, from: d, to: addDays(d, 60) }).find((l) => l.h > 0) || null; }
/** from which day a «next time» note shows on the home page: the day set, else the day before the next lesson */
export function noteShow(n) {
  if (n.show) return n.show;
  const nx = nextLessonFrom(n.stu, addDays(n.d, 1)); return nx ? addDays(nx.d, -1) : n.d;
}

/** money paid in advance → which coming lessons it covers: {credit, n, hours, until, rest, next[]} */
export function prepaid(stu) {
  const bal = balance(stu); if (bal > -0.005) return null;
  let credit = -bal; const out = { credit, n: 0, hours: 0, until: null, rest: 0, next: [] };
  const t = today();
  for (const l of lessons({ stu, from: t, to: addDays(t, 366) })) {
    if (started(l) || !(l.h > 0) || !(l.v > 0)) continue;
    if (credit + 0.005 < l.v) break;
    credit -= l.v; out.n++; out.hours += l.h; out.until = l.d; out.next.push(l);
  }
  out.rest = Math.round(credit * 100) / 100;
  return out;
}

// ---------- πληρωμές: «πλήρωσε;» μετά το μάθημα ή στο τέλος του μήνα ----------
// Κάθε μαθητής έχει st.pay: 'lesson' (πληρώνει με το μάθημα) · 'month' (στο τέλος του μήνα) · 'none' / κενό (δεν ρωτάει).
// Η απάντηση κρατιέται σε εγγραφή 'lack' (k = «μαθητής|ημερομηνία» ή «μαθητής|M|μήνας|ημερομηνία μαθήματος», πριν την 3.131 «μαθητής|M|μήνας»), για να μη ρωτήσει ξανά.
export const PAYMODES = [['lesson', 'Με το μάθημα'], ['month', 'Με τον μήνα'], ['none', 'Μη ρωτάς']];
/** «Όχι ακόμα» (με το μάθημα): ξαναρωτάει μετά από τόσες μέρες, αν χρωστάει ακόμα. Με τον μήνα: μόνο στο επόμενο μάθημα */
export const LATER = 3;
export const acks = () => { const lim = addDays(today(), -LATER); return new Map(records('lack', [LSP]).filter((a) => a.ans !== 'later' || a.k.includes('|M|') || (a.at || '') > lim).map((a) => [a.k, a])); };
/** τελείωσε: περασμένη μέρα, ή σήμερα μετά την ώρα λήξης */
export function ended(l, now = new Date()) {
  const t = today(); if (l.d < t) return true; if (l.d > t) return false;
  const e = endMin(l); if (e == null) return now.getHours() >= 21;
  return e <= now.getHours() * 60 + now.getMinutes();
}
/** ώρα λήξης μαθήματος (ms) */
export function endAt(l) {
  const e = endMin(l);
  return e == null ? new Date(`${l.d}T21:00`).getTime() : new Date(`${l.d}T00:00`).setMinutes(e);
}
/** η ειδοποίηση «Πλήρωσε;» έρχεται ένα τέταρτο πριν τελειώσει το μάθημα (14/12/2026) */
export const PAY_EARLY = 15 * 60000;
// Όσοι πληρώνουν με τον μήνα (3.131): ρωτάει μόνο όταν έγινε μάθημα (τη μέρα του και την επόμενη). Στο τελευταίο μάθημα του μήνα,
// και μετά σε κάθε μάθημα όσο χρωστάει από προηγούμενο μήνα. Χωρίς μάθημα δεν ρωτάει: το χρέος φαίνεται στα «Μου χρωστάνε».
const monthKey = (stu, d) => `${stu}|M|${d.slice(0, 7)}|${d}`;
/** απαντήθηκε για αυτό το μάθημα (ή με το παλιό κλειδί του μήνα, εκείνη τη μέρα ή αργότερα) */
const monthAcked = (A, stu, d) => { if (A.has(monthKey(stu, d))) return true; const o = A.get(`${stu}|M|${d.slice(0, 7)}`); return !!o && (!o.at || o.at >= d); };
/** τι ρωτάει σε αυτό το μάθημα, ή null: {a = όλα ως και αυτό, m = ο μήνας που πληρώνεται, parts, opts, n, full} */
function monthAsk(st, l, all = false) {
  const cur = l.d.slice(0, 7), a = Math.round(balance(st.id, l.d, all) * 100) / 100; if (a <= 0.005) return null;
  const parts = owedParts(st.id, l.d, all), old = parts.find((p) => p.m !== cur && p.a > 0.5);
  const last = !lessons({ stu: st.id, from: addDays(l.d, 1), to: eom(cur) }).length; if (!last && !old) return null;
  const m = last ? cur : old.m || cur, ls = lessons({ stu: st.id, from: `${m}-01`, to: m === cur ? l.d : eom(m) });
  return { a, m, parts, opts: payOpts(parts, a, m), n: ls.length, full: Math.round(ls.reduce((s, x) => s + x.v, 0) * 100) / 100 };
}
/** επιλογές πληρωμής, από τον παλιότερο μήνα προς τα εμπρός (οι πληρωμές ξοφλούν πρώτα τα παλιά): «μόνο Δεκέμβριο», …, όλα. Το πολύ 3, τελευταία πάντα «όλα» */
export function payOpts(parts, a, m) {
  const out = []; const ms = []; let s = 0;
  for (const p of [...parts].reverse()) { s += p.a; if (!p.m || s <= 0.5) continue; ms.push(p.m); out.push({ a: Math.round(s * 100) / 100, ms: [...ms], m: p.m }); }
  if (!out.length) return [{ a, ms: [], m, all: true }];
  Object.assign(out[out.length - 1], { a, m, all: true });
  return out.slice(-3);
}
/** 🔔 «Πλήρωσε;» στο κινητό: μία ειδοποίηση 15΄ πριν τη λήξη κάθε μαθήματος (με τον μήνα: μόνο στα μαθήματα του monthAsk),
 *  για ό,τι δεν έχει ήδη απαντηθεί και δεν είναι ήδη προπληρωμένο. [{k, at, st, a, mode, d, m}] */
export function payNotifs(days = 21) {
  const t = today(); const A = acks(); const out = []; const to = addDays(t, days);
  const open = new Map(toConfirm().flatMap((x) => x.ks.map((k) => [k, x])));                // ό,τι έχει ήδη τελειώσει: ακριβώς όπως η κάρτα
  for (const st of students()) {
    if (st.pay !== 'lesson' && st.pay !== 'month') continue;
    if (st.pay === 'lesson') {
      for (const l of lessons({ stu: st.id, from: addDays(t, -1), to })) {
        const k = `${st.id}|${l.d}`; if (A.has(k)) continue;
        if (ended(l)) { const x = open.get(k); if (x) out.push({ k, at: endAt(l) - PAY_EARLY, st, a: x.a, parts: x.parts, mode: 'lesson', d: l.d }); continue; }
        const b = balance(st.id, l.d, true); if (b <= 0.005) continue;   // προπληρωμένο
        out.push({ k, at: endAt(l) - PAY_EARLY, st, a: Math.round(b * 100) / 100, parts: owedParts(st.id, l.d, true), mode: 'lesson', d: l.d });
      }
    } else {
      for (const l of lessons({ stu: st.id, from: addDays(t, -1), to })) {
        const k = monthKey(st.id, l.d); if (monthAcked(A, st.id, l.d)) continue;
        if (ended(l)) { const x = open.get(k); if (x) out.push({ k, at: endAt(l) - PAY_EARLY, st, a: x.a, parts: x.parts, opts: x.opts, mode: 'month', d: l.d, m: x.m }); continue; }
        const q = monthAsk(st, l, true); if (q) out.push({ k, at: endAt(l) - PAY_EARLY, st, mode: 'month', d: l.d, ...q });
      }
    }
  }
  return out;
}
/** ποια μαθήματα καλύπτει το χρέος: από το πιο πρόσφατο προς τα πίσω, ώσπου να βγει το ποσό (το παλιότερο μπορεί να είναι μισοπληρωμένο) */
export function debtLessons(stu, asOf = today(), all = false) {
  const bal = balance(stu, asOf, all); if (bal <= 0.005) return { bal: 0, ls: [] };
  const t = today();
  const done = lessons({ stu, to: asOf }).filter((l) => all || l.d < t || (l.d === t && started(l))).reverse(); const ls = []; let s = 0;
  for (const l of done) { if (s >= bal - 0.005) break; ls.unshift(l); s += l.v; }
  return { bal, ls };
}
const MSHORT = ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μάι', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοέ', 'Δεκ'];
export const mShort = (m) => MSHORT[Number(m.slice(5)) - 1];
/** το χρέος ανά μήνα, νεότερος πρώτος: [{m:'2026-12', a:55}, {m:'2026-11', a:25}] (m null = παλιό υπόλοιπο) */
export function owedParts(stu, asOf = today(), all = false) {
  const { bal, ls } = debtLessons(stu, asOf, all); if (!ls.length && bal <= 0.005) return [];
  const by = new Map(); let left = bal;
  for (const l of [...ls].reverse()) { const a = Math.min(l.v, left); if (a <= 0.005) break; left -= a; const m = l.d.slice(0, 7); const o = by.get(m) || { a: 0, n: 0, d: l.d }; o.a += a; o.n++; o.d = l.d; by.set(m, o); }
  const out = [...by].map(([m, o]) => ({ m, a: Math.round(o.a * 100) / 100, n: o.n, d: o.d }));
  if (left > 0.5) out.push({ m: null, a: Math.round(left * 100) / 100, n: 0 });
  return out;
}
/** «Δεκ 55 € + Νοέ 25 €» (κενό όταν είναι ένας μήνας)· parts[i].n = μαθήματα, .d = το παλιότερο */
export const partsTxt = (parts) => (parts && parts.length > 1 ? parts.map((p) => `${p.m ? MSHORT[Number(p.m.slice(5)) - 1] : 'παλιό'} ${Math.abs(p.a - Math.round(p.a)) < 0.005 ? Math.round(p.a) + ' €' : eur(p.a)}`).join(' + ') : '');
/** ό,τι περιμένει επιβεβαίωση, παλιότερα πρώτα· keep = πόσες μέρες μετά το μάθημα μένει η ερώτηση σε όποιον πληρώνει με τον μήνα */
export function toConfirm(now = new Date(), keep = 1) {
  const t = today(); const A = acks(); const out = [];
  for (const st of students()) {
    if (st.pay !== 'lesson' && st.pay !== 'month') continue;
    const bal = balance(st.id); if (bal <= 0.005) continue;    // έχει ήδη πληρώσει / προπληρώσει → τίποτα να ρωτήσω
    const mine = [];
    const since = st.paySince && st.paySince > addDays(t, -45) ? st.paySince : addDays(t, -45);
    if (st.pay === 'lesson') {
      for (const l of lessons({ stu: st.id, from: since, to: t })) { const k = `${st.id}|${l.d}`; if (ended(l, now) && !A.has(k)) mine.push({ mode: 'lesson', st, l, k, d: l.d, a: Math.round(l.v * 100) / 100 }); }
    } else {
      const l = lessons({ stu: st.id, from: addDays(t, -keep), to: t }).filter((x) => ended(x, now)).pop();       // το πιο πρόσφατο μάθημα που έγινε
      const q = l && !monthAcked(A, st.id, l.d) && monthAsk(st, l); if (!q) continue;
      const k = monthKey(st.id, l.d); out.push({ mode: 'month', st, l, k, ks: [k], d: l.d, ...q }); continue;
    }
    // ένα «πλήρωσε;» ανά μαθητή, για ΟΛΟ το χρέος (αλλιώς ένα απλήρωτο μάθημα προηγούμενου μήνα έμενε έξω).
    // Αν έχει δώσει ήδη κάτι, ρωτάει μόνο όσα χρωστάει ακόμα (έδωσε μέρος του μήνα → το υπόλοιπο). ks = όλες οι ερωτήσεις που κλείνουν με την απάντηση
    if (!mine.length) continue;
    mine.sort((a, b) => (a.d < b.d ? 1 : -1));
    out.push({ ...mine[0], ks: mine.map((x) => x.k), full: mine[0].a, a: Math.round(bal * 100) / 100, parts: owedParts(st.id) });
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}

/** τι αξίζει μήνυμα (μόνο για μαθητές με κινητό): αύριο · αλλαγή ώρας/μέρας · ακύρωση · χρέος. sent = ό,τι έχει ήδη σταλεί */
export const hasPhone = (st) => !!(st && (st.ph || st.php || st.php2));
export function toMessage() {
  build(); const t = today(), tm1 = addDays(t, 1), wk = addDays(t, 7);
  const sent = new Map(records('lmsg', [LSP]).map((m) => [m.k, m])); const out = [];
  const ok = (stu) => { const st = cache.byId.get(stu); return st && hasPhone(st) ? st : null; };
  for (const l of cache.lessons) {
    if (l.d < t || l.d > wk || (l.d === t && started(l))) continue; const st = ok(l.stu); if (!st) continue;
    const changed = l.ov && l.sched && (l.time !== l.otime || l.h !== l.oh), extra = !l.sched;
    if (changed || (extra && l.d > t)) { const k = `C|${l.stu}|${l.d}|${l.time}|${l.h}`; if (!sent.has(k)) out.push({ kind: 'change', st, l, k, d: l.d }); }
    else if (l.d === tm1) { const k = `R|${l.stu}|${l.d}`; if (!sent.has(k)) out.push({ kind: 'remind', st, l, k, d: l.d }); }
  }
  for (const c of cache.cancelled) {
    if (c.d < t || c.d > wk || (c.d === t && started(c))) continue; const st = ok(c.stu); if (!st) continue;
    const k = `X|${c.stu}|${c.d}`; if (!sent.has(k)) out.push({ kind: 'cancel', st, l: c, k, d: c.d });
  }
  for (const st of cache.students) {
    if (!hasPhone(st)) continue; const b = balance(st.id); if (b <= 0.5) continue;
    // όχι για κάθε μικρό χρέος: μόνο αν είπες «Όχι ακόμα» ή αν το πιο παλιό απλήρωτο μάθημα είναι πάνω από 2 εβδομάδες πίσω
    const later = records('lack', [LSP]).some((a) => a.ans === 'later' && a.k.startsWith(`${st.id}|`));
    let acc = 0, oldest = null; for (const l of lessons({ stu: st.id, to: t }).reverse()) { if (acc >= b - 0.005) break; acc += l.v; oldest = l.d; }
    if (!later && !(oldest && oldest <= addDays(t, -14))) continue;
    const k = `D|${st.id}|${Math.round(b * 100)}`; const s = sent.get(k);
    if (!s) out.push({ kind: 'debt', st, k, d: '9999', a: b });
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}

/** έτοιμο εβδομαδιαίο πρόγραμμα (νέα χρονιά ή νέος μαθητής): για όποιον δεν έχει πρόγραμμα που τρέχει, η μέρα και η ώρα που επαναλαμβάνονται
 *  στα μαθήματά του (ήρθαν από το ημερολόγιο): τουλάχιστον 3 φορές και σχεδόν κάθε εβδομάδα. Μόνο χειμερινά: 1/9 → 31/5. [{stu, wd, time, h, from, to, n}] */
export function planFromLessons() {
  const t = today(), hi = addDays(t, 31), Y = yearOf(hi), w0 = winter(Y); if (hi < w0 || t > `${Y + 1}-05-31`) return [];
  const lo = [addDays(t, -31), w0].sort()[1], out = [];
  for (const st of students()) {
    if ((st.end && st.end < hi) || slots(st.id).some((s) => !s.to || s.to >= [t, w0].sort()[1])) continue;
    const all = lessons({ stu: st.id, from: w0, to: hi }), by = new Map();
    for (const l of all) if (l.d >= lo && startsOf(l.time).length === 1) { const k = `${wd(l.d)}|${startsOf(l.time)[0]}|${Math.round(l.h * 60)}`; (by.get(k) || by.set(k, []).get(k)).push(l); }
    const days = new Set();
    for (const [, ls] of [...by].sort((a, b) => b[1].length - a[1].length)) {
      const w = wd(ls[0].d), weeks = Math.round((Date.parse(ls[ls.length - 1].d) - Date.parse(ls[0].d)) / 6048e5) + 1; if (days.has(w) || ls.length < 3 || ls.length / weeks <= 0.6) continue;
      const l = ls[ls.length - 1], du = priceAt(st, l.d).dur; days.add(w);
      const from = all.find((x) => wd(x.d) === w && startsOf(x.time)[0] === startsOf(l.time)[0]).d;       // από το πρώτο ίδιο μάθημα της χρονιάς
      out.push({ stu: st.id, wd: w, time: l.time, h: du && Math.abs(du - l.h) < 1 / 60 + 1e-9 ? du : l.h, from, to: yEnd(Y), n: ls.length });
    }
  }
  return out.sort((a, b) => a.wd - b.wd || (startsOf(a.time)[0] < startsOf(b.time)[0] ? -1 : 1));
}
