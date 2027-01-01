// Cars: fill-ups (Fuelio history + expenses tagged with a car), services, km, consumption, reminders
import { records, state } from './store.js';
import { today, addMonths, addDays, norm } from './util.js';

const SP = ['shared'];
export const cars = () => records('car', SP).sort((a, b) => (a.sold ? 1 : 0) - (b.sold ? 1 : 0) || a.name.localeCompare(b.name));
export const car = (id) => cars().find((c) => c.id === id);
/** είδος οχήματος: car (default), moto, bike, scoot (ηλεκτρικό πατίνι) */
export const icon = (c) => ({ bike: '🚲', moto: '🏍️', scoot: '🛴' })[c?.vk] || '🚗';
export const twoWheel = (c) => c?.vk === 'moto' || light(c);
/** χωρίς πινακίδα και καύσιμα: ποδήλατο, πατίνι */
export const light = (c) => c?.vk === 'bike' || c?.vk === 'scoot';
/** πιέσεις λάστιχων, όπως τις έγραψε: tf μπροστά, tr πίσω · tfl, trl φορτωμένο · tfm, trm το μέγιστο που γράφει το λάστιχο («MAX 65 PSI»).
 *  Η μονάδα φαίνεται από τον αριθμό: ως 12 είναι bar, από εκεί και πάνω psi. Δείχνονται πάντα σε psi, με τα bar από κάτω */
const PSI = 14.5038;
export const TYRE = ['tf', 'tr', 'tfl', 'trl', 'tfm', 'trm'];
export const isBar = (v) => v <= 12;
export const toPsi = (v) => (v == null ? null : isBar(v) ? Math.round(v * PSI) : v);
const cm = (v) => String(v).replace('.', ','), toBar = (v) => (isBar(v) ? v : Math.round((v / PSI) * 10) / 10);
/** → για κάθε ρόδα {v: psi, bar, max: το v είναι το μέγιστο γιατί δεν έγραψε πίεση, load: φορτωμένο, top: το μέγιστο όταν υπάρχει και πίεση}, ή null */
export function tyres(c) {
  if (!c || TYRE.every((k) => c[k] == null)) return null;
  const one = (v, l, m) => { const x = v ?? m, p = (y) => (y == null ? '' : cm(toPsi(y))); return { v: p(x) || '–', bar: x == null ? '' : cm(toBar(x)), max: v == null && m != null, load: p(l), top: v != null ? p(m) : '' }; };
  return { f: one(c.tf, c.tfl, c.tfm), r: one(c.tr, c.trl, c.trm) };
}
/** στοιχεία & ανταλλακτικά: [πεδίο, όνομα] που ταιριάζουν στο είδος του οχήματος */
export const specs = (c) => [['ztyre', 'Διάσταση λάστιχου'], light(c) || c?.vk === 'moto' ? ['ztube', 'Σαμπρέλα'] : null, ['zpads', 'Τακάκια'],
  ...(light(c) ? [] : [['zoil', 'Λάδι κινητήρα'], ['zbulb', 'Λάμπες']]), ...(light(c) || c?.vk === 'moto' ? [] : [['zwip', 'Υαλοκαθαριστήρες']]), ['zvin', 'Αριθμός πλαισίου']].filter(Boolean);
