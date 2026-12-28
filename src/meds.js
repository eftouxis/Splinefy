// Φάρμακα (Αγωγές) — three ways:
//   every: every N hours, in phases (2 days every 4 h, then 2 days every 6 h); the next dose counts from when the previous one was really given
//   times: at set times of the day (08:00 · 14:00 · 20:00), every day or on chosen weekdays (Δευ/Τετ/Παρ), for N days / weeks / months,
//          until a date, or with no end (e.g. a thyroid pill); a missed dose stays missed, the next keeps its time
// No names in the code: «for whom» comes from the users, the booklets (child / pet) and the medicines already entered.
// ✓ = given (optional per medicine: «track»). Notification at the time of each dose (remind.js → Apps Script: email or phone via Google Calendar).
import * as store from './store.js';
import { addDays, addMonths } from './util.js';

const H = 36e5;
const SHOW = H;                                                                    // a dose shows on the home page this long before its time
export const pad = (n) => String(n).padStart(2, '0');
export const local = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const ms = (s) => new Date(s).getTime();
export const all = () => store.records('med').sort((a, b) => (a.start < b.start ? 1 : -1));
export const DEF_TIMES = { 1: ['09:00'], 2: ['08:00', '20:00'], 3: ['08:00', '14:00', '20:00'], 4: ['08:00', '12:00', '16:00', '20:00'], 5: ['08:00', '11:00', '14:00', '17:00', '20:00'], 6: ['06:00', '10:00', '14:00', '18:00', '22:00', '02:00'] };
export const LEADS = [[0, 'Στην ώρα της δόσης'], [5, '5 λεπτά πριν'], [10, '10 λεπτά πριν'], [15, '15 λεπτά πριν'], [30, '30 λεπτά πριν'], [60, '1 ώρα πριν'], [120, '2 ώρες πριν']];   // + «Άλλο…» (any minutes / hours)
export const DUR_U = [['d', 'μέρες'], ['w', 'εβδομάδες'], ['m', 'μήνες']];
export const WD = [[1, 'Δευ'], [2, 'Τρί'], [3, 'Τετ'], [4, 'Πέμ'], [5, 'Παρ'], [6, 'Σάβ'], [0, 'Κυρ']];
/** last day (inclusive, yyyy-mm-dd) of a «times» medicine, or null = no end */
export function lastDay(m) {
  if (m.until) return m.until;
  if (!m.durN || !m.start) return null;
  const lt = (m.times || []).filter(Boolean).sort().pop();       // started after the day's last time: the days count from tomorrow
  const d0 = lt && m.start.slice(11, 16) > lt ? addDays(m.start.slice(0, 10), 1) : m.start.slice(0, 10), n = Number(m.durN);
  return addDays(m.durU === 'm' ? addMonths(d0, n) : addDays(d0, m.durU === 'w' ? 7 * n : n), -1);
}
const isTimes = (m) => m.mode === 'times';
/** every dose: [{k, at (ms), given (ms|null), h, phase, missed}] — for open-ended medicines up to a few days ahead */
// κρατιούνται ώσπου να αλλάξει κάποιο φάρμακο ή το λεπτό: μια σελίδα ζητάει τις ίδιες δόσεις πολλές φορές, και μια αγωγή χωρίς τέλος έχει εκατοντάδες
let DC = new Map(), dcV = '';
export function doses(m, horizon) {
  if (!m._sp || store.anyRecord(m._sp, m.id) !== m) return listDoses(m, horizon);       // πρόχειρο της φόρμας: πάντα από την αρχή
  const v = `${store.typeVersion('med')}|${Math.floor(Date.now() / 60000)}`; if (v !== dcV) { dcV = v; DC = new Map(); }
  const k = `${m._sp}|${m.id}|${horizon == null ? '' : isTimes(m) && lastDay(m) ? 'x' : Math.floor(horizon / 60000)}`;
  let l = DC.get(k); if (!l) DC.set(k, (l = listDoses(m, horizon)));
  return l.slice();
}
// Η θεραπεία σταμάτησε (m.stopped): όσες δόσεις ήταν για μετά δεν υπάρχουν, άρα δεν είναι χαμένες. Όσες ήταν για πριν και δεν δόθηκαν, είναι.
function listDoses(m, horizon) {
  const l = planDoses(m, horizon); if (!m.stopped) return l; const end = ms(m.stopped);
  return l.filter((d) => d.given != null || d.at < end).map((d) => (d.given == null ? { ...d, missed: true } : d));
}
function planDoses(m, horizon = Date.now() + 10 * 24 * H) {
  if (isTimes(m)) {
    const times = (m.times || []).filter(Boolean).slice().sort(); if (!m.start || !times.length) return [];
    const last = lastDay(m); const wd = (m.wd || []).map(Number); const st = ms(m.start) - 60000; const tk = m.taken || {}; const tf = m.trackFrom ? ms(m.trackFrom) : 0;
    const out = []; let d = m.start.slice(0, 10); const hms = times.map((x) => x.split(':').map(Number));
    for (let i = 0; i < 4000; i++) {
      if (last && d > last) break;
      const [y, mo, dd] = d.split('-').map(Number), day = new Date(y, mo - 1, dd, 12); if (!last && day.getTime() > horizon) break;
      if (!wd.length || wd.includes(day.getDay())) for (const [hh, mi] of hms) { const at = new Date(y, mo - 1, dd, hh, mi || 0).getTime(), g = tk[local(at)]; if (at >= st && (at >= tf || g)) out.push({ k: out.length, at, given: g ? ms(g) : null, h: 0, phase: 0 }); }
      d = addDays(d, 1);
    }
    const now = Date.now(); let lp = -1; out.forEach((x, i) => { if (x.at <= now + SHOW) lp = i; });
    // 3.042: only the latest dose counts — a dose not ticked becomes missed («χαμένη») as soon as the next one shows up
    // (its time is within the hour, like on the home page); also with «✕ δεν δόθηκε» or when a later dose was given.
    // A missed one can still be ticked from the history («Πάτα μια ✕ αν τελικά δόθηκε»).
    const sk = m.skip || {}; let lg = -1; out.forEach((x, i) => { if (x.given != null) lg = i; });
    out.forEach((x, i) => { x.missed = x.given == null && (i < lp || i < lg || !!sk[local(x.at)]); });
    return out;
  }
  const ph = (m.phases || []).filter((p) => Number(p.days) > 0 && Number(p.h) > 0); if (!m.start || !ph.length) return [];
  const bounds = []; let e = ms(m.start); for (const p of ph) { e += Number(p.days) * 24 * H; bounds.push(e); }
  const given = (m.given || []).map(ms).sort((a, b) => a - b);
  const out = []; let t = ms(m.start);
  for (let k = 0; k < 500; k++) {
    const pi = bounds.findIndex((b) => t < b - 60000); if (pi < 0) break;              // past the end of the last phase
    const g = given[k] ?? null; const h = Number(ph[pi].h);
    out.push({ k, at: t, given: g, h, phase: pi });
    t = (g ?? t) + h * H;
  }
  for (let k = out.length; k < given.length; k++) out.push({ k, at: given[k], given: given[k], h: 0, phase: -1 });   // extra doses given
  const sk = m.skip || {}; for (const x of out) if (x.given != null && sk[local(x.given)]) { x.given = null; x.missed = true; }   // «✕ δεν δόθηκε»: μετράει η ώρα του για την επόμενη
  return out;
}
export const endOf = (m) => { if (isTimes(m)) { const l = lastDay(m); return l ? ms(`${l}T23:59`) : Infinity; } let e = ms(m.start || 0); for (const p of m.phases || []) e += Number(p.days || 0) * 24 * H; return e; };
export const tracked = (m) => m.track !== false;
export function status(m, now = Date.now()) {
  const ds = doses(m);
  let next;
  if (!tracked(m)) next = ds.find((d) => d.at >= now - 30 * 60000) || null;
  else next = ds.find((d) => d.given == null && !d.missed) || null;
  const over = !!m.stopped || !next || (isTimes(m) && next.at < now - 24 * H);
  const open = isTimes(m) && !lastDay(m);
  return { ds, next, done: ds.filter((d) => d.given != null).length + (m.takenOld || 0), missed: ds.filter((d) => d.missed).length, total: open ? null : ds.length, over, open };
}
// ---- «Σταμάτησε η θεραπεία» ----
const openEnd = (m) => isTimes(m) && !lastDay(m);
/** τελείωσαν οι μέρες του, αλλά οι τελευταίες δόσεις δεν δόθηκαν: ίσως είχε σταματήσει νωρίτερα και δεν γράφτηκε */
export function looseEnd(m, now = Date.now()) {
  if (m.stopped || !tracked(m) || endOf(m) < now - 30 * 24 * H || !status(m, now).over) return false;
  const l = doses(m); return !!l.length && l[l.length - 1].given == null;
}
/** τα φάρμακα που μπορεί να σταματούν μαζί με το m: του ίδιου προσώπου (same), ή όσα είχαν σταματήσει μαζί του. on = προτείνεται να σταματήσει (όχι ό,τι παίρνει χωρίς τέλος) */
export function therapy(m, same = (x) => x.who === m.who) {
  return all().filter((x) => x.id === m.id || (same(x) && (m.stopped ? x.stopped === m.stopped : !x.stopped && (!status(x).over || looseEnd(x)))))
    .map((x) => ({ m: x, on: x.id === m.id || !!m.stopped || !openEnd(x) }));
}
export const hasTherapy = (m) => !m.stopped && !status(m).over && !openEnd(m);
/** η τελευταία δόση που δόθηκε από αυτά τα φάρμακα (ms) ή null */
export const lastGiven = (l) => l.filter(tracked).flatMap((m) => doses({ ...m, stopped: null })).reduce((a, d) => (d.given != null && d.given <= Date.now() && d.given > (a ?? 0) ? d.given : a), null);
/** αν σταμάτησαν τη στιγμή at: πόσες δόσεις ως τώρα μένουν χαμένες (lost) και πόσες δεν μετράνε (off) */
export function stopCount(l, at, now = Date.now()) {
  const miss = (m) => doses(m).filter((d) => d.given == null && d.at <= now).length; let lost = 0, was = 0;
  for (const m of l.filter(tracked)) { lost += miss({ ...m, stopped: local(at) }); was += miss({ ...m, stopped: null }); }
  return { lost, off: was - lost };
}
export async function stopAll(l, at, why = null) { for (const m of l) await store.put(m._sp, m.id, { stopped: local(at), stopWhy: why || null }); }
/** πίσω όπως ήταν πριν (αναίρεση), ή «συνεχίζεται» όταν δεν είχε σταματήσει */
export async function unstop(l, was = () => ({})) { for (const m of l) await store.put(m._sp, m.id, { stopped: was(m).stopped || null, stopWhy: was(m).stopWhy || null }); }
export const active = () => all().filter((m) => !status(m).over);
/** the dose a plain «✓ Δόθηκε» means: the latest one whose time has come (an older one still pending then counts as missed), else the next */
export function current(m, now = Date.now()) {
  const st = status(m, now); if (!isTimes(m)) return st.next;
  const due = st.ds.filter((d) => d.given == null && !d.missed && d.at <= now + 30 * 60000); return due.length ? due[due.length - 1] : st.next;
}
export async function give(m, when = Date.now()) {
  if (isTimes(m)) {
    const nx = current(m); if (!nx) return;
    const tk = { ...(m.taken || {}), [local(nx.at)]: local(when) }; let old = m.takenOld || 0;
    const cut = local(Date.now() - 45 * 24 * H);                                     // keep the record small: older ones only as a count
    for (const k of Object.keys(tk)) if (k < cut) { delete tk[k]; old++; }
    await store.put(m._sp, m.id, { taken: tk, takenOld: old || null }); return;
  }
  await store.put(m._sp, m.id, { given: [...(m.given || []), local(when)].sort() });
}
/** home: the doses whose time has come (or comes within the hour) and are not ticked — like the Εργασίες.
 *  Only medicines with «Στην Αρχική για ✓» (track) on: a daily pill taken anyway stays off the home page. */