/** φωτογραφίες (type cph): του οχήματος (note = null) ή μιας σημείωσης, πρώτα οι πιο νέες */
export const photos = (carId, note = null) => records('cph', SP).filter((p) => p.car === carId && (p.note || null) === note).sort((a, b) => (b.at || 0) - (a.at || 0));
export const photo = (id) => records('cph', SP).find((p) => p.id === id);
/** η κύρια: αυτή που διάλεξε, αλλιώς η πρώτη που ανέβηκε */
export const cover = (c) => { const l = photos(c.id); return l.find((p) => p.id === c.photo) || l[l.length - 1] || null; };
/** πώς λέγεται η λίστα με όσα θέλουν φτιάξιμο */
export const fixName = (c) => (light(c) ? 'Για επισκευή' : 'Για το συνεργείο');
const FUELW = /(cng|αεριο|βενζιν|καυσιμ|diesel|πετρελ|fuel)/;
export const isFuelText = (desc) => FUELW.test(norm(desc));
/** which car an expense is about, from its description (name in text, else the car that usually takes that fuel) */
export function carFromText(desc, cat) {
  const t = norm(desc); const list = cars().filter((c) => !c.sold); if (!list.length || !t) return null;
  const byName = list.find((c) => t.includes(norm(c.name)) || (c.plate && t.includes(norm(c.plate))));
  if (byName) return byName.id;
  if (/(cng|αεριο)/.test(t)) return list.find((c) => c.fuel === 'Αέριο')?.id || null;
  if (/(βενζιν|καυσιμ)/.test(t)) return list.find((c) => c.fuel === 'Βενζίνη')?.id || null;
  if (cat === 'Δίτροχα') { const k = /ποδηλατ/.test(t) ? 'bike' : /πατιν/.test(t) ? 'scoot' : null, tw = list.filter((c) => (k ? c.vk === k : twoWheel(c))); return tw.length === 1 ? tw[0].id : null; }
  const cs = list.filter((c) => !twoWheel(c));
  return cat === 'Αυτοκίνητο' && cs.length === 1 ? cs[0].id : null;
}
export function fuelFromText(desc, carId) {
  const t = norm(desc);
  if (/(cng|αεριο)/.test(t)) return 'Αέριο';
  if (/βενζιν/.test(t)) return 'Βενζίνη';
  if (/(diesel|πετρελ)/.test(t)) return 'Diesel';
  return car(carId)?.fuel || 'Βενζίνη';
}

let C = { v: -1 };
function build() {
  const v0 = `${state.version}|${today()}`; if (C.v === v0) return C;
  const fills = [], events = [], kms = [];
  for (const f of records('fuel', SP)) { fills.push({ ...f, src: 'Fuelio' }); if (f.km) kms.push({ id: f.id, car: f.car, d: f.d, km: f.km }); }
  for (const e of records('cev', SP)) { events.push({ ...e, src: 'Fuelio' }); if (e.km) kms.push({ id: e.id, car: e.car, d: e.d, km: e.km }); }
  for (const o of records('odo', SP)) kms.push({ id: o.id, car: o.car, d: o.d, km: o.km });
  const t = today();
  for (const r of records('tx')) {                      // expenses tagged with a car (from now on)
    if (!r.car || r.kind !== 'Έξοδο' || r.d > t) continue;
    const fuel = r.ft || (isFuelText(r.desc) ? fuelFromText(r.desc, r.car) : null);
    if (fuel && r.cat !== 'Αυτοκίνητο') fills.push({ id: r.id, car: r.car, d: r.d, km: r.km, q: r.q, a: r.a, ft: fuel, full: true, note: r.desc, tx: r, _sp: r._sp });
    else events.push({ id: r.id, car: r.car, d: r.d, km: r.km, typ: '', title: r.desc, a: r.a, note: r.note, tx: r, _sp: r._sp });
    if (r.km) kms.push({ id: r.id, car: r.car, d: r.d, km: r.km });
  }
  const by = (a, b) => (a.d < b.d ? -1 : 1);
  fills.sort(by); events.sort(by); kms.sort(by);
  C = { v: v0, fills, events, kms };
  return C;
}
export const fills = (carId) => build().fills.filter((f) => f.car === carId);
export const events = (carId) => build().events.filter((e) => e.car === carId);
export function lastKm(carId, upTo = '9999') {
  let m = 0; for (const k of build().kms) if (k.car === carId && k.d <= upTo && k.km > m) m = k.km; return m || null;
}
/** the day of the latest odometer reading (any source) */
export function lastKmDate(carId) {
  let d = null; for (const k of build().kms) if (k.car === carId && k.km && (!d || k.d > d)) d = k.d; return d;
}
/** δίτροχα με υπενθύμιση ανά km που δεν έχουν km εδώ και `days` μέρες: η υπενθύμιση δουλεύει μόνο αν γράφονται km */
export function kmStale(days = 14) {
  const t = today(); const L = addDays(t, -days);
  const withKm = new Set(records('crem', SP).filter((r) => r.km && !isPeriod(r)).map((r) => r.car));
  return cars().filter((c) => !c.sold && twoWheel(c) && withKm.has(c.id)).map((c) => ({ c, d: lastKmDate(c.id) }))
    .filter((x) => !x.d || x.d < L).map((x) => ({ ...x, days: x.d ? Math.round((new Date(`${t}T12:00:00`) - new Date(`${x.d}T12:00:00`)) / 864e5) : null }));
}
/** a new odometer reading on a day must lie between the readings before and after it (it can only go up) */
export function kmBounds(carId, d, exceptId = null) {
  const ks = build().kms.filter((k) => k.car === carId && k.id !== exceptId);
  const lo = Math.max(0, ...ks.filter((k) => k.d <= d).map((k) => k.km)); const hi = Math.min(Infinity, ...ks.filter((k) => k.d > d).map((k) => k.km));
  return { min: lo || 0, max: hi };
}
export function kmProblem(carId, d, km, exceptId = null) {
  if (!km || !carId) return '';
  const b = kmBounds(carId, d, exceptId); const f = (x) => Math.round(x).toLocaleString('el-GR');
  if (km < b.min) return `Το κοντέρ δεν μπορεί να είναι λιγότερο από την προηγούμενη καταχώριση (${f(b.min)} km)`;
  if (km > b.max) return `Το κοντέρ δεν μπορεί να είναι περισσότερο από επόμενη καταχώριση (${f(b.max)} km)`;
  return '';
}
/** km driven between two dates (inclusive) */
export function kmIn(carId, from, to) {
  const ks = build().kms.filter((k) => k.car === carId);
  const before = Math.max(0, ...ks.filter((k) => k.d < from).map((k) => k.km));
  const inside = ks.filter((k) => k.d >= from && k.d <= to).map((k) => k.km);
  if (!inside.length) return 0;
  const hi = Math.max(...inside), lo = before || Math.min(...inside);
  return Math.max(0, hi - lo);
}
/** fuel used per 100 km of driving (all fuels share the same km): fills after the first km reading up to the last one.
 *  Works for bi-fuel cars too (e.g. 5 kg gas + 1 l petrol per 100 km) and needs km only now and then, not at every fill. */
export function consumption(carId, ft, from, to) {
  const all = fills(carId).filter((f) => f.d >= from && f.d <= to);
  const wk = all.filter((f) => f.km).sort((a, b) => a.km - b.km || (a.d < b.d ? -1 : 1));
  if (wk.length < 2) return null;
  const first = wk[0], last = wk[wk.length - 1]; const dist = last.km - first.km; if (dist <= 0) return null;
  const q = all.filter((f) => f !== first && f.ft === ft && f.q && (f.km ? f.km > first.km && f.km <= last.km : f.d > first.d && f.d <= last.d)).reduce((s, f) => s + f.q, 0);
  return q ? (q / dist) * 100 : null;
}
/** car that runs on two fuels (CNG cars always have petrol too) */
export const isBi = (carId) => { const c = car(carId); if (!c) return false; const fs = new Set(fills(carId).map((f) => f.ft)); return c.fuel === 'Αέριο' || fs.size > 1; };
export function money(carId, from, to) {
  const fu = fills(carId).filter((f) => f.d >= from && f.d <= to).reduce((s, f) => s + (f.a || 0), 0);
  const sv = events(carId).filter((e) => e.d >= from && e.d <= to).reduce((s, e) => s + (e.a || 0), 0);
  return { fuel: fu, service: sv, total: fu + sv };
}
export function summary(carId) {
  const t = today(); const y0 = `${t.slice(0, 4)}-01-01`; const m12 = addMonths(t, -12);
  const km12 = kmIn(carId, m12, t); const mo12 = money(carId, m12, t); const yr = money(carId, y0, t);
  const fuelKm = (() => {
    const all = fills(carId).filter((f) => f.d >= m12); const wk = all.filter((f) => f.km).sort((a, b) => a.km - b.km); if (wk.length < 2) return null;
    const first = wk[0], last = wk[wk.length - 1], d = last.km - first.km; if (d <= 0) return null;
    return (all.filter((f) => f !== first && (f.km ? f.km > first.km && f.km <= last.km : f.d > first.d && f.d <= last.d)).reduce((s, f) => s + (f.a || 0), 0) / d) * 100;
  })();
  return { last: lastKm(carId), kmMonth: km12 / 12, km12, petrol: consumption(carId, 'Βενζίνη', m12, t), gas: consumption(carId, 'Αέριο', m12, t),
    eur100: fuelKm, year: yr, perKm: km12 ? mo12.total / km12 : null };
}
/** «περίοδος ισχύος» (ασφάλεια, ΚΤΕΟ, τέλη): λήγει σε συγκεκριμένη ημερομηνία, η ανανέωση ξεκινά από τη λήξη και όχι από την πληρωμή.
 *  Οι παλιές υπενθυμίσεις (χωρίς kind) αναγνωρίζονται από το όνομα, αν δεν έχουν km. */