export function pending(now = Date.now()) {
  return all().filter((m) => !m.stopped && tracked(m)).flatMap((m) => doses(m).filter((d) => d.given == null && !d.missed && d.at <= now + SHOW).slice(isTimes(m) ? -1 : 0, isTimes(m) ? undefined : 1).map((d) => ({ m, d })))   // only the latest one per medicine (older ones are missed; «every N hours»: the one after counts from when it is given)
    .sort((a, b) => a.d.at - b.d.at);
}
/** ✓ for one dose (from the home page) */
/** a «times» medicine entered today after one of today's times (e.g. created at 11:00, dose 09:00 on a Thursday): that slot, so ✓ can mean «today's» */
export function startDaySlot(m, now = Date.now()) {
  if (!isTimes(m) || !m.start) return null; const d = local(now).slice(0, 10); if (m.start.slice(0, 10) !== d) return null;
  const wd = (m.wd || []).map(Number); if (wd.length && !wd.includes(new Date(`${d}T12:00`).getDay())) return null;
  const ts = (m.times || []).filter((t) => `${d}T${t}` < m.start && ms(`${d}T${t}`) <= now).sort(); return ts.length ? ms(`${d}T${ts[ts.length - 1]}`) : null;
}
/** ✓ for that slot: the medicine starts from the beginning of today */
export async function giveStartDay(m, slot, when = Date.now()) {
  await store.put(m._sp, m.id, { start: `${local(slot).slice(0, 10)}T00:00`, taken: { ...(m.taken || {}), [local(slot)]: local(when) } });
}
export async function giveDose(m, at, when = Date.now()) {
  if (!isTimes(m)) { await store.put(m._sp, m.id, { given: [...(m.given || []), local(when)].sort() }); return; }
  await store.put(m._sp, m.id, { taken: { ...(m.taken || {}), [local(at)]: local(when) } });
}
/** a dose marked missed that was in fact given: «✓ Δόθηκε τελικά» from the history */
export async function giveLate(m, at, when) {
  const k = local(at); const sk = { ...(m.skip || {}) }; delete sk[k];
  if (isTimes(m)) { await store.put(m._sp, m.id, { taken: { ...(m.taken || {}), [k]: local(when) }, skip: sk }); return; }
  if ((m.skip || {})[k]) { await store.put(m._sp, m.id, { skip: sk }); return; }    // «κάθε N ώρες»: a ✕ dose — its time is already in the list, only the ✕ goes
  await store.put(m._sp, m.id, { given: [...(m.given || []), local(when)].sort() }); // the pending one: given now / at that time
}
/** «✕ Δεν δόθηκε» για μία δόση: φεύγει από την αρχική, στο ιστορικό φαίνεται ως χαμένη */
export async function skipDose(m, at) {
  const k = local(at);
  if (isTimes(m)) { await store.put(m._sp, m.id, { skip: { ...(m.skip || {}), [k]: 1 } }); return; }
  await store.put(m._sp, m.id, { given: [...(m.given || []), k].sort(), skip: { ...(m.skip || {}), [k]: 1 } });     // «κάθε N ώρες»: η επόμενη μετράει από την ώρα της χαμένης
}
/** «✕ Δεν δόθηκαν»: όλες οι δόσεις που έχουν περάσει (πάνω από μισή ώρα) χωρίς ✓ γίνονται χαμένες — η αγωγή προχωράει στην επόμενη */
export async function skipLate(m, now = Date.now()) {
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const cur = all().find((x) => x.id === m.id) || m;
    const d = doses(cur, now + 24 * H).find((x) => x.given == null && !x.missed && x.at < now - 30 * 60000); if (!d) break;
    await skipDose(cur, d.at); n++;
  }
  return n;
}
export async function unskip(m, at) { const sk = { ...(m.skip || {}) }; const k = local(at); delete sk[k]; const f = { skip: sk }; if (!isTimes(m)) f.given = (m.given || []).filter((g) => g !== k); await store.put(m._sp, m.id, f); }
export async function ungive(m) {
  if (isTimes(m)) { const tk = { ...(m.taken || {}) }; const last = Object.entries(tk).sort((a, b) => (a[1] < b[1] ? 1 : -1))[0]; if (last) delete tk[last[0]]; await store.put(m._sp, m.id, { taken: tk }); return; }
  const g = (m.given || []).slice().sort(); g.pop(); await store.put(m._sp, m.id, { given: g });
}
export const phaseTxt = (p) => `${String(p.days).replace('.', ',')} ${Number(p.days) === 1 ? 'μέρα' : 'μέρες'} κάθε ${String(p.h).replace('.', ',')} ώρες`;
export const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const DAYS = ['Κυρ', 'Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ'];
const dmy = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
export const when = (t) => { const d = new Date(t), n = new Date(); const same = d.toDateString() === n.toDateString(); const tm = new Date(n); tm.setDate(n.getDate() + 1);
  return same ? `σήμερα ${hm(t)}` : d.toDateString() === tm.toDateString() ? `αύριο ${hm(t)}` : `${DAYS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm(t)}`; };