const PERIOD_RX = /ασφαλ|κτεο|τελη|κυκλοφορ|καυσαερ|καρτα καυσ|ιδιοκτ/;
/** έξοδο που είναι ασφάλεια / ΚΤΕΟ / τέλη κ.λπ. (χωρίς km και «τι έκαναν») */
export const isPeriodText = (t) => PERIOD_RX.test(norm(t));
export const isPeriod = (r) => (r.kind ? r.kind === 'period' : !r.km && PERIOD_RX.test(norm(r.what)));
/** η νέα περίοδος που προτείνεται στο «Ανανεώθηκε»: από τη λήξη της τρέχουσας, για όσους μήνες ορίζει (αλλιώς 12) */
export function nextPeriod(r) {
  const from = r.next || r.until || (r.last && r.months ? addMonths(r.last, r.months) : today());
  return { from, to: addMonths(from, r.months || r.dur || 12) };
}
/** «19/01/2027 – 19/01/2028» (ή 19.1.27-19.1.28) σε κείμενο → { from, to } */
const DRX = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g;
export function periodIn(text) {
  const ds = [...String(text || '').matchAll(DRX)].map((m) => {
    const d = +m[1], mo = +m[2]; let y = +m[3]; if (y < 100) y += 2000;
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
  }).filter(Boolean).sort();
  return ds.length >= 2 && ds[ds.length - 1] > ds[0] ? { from: ds[0], to: ds[ds.length - 1] } : null;
}
/** η πιο πρόσφατη περίοδος κάλυψης που γράφτηκε σε έξοδο (Περίοδος / σημείωση / περιγραφή) για αυτό το όχημα και αυτή την υπενθύμιση,
 *  π.χ. έξοδο «Ασφάλεια αυτοκινήτου» με Περίοδο «19/01/2027–19/01/2028» → η υπενθύμιση «Ασφάλεια» του αυτοκινήτου ισχύει έως 19/01/2028 */
function coverFromTx(r) {
  const kw = norm(r.what).split(/[^a-zα-ω0-9]+/).find((w) => w.length >= 4)?.slice(0, 5); if (!kw) return null;
  let best = null;
  for (const x of records('tx').concat(records('rec'))) {
    if (x.kind && x.kind !== 'Έξοδο') continue;
    const txt = norm([x.desc, x.name, x.bill, x.note, x.cat].filter(Boolean).join(' '));
    if (!txt.includes(kw)) continue;
    if (x.car ? x.car !== r.car : carFromText(`${x.desc || x.name || ''} ${x.note || ''}`, x.cat) !== r.car) continue;
    const p = periodIn(x.period) || periodIn(x.note) || periodIn(x.desc || x.name); if (!p) continue;
    if (!best || p.to > best.to) best = { ...p, tx: x };
  }
  return best;
}
/** σημειώσεις για το συνεργείο (type cnote: car, title, text = περιγραφή, rem = μέρα υπενθύμισης, done = μέρα που έγινε): οι ανοιχτές, πρώτα όσες έχουν μέρα */
export const notes = (carId) => records('cnote', SP).filter((n) => !n.done && (!carId || n.car === carId))
  .sort((a, b) => ((a.rem || '9') < (b.rem || '9') ? -1 : (a.rem || '9') > (b.rem || '9') ? 1 : noteParts(a).title.localeCompare(noteParts(b).title, 'el')));
/** τίτλος και περιγραφή. Χωρίς τίτλο (όλα σε ένα κείμενο): ό,τι είναι πριν από την πρώτη αλλαγή γραμμής ή κουκκίδα, αλλιώς οι πρώτες λέξεις και μέσα όλο το κείμενο */
export function noteParts(n) {
  const text = String(n.text || '').trim(); if (n.title) return { title: n.title, body: text };
  const m = /\s*\n|\s+[•·]\s/.exec(text); const cut = m ? m.index : text.length;
  if (cut <= 80) return { title: text.slice(0, cut), body: text.slice(cut).trim() };
  return { title: `${text.slice(0, 60).replace(/\s+\S*$/, '')}…`, body: text };
}
export const notesDone = (carId) => records('cnote', SP).filter((n) => n.done && n.car === carId).sort((a, b) => (a.done < b.done ? 1 : -1));
/** όσες ήρθε η μέρα τους, για την αρχική */
export const notesDue = () => { const t = today(); return notes().filter((n) => n.rem && n.rem <= t && car(n.car) && !car(n.car).sold); };
/** υπενθύμιση που σημαίνει επίσκεψη σε συνεργείο: δίπλα της φαίνονται και οι σημειώσεις του οχήματος (όχι σε ασφάλεια, τέλη) */
export const isVisit = (r) => !isPeriod(r) || /κτεο|καυσαερ/.test(norm(r.what));
/** reminders with their next due date */
export function reminders(carId) {
  const t = today(); const s = carId ? summary(carId) : null;
  return records('crem', SP).filter((r) => !carId || r.car === carId).map((r0) => {
    const period = isPeriod(r0); let r = r0;
    if (period) {                                     // η περίοδος από το έξοδο μετράει αν πάει πιο μακριά από ό,τι γράφει η υπενθύμιση
      const cv = coverFromTx(r0); const end = r0.until || (r0.last && r0.months ? addMonths(r0.last, r0.months) : '');
      if (cv && cv.to > end) r = { ...r0, last: cv.from, until: cv.to, months: null, dur: r0.months, fromTx: { d: cv.tx.d, desc: cv.tx.desc || cv.tx.name || '' } };
    }
    const c = [];
    if (r.until) c.push(r.until);
    if (r.last && r.months) c.push(addMonths(r.last, r.months));
    let kmLeft = null;
    if (!period && r.lastKm && r.km) {
      const cs = summary(r.car); kmLeft = r.lastKm + r.km - (cs.last || r.lastKm);
      if (cs.kmMonth > 0) c.push(addDays(t, Math.round(kmLeft / (cs.kmMonth / 30.4))));
    }
    const next = c.sort()[0] || null;
    const days = next ? Math.round((new Date(next) - new Date(t)) / 864e5) : null;
    // τα km μετράνε και μόνα τους: πέρασαν → «έπρεπε», λιγότερα από 10% (ή 300 km) → «σύντομα», ακόμα κι αν δεν βγαίνει ημερομηνία
    const kmSt = kmLeft == null ? '' : kmLeft <= 0 ? 'late' : kmLeft <= Math.max(r.km * 0.1, Math.min(300, r.km * 0.2)) ? 'soon' : 'ok';
    const dSt = !next ? '' : days < 0 ? 'late' : days <= 30 ? 'soon' : 'ok';
    const rank = { late: 3, soon: 2, ok: 1, '': 0 }; const status = rank[kmSt] > rank[dSt] ? kmSt : dSt;
    return { ...r, period, next, kmLeft, days, status, snoozed: !!(r.snooze && r.snooze > t) };
  }).sort((a, b) => (a.next || '9') < (b.next || '9') ? -1 : 1);
  void s;
}