export const inTxt = (t) => { const m = Math.round((t - Date.now()) / 60000); if (m < -1) return `καθυστέρηση ${m > -60 ? -m + "'" : Math.floor(-m / 60) + ' ώρ. ' + (-m % 60) + "'"}`; if (m <= 1) return 'τώρα'; return m < 60 ? `σε ${m}'` : m < 24 * 60 ? `σε ${Math.floor(m / 60)} ώρ. ${m % 60 ? (m % 60) + "'" : ''}` : `σε ${Math.round(m / 1440)} μέρες`; };
/** «3 φορές την ημέρα (08:00 · 14:00 · 20:00) · έως 16/11/2026» */
export function schedTxt(m) {
  if (!isTimes(m)) return (m.phases || []).map(phaseTxt).join(', μετά ');
  const t = (m.times || []).slice().sort(); const wd = (m.wd || []).map(Number); const l = lastDay(m);
  const per = wd.length ? `${t.length > 1 ? t.length + ' φορές' : '1 φορά'} · ${WD.filter(([v]) => wd.includes(v)).map((x) => x[1]).join('/')}` : t.length === 1 ? '1 φορά την ημέρα' : `${t.length} φορές την ημέρα`;
  return `${per} (${t.join(' · ')})${l ? ` · έως ${dmy(l)}` : ' · συνεχίζεται'}`;
}
export const notifyTxt = (m) => (!(m.mailTo || []).length ? '' : `${m.ch === 'cal' ? '🔔' : '📧'} ${(m.mailTo || []).length > 1 ? 'και οι δύο' : m.mailTo[0]}`);

// ---- from a prescription / the doctor's note (pasted from an e-prescription page, or typed) ----
const cap = (s) => (s === s.toUpperCase() && /[A-ZΑ-Ω]/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s);
const UNIT = (w) => (/^μ[ηή]ν/.test(w) ? 'm' : /^εβδ/.test(w) ? 'w' : 'd');
/** one line (or «|»-separated part) per medicine: «DEPON OR.SO 120MG/5ML 3 φορές την ημέρα x 5 ημέρες | …»,
 *  «Βιταμίνη D 1 ml Χ 1 για 3 μήνες» → [{name, form, dose, perDay, durN, durU, notes, rx}] */
// ---- free text from the doctor («να συνεχίσει 175 T4, αλλά και Filicin πρωί φαγωμένος Δευτέρα και Πέμπτη») ----
const nrm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
const DAYW = [[/^δευ/, 1], [/^τριτ|^τρι$/, 2], [/^τεταρ|^τετ$/, 3], [/^πεμπ|^πεμ$/, 4], [/^παρασκ|^παρ$/, 5], [/^σαββ|^σαβ$/, 6], [/^κυρ/, 0]];
const TIMEW = [[/^πρωι/, '09:00'], [/^μεσημερ/, '13:00'], [/^απογευμ/, '18:00'], [/^βραδ/, '21:00']];
const FOODW = [[/^φαγωμεν|^χορτατ/, 'με φαγητό'], [/^νηστικ/, 'νηστικός/ή']];
const STOPW = /^(να|συνεχ\S*|παιρν\S*|παρ(ω|ει|εισ)|και|επισησ|αλλα|το|τη|την|τον|του|τησ|μου|ιδι(ο|α|οσ|εσ)|δοση|δοσεισ|με|μετα|πριν|για|καθε|μερα|ημερα|φορα|φορεσ|τον|υπνο|φαγητο|απο|εωσ|ωρα|στισ|στο|στη|ειπε|θα|πρεπει|ξεκιν\S*|επισ|ή|η|o|ο|συστηματικ\S*|γενικ\S*|περιπου|μονο|αν|οσο|εχει|συμπτωματ\S*|καθολου|σημερα|αυριο|ακομα|τουλαχιστον|βαλτε|δωστε|κανετε|δωστου|κανε|δωσε|του|μια|ενα)$/;
const DOSE_RE = /(\d+(?:[.,]\d+)?)\s*(?:ml|mg|gr|σταγον\S*|σταγόν\S*|πατημ\S*|πατήμ\S*|εισπνο\S*|ψεκασμ\S*|καψ\S*|κάψ\S*|δισκ\S*|scoop\S*|puffs?)(?![\/\w])/i;                  // «2 πατήματα», «20 σταγόνες», «1,5 ml»
const UNIT_W = /^(ml|mg|gr|σταγον\S*|σταγόν\S*|πατημ\S*|πατήμ\S*|εισπνο\S*|ψεκασμ\S*|καψ\S*|κάψ\S*|δισκ\S*|scoop\S*|puffs?)$/i;
/** «Γενικά … έως 50 σταγόνες το 24ωρο», «μόνο αν έχει φαγούρα», «αν πονάει»: advice, not a schedule */
const ADVICE = (s) => /24\s*ωρο|^\s*γενικ|(^|[\s:,])(μονο\s+)?αν\s/.test(nrm(s));
/** what a line says about days, times of day, food and «keeps on» — and the words left for the name */
function readWords(s) {
  const wd = new Set(), times = new Set(), notes = []; let cont = /συνεχ|ιδια δοση|ιδιο /.test(nrm(s)); const left = [];
  if (/πριν (τον |το )?υπνο/.test(nrm(s))) times.add('22:30');
  if (/καθημεριν|καθε μερα|καθε πρωι|καθε βραδ/.test(nrm(s))) cont = cont || false;
  for (const w of s.split(/[\s,]+/)) {
    const n = nrm(w).replace(/[^a-zα-ω0-9.\-]/g, ''); if (!n) continue;
    const d = DAYW.find(([re]) => re.test(n)); if (d && n.length >= 3) { wd.add(d[1]); continue; }
    const t = TIMEW.find(([re]) => re.test(n)); if (t) { times.add(t[1]); continue; }
    const f = FOODW.find(([re]) => re.test(n)); if (f) { if (!notes.includes(f[1])) notes.push(f[1]); continue; }
    if (STOPW.test(n) || UNIT_W.test(n)) continue;
    left.push(w.replace(/[,.;:!]+$/, ''));
  }
  for (const [re, t] of TIMEW) { const w = re.source.slice(1); if (new RegExp(`(καθολου|οχι)\\s+(το\\s+|τη\\s+)?${w}|${w}\\S*\\s+(καθολου|οχι)`).test(nrm(s))) times.delete(t); }
  if (times.has('22:30')) times.delete('21:00');                                     // «βράδυ πριν τον ύπνο» = one dose
  return { wd: [...wd], times: [...times].sort(), notes, cont, left };
}
/** a line with no «N φορές / x N / για N ημέρες»: still a medicine if it names days, a time of day or «συνεχίζει» */
function parseFree(s, rx) {
  if (ADVICE(s)) return null;
  const ev = nrm(s).match(/καθε\s*(\d+(?:[.,]\d+)?)\s*ωρ/);                       // «κάθε 4 ώρες» → every N hours
  const w = readWords(s.replace(/κάθε\s*\d+(?:[.,]\d+)?\s*ώρ\S*/i, '')); if (!w.wd.length && !w.times.length && !w.cont && !ev) return null;
  if (/^\s*(οχι|σταματ|διακοπ)/.test(nrm(s))) return null;                          // «Όχι B12 προς το παρόν»
  const nameW = w.left.filter((x) => /[A-Za-zΑ-Ωα-ωά-ώ]/.test(x)); const nums = w.left.filter((x) => !/[A-Za-zΑ-Ωα-ωά-ώ]/.test(x) && /\d/.test(x)); const du = s.match(DOSE_RE);
  if (!nameW.length) return null;
  const name = nameW.slice(0, 3).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
  return { name, form: null, dose: du ? du[0].replace('.', ',') : nums.join(' + ') || null, perDay: Math.max(1, w.times.length), times: w.times.length ? w.times : null, wd: w.wd, durN: null, durU: 'd', notes: w.notes.join(', ') || null, rx, cont: w.cont, every: ev ? Number(ev[1].replace(',', '.')) : null };
}
/** days / times of day / food words inside a «N φορές…» line too: out of the name, into the schedule */
function enrich(it, s) {
  const w = readWords(s); const nn = (x) => nrm(x).replace(/[^a-zα-ω0-9]/g, '');
  const drop = new Set(s.split(/[\s,]+/).filter((x) => { const n = nn(x); return DAYW.some(([re]) => re.test(n) && n.length >= 3) || TIMEW.some(([re]) => re.test(n)) || FOODW.some(([re]) => re.test(n)); }).map(nn));
  const nm = it.name.split(/\s+/).filter((x) => !drop.has(nn(x))).join(' '); if (nm) it.name = nm;
  if (w.wd.length) it.wd = w.wd;
  if (w.times.length && w.times.length === it.perDay) it.times = w.times;
  if (w.notes.length) it.notes = [it.notes, ...w.notes].filter(Boolean).join(', ');
  return it;
}
export function parseRx(text) {
  const out = []; let rx = null; let prevTxt = '';                                   // prevTxt: the line before, when the schedule comes on its own line («Fucicort» ↵ «2 φορές την ημέρα…»)
  for (const ln of String(text || '').replace(/(\d+)\s*[-–]\s*(\d+)\s*(ημέρ|μέρ|εβδ|μήν|μην)/gi, '$2 $3').split('\n')) for (const raw of ln.split(/\||;|,?\s+αλλά\s+|,?\s+αλλα\s+|\.\s+(?=[Α-ΩA-Z])/)) {   // sentences too: «…, αλλά …»   // «2-3 ημέρες» → the upper bound
    const r = raw.match(/Συνταγή\s*(\d{6,})/i); if (r) rx = r[1];
    const s = raw.replace(/\[?Συνταγή\s*\d{6,}\]?(\([^)]*\))?/gi, '').trim(); if (!s) continue; let perDay = null, durN = null, durU = 'd', notes = '';
    let f = s.match(/(\d+)\s*φορ(?:ές|ες|ά|α)\s*(?:την|τη)?\s*(?:ημέρα|μέρα|ημερησίως)/i);
    let cut = f ? f.index : -1;
    if (f) perDay = Number(f[1]);
    else { f = s.match(/(?:^|\s)[xχΧ×]\s*(\d+)(?![\d.,]|\s*(?:ημέρ|μέρ|εβδ|μήν|μην))/i); if (f) { perDay = Number(f[1]); cut = f.index; } }
    const du = s.match(/(?:(?:^|\s)[xχΧ×]|για)\s*(\d+)\s*(ημέρ\S*|μέρ\S*|εβδομ\S*|μήν\S*|μην\S*)/i);
    if (du) { durN = Number(du[1]); durU = UNIT(du[2].toLowerCase()); notes = s.slice(du.index + du[0].length).replace(/^[\s,.;:-]+/, '').trim(); if (cut < 0 || du.index < cut) cut = du.index; }
    if (ADVICE(s)) { prevTxt = ''; continue; }
    if (!perDay && !durN) { const fr = parseFree(s, rx); if (fr) { out.push(fr); prevTxt = ''; } else prevTxt = s; continue; }                                    // not a medicine line (maybe the name for the next one)
    let head = (cut >= 0 ? s.slice(0, cut) : s).trim();
    if (!/[A-Za-zΑ-Ωα-ωά-ώ]{3,}/.test(head) && prevTxt) head = prevTxt.replace(/^(μια|μία|ένα|ενα|μιά|βάλτε|βαλτε|δώστε|δωστε|να\s+του\s+δώσετε)\s+/i, '').replace(/[.!;]+$/, '').trim();
    prevTxt = '';
    const dm = head.match(/(\d+(?:[.,]\d+)?\s*(?:ml|mg|gr|g|σταγόνες|ψεκασμ\S*|εισπνο\S*|δισκ\S*|κάψ\S*|scoop\S*))\s*$/i);
    const da = dm ? null : s.match(DOSE_RE); const dose = dm ? dm[1].replace('.', ',') : da ? da[0].replace('.', ',') : null; const h2 = (dm ? head.slice(0, dm.index) : da ? head.replace(da[0], ' ') : head).trim();
    const words = h2.split(/\s+/); let i = 0; const nm = [];
    for (; i < words.length; i++) { if (i > 0 && /[\d.\/]/.test(words[i])) break; nm.push(words[i]); }
    const nm2 = nm.map((w) => (/^(ή|και|η)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)));
    const ev = !perDay && nrm(s).match(/καθε\s*(\d+(?:[.,]\d+)?)\s*ωρ/);
    out.push(enrich({ name: cap(nm2.join(' ')) || h2, form: words.slice(i).join(' ') || null, dose, perDay: perDay || 1, durN, durU, notes: notes || null, rx, every: ev ? Number(ev[1].replace(',', '.')) : null }, s));
  }
  return out;
}
/** an active medicine of the same person with the same name (first word), for «συνεχίζει» / no doubles */
export function existing(p, who) {
  const k = nrm(p.name).split(/\s+/)[0]; if (!k) return null;
  return active().find((m) => (!who || !m.who || nrm(m.who).split(/\s+/)[0] === nrm(who).split(/\s+/)[0]) && nrm(m.name).split(/\s+/)[0] === k) || null;
}
/** a «times» medicine starting at `from` (first dose the first set time from then on) */
export function fromRx(p, who, from = Date.now()) {
  if (p.every) { const days = p.durN ? (p.durU === 'm' ? 30 : p.durU === 'w' ? 7 : 1) * p.durN : 3;   // no duration said: 3 days, change it after
    return { name: p.name, form: p.form, who, dose: p.dose, mode: 'every', start: local(from), phases: [{ days, h: p.every }], notes: p.notes, rx: p.rx, track: true }; }
  return { name: p.name, form: p.form, who, dose: p.dose, mode: 'times', times: p.times || DEF_TIMES[Math.min(6, p.perDay)] || DEF_TIMES[1], wd: p.wd || [], start: local(from), durN: p.durN, durU: p.durU, until: null, notes: p.notes, rx: p.rx, track: true };
}
