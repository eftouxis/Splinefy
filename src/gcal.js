// Google Calendar (read only): the private lessons in the calendar («Όνομα», «Όνομα - Γ΄ Λυκείου» …) are compared with the
// lessons of the app; differences (other time, other duration, moved / extra lesson, not in the calendar) become suggestions
// — other time / day / duration, a new lesson and a lesson missing from the calendar (or «❌» cancelled there) are applied by themselves (new + cancelled with ↶, «↶ Όλα» for many); nothing is asked. Nothing before «sync from» is touched.
import * as store from './store.js';
import * as L from './lessons.js';
import { today, addDays, norm } from './util.js';
import * as RM from './remind.js';
import * as X from './calendar.js';
import { planOps } from './lesplan.js';

const GIS = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
let token = null, tokenExp = 0, client = null;

export const pref = () => store.records('pref', [L.LSP]).find((r) => r.id === 'gcal') || {};
export const setPref = (fields) => store.put(L.LSP, 'gcal', { type: 'pref', ...fields });
export const connected = () => !!pref().from && (!!pref().client || viaScript());
export const hasToken = () => !!token && Date.now() < tokenExp - 60000;
// χωρίς σύνδεση Google: το δικό σου Apps Script («Splinefy υπενθυμίσεις», tools/reminders-gas.js) δίνει τα γεγονότα του ημερολογίου
// με το μυστικό κλειδί — έτσι ο έλεγχος γίνεται μόνος του σε κάθε άνοιγμα. Παλιά έκδοση του script → ξανά με σύνδεση Google.
let scriptOld = false;
export const viaScript = () => !scriptOld && !!RM.pref().url && !!RM.pref().key;
export let last = { via: '', at: 0 };            // ο τελευταίος έλεγχος: μέσω script ή σύνδεσης Google (για τις Ρυθμίσεις)
export const scriptIsOld = () => scriptOld;
export const canAuto = () => connected() && (viaScript() || hasToken());
async function scriptEvents(cal, from, to) {
  const r = RM.pref(); const q = new URLSearchParams({ k: r.key, cal, from, to });
  const res = await fetch(`${r.url}?${q}`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`script ${res.status}`);
  const txt = await res.text(); let j; try { j = JSON.parse(txt); } catch (_) { scriptOld = true; return null; }     // παλιά έκδοση: απαντά μόνο «εντάξει»
  if (j.err) throw new Error(j.err === 'forbidden' ? 'λάθος κλειδί του script' : j.err === 'nocal' ? `δεν βρέθηκε το ημερολόγιο «${cal}»` : j.err);
  return (j.ev || []).map((e) => ({ summary: e.s, location: e.l || '', start: { dateTime: e.a }, end: { dateTime: e.b } }));
}

const load = () => new Promise((res, rej) => {
  if (window.google?.accounts?.oauth2) return res();
  const s = document.createElement('script'); s.src = GIS; s.onload = res; s.onerror = () => rej(new Error('δεν φορτώθηκε η σύνδεση Google')); document.head.appendChild(s);
});
/** Google sign-in popup (must come from a tap); afterwards it is silent for about an hour */
export async function signIn(prompt = '') {
  await load();
  const cid = pref().client; if (!cid) throw new Error('λείπει το Client ID');
  return new Promise((res, rej) => {
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: SCOPE, ...(pref().hint ? { hint: pref().hint } : {}),     // known account → no account picker, the window closes by itself
      callback: (r) => { if (r.error) return rej(new Error(r.error)); token = r.access_token; tokenExp = Date.now() + (Number(r.expires_in) || 3600) * 1000; try { localStorage.setItem('gtok', JSON.stringify([token, tokenExp])); } catch (_) { /* */ } res(); },
      error_callback: (e) => rej(new Error(e?.message || e?.type || 'ακυρώθηκε')),
    });
    client.requestAccessToken({ prompt });
  });
}
try { const [t, e] = JSON.parse(localStorage.getItem('gtok') || '[]'); if (t && e > Date.now()) { token = t; tokenExp = e; } } catch (_) { /* */ }     // kept across app restarts while valid

async function g(path) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401) { token = null; throw new Error('χρειάζεται ξανά σύνδεση Google'); }
  if (!r.ok) throw new Error(`Google ${r.status}`);
  return r.json();
}
export async function calendars() {
  const l = (await g('/users/me/calendarList?minAccessRole=reader')).items || [];
  const me = l.find((c) => c.primary)?.id; if (me && pref().hint !== me) setPref({ hint: me });
  return l;
}
async function events(calId, from, to) {
  let out = [], page = '';
  do {
    const q = new URLSearchParams({ timeMin: new Date(from + 'T00:00:00').toISOString(), timeMax: new Date(to + 'T23:59:59').toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', ...(page ? { pageToken: page } : {}) });
    const j = await g(`/calendars/${encodeURIComponent(calId)}/events?${q}`); out = out.concat(j.items || []); page = j.nextPageToken || '';
  } while (page);
  return out.filter((e) => e.status !== 'cancelled' && e.start?.dateTime && e.end?.dateTime);
}

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** which student an event is: «Όνομα», «Όνομα - Γ΄ Λυκείου», «Όνομα - IB» (school periods, breaks etc. match nobody).
 *  «Όνομα στο ημερολόγιο» (s.cal) wins: the whole title or its first part. Two students with the same name →
 *  the one without such a name (e.g. a one-off «Όνομα Γ Λυκείου» does not steal the regular «Όνομα»). */
const key = (x) => norm(x).replace(/[^a-z0-9α-ω]+/g, ' ').trim();
const ckey = (x) => norm(x).replace(/[΄'’`΄.]/g, '').replace(/\s+/g, ' ').trim();   // τίτλος ημερολογίου: η παύλα μετράει («Όνομα - Γ΄» ≠ «Όνομα Γ»)
function studentOf(title, list, loc = '') {
  const first = String(title || '').split(/\s[-–—|]\s|,|\(/)[0], t = key(first); if (!t) return null;
  // ίδιος τίτλος σε δύο μαθητές → ξεχωρίζει από την «Τοποθεσία» του γεγονότος (📍 Διεύθυνση του μαθητή)
  const byAddr = (l) => { const lk = key(loc); if (l.length < 2 || !lk) return l; const m = l.filter((s) => s.addr && lk.includes(key(s.addr))); return m.length ? m : l.filter((s) => !s.addr); };
  const byCal = byAddr(list.filter((s) => s.cal && [ckey(title), ckey(first)].includes(ckey(s.cal))));
  if (byCal.length === 1) return byCal[0];
  let hit = list.filter((s) => [s.name, s.full, L.label(s)].filter(Boolean).some((n) => key(n) === t));
  if (hit.length > 1) { const m = byAddr(hit); if (m.length === 1) return m[0]; }
  if (hit.length > 1) { const act = hit.filter((s) => L.isActive(s)); if (act.length) hit = act; }   // ένας παλιός συνονόματος δεν μπερδεύει
  if (hit.length > 1) hit = hit.filter((s) => !s.cal);
  return hit.length === 1 ? hit[0] : null;
}

/** τίτλος που δεν ταιριάζει με κανέναν, αλλά μοιάζει με μαθητή (ένα γράμμα διαφορά· δύο σε μεγάλα ονόματα) → ο μαθητής */
export function nearOf(title, list) {
  const t = key(String(title || '').split(/\s[-–—|]\s|,|\(/)[0]); if (t.length < 3) return null;
  const hit = list.filter((s) => [s.name, s.full, s.cal, L.label(s)].filter(Boolean).some((n) => { const k = key(n), m = Math.min(k.length, t.length); return m >= 3 && k !== t && dist(k, t) <= (m >= 8 ? 2 : 1); }));
  return hit.length === 1 ? hit[0] : null;
}
/** πόσα γράμματα διαφέρουν (και δύο διπλανά που άλλαξαν θέση = 1) */
function dist(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9; const D = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) D[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) D[i][j] = Math.min(D[i][j], D[i - 2][j - 2] + 1);
  }
  return D[a.length][b.length];
}
/** τίτλοι του τελευταίου ελέγχου που μοιάζουν με μαθητή: [{t: τίτλος, stu, d, time, n: πόσες φορές}] */
export let near = [];
const notNear = () => new Set(pref().nonear || []);
export async function dropNear(t) { near = near.filter((x) => x.t !== t); await setPref({ nonear: [...notNear(), t].slice(-100) }); }

/** είναι μάθημα; (τίτλος συμβάντος = μαθητής, όπως στον έλεγχο του ημερολογίου) — για να μη θεωρηθεί έξοδο */
export const isLesson = (title, loc = '') => L.hasLessons() && !!studentOf(title, [...L.students(), ...(L.archive() || [])], loc);
// ακυρωμένο στο ημερολόγιο: «❌ Όνομα» (από το 📅) ή «ΑΚΥΡΩΘΗΚΕ: Όνομα»
const XP = /^\s*(?:❌|ακυρ[ωώ]θ[ηή]κε\s*:)\s*/i;
/** suggestions: [{key, stu, d, kind:'time'|'add'|'gone', h, time, was}] */
export async function check() {
  const p = pref(); if (!connected()) throw new Error('δεν έχει ρυθμιστεί');
  // ένας μήνας πίσω και ένας μπροστά (όλα περνάνε μόνα τους)
  const t = today(); const from = [p.from, addDays(t, -31)].sort()[1], to = addDays(t, 31);
  let raw = viaScript() ? await scriptEvents(p.cal || 'Εργασία', from, to) : null; let via = raw ? 'script' : 'google';
  if (!raw) {
    if (!hasToken()) throw new Error('χρειάζεται σύνδεση Google');
    const cals = await calendars(); const cal = cals.find((c) => norm(c.summary || '') === norm(p.cal || 'Εργασία')) || null;
    if (!cal) throw new Error(`δεν βρέθηκε το ημερολόγιο «${p.cal || 'Εργασία'}»`);
    raw = await events(cal.id, from, to);
  }
  last = { via, at: Date.now() };
  // όχι μόνο οι «ενεργοί»: ένας περιστασιακός μαθητής (χωρίς πρόγραμμα) βρίσκεται κι όταν ξανακάνετε μάθημα μετά από μήνες
  const stus = L.students().filter((s) => !(s.end && s.end < from) && !(s.start && s.start > to));
  // «❌ Όνομα» = ακυρωμένο από το 📅 Ημερολόγιο: μετράει σαν να λείπει (ο μαθητής όμως «υπάρχει» στο ημερολόγιο)
  const evAll = raw.map((e) => { const a = new Date(e.start.dateTime), b = new Date(e.end.dateTime); const t = String(e.summary || ''); const st = studentOf(t.replace(XP, ''), stus, e.location); return st && { stu: st.id, d: ymd(a), h: Math.round(((b - a) / 36e5) * 1e6) / 1e6, time: `${hm(a)}–${hm(b)}`, title: t, x: XP.test(t) }; }).filter(Boolean);
  // δύο μαθήματα του ίδιου μαθητή την ίδια μέρα = ένα, με τις ώρες και των δύο
  const by = new Map(); for (const e of evAll) if (!e.x) { const k = `${e.stu}|${e.d}`, o = by.get(k); if (o) { o.h = Math.round((o.h + e.h) * 1e6) / 1e6; o.time = L.joinTimes(o.time, e.time); } else by.set(k, { ...e }); }
  const ev = [...by.values()];
  // τίτλοι που μοιάζουν με μαθητή αλλά δεν ταίριαξαν: φαίνονται στην κάρτα, και το μάθημα εκείνης της μέρας δεν ακυρώνεται
  const no = notNear(), nr = new Map(), nearDay = new Set();
  for (const e of raw) { const tt = String(e.summary || '').trim(); if (XP.test(tt) || no.has(tt) || studentOf(tt, stus, e.location)) continue; const s = nearOf(tt, stus); if (!s) continue;
    const a = new Date(e.start.dateTime), d = ymd(a); nearDay.add(`${s.id}|${d}`); const o = nr.get(tt); if (o) o.n++; else nr.set(tt, { t: tt, stu: s.id, d, time: hm(a), n: 1 }); }
  near = [...nr.values()];
  const ign = new Set(p.ign || []); const out = [];
  const seenStu = new Set(evAll.map((e) => e.stu));
  for (const s of stus) {
    const mine = ev.filter((e) => e.stu === s.id); const ls = L.lessons({ stu: s.id, from, to, all: true });
    for (const e of mine) {
      if (waits(s.id, e.d)) continue;            // άλλαξε στην εφαρμογή και δεν γράφτηκε ακόμα στο ημερολόγιο
      const l = ls.find((x) => x.d === e.d);
      if (!l || !(l.h > 0)) out.push({ stu: s.id, d: e.d, kind: 'add', h: e.h, time: e.time, was: null, occ: !L.slots(s.id).length || null });   // occ: χωρίς πρόγραμμα → μπαίνει μόνο του
      else if (Math.abs(l.h - e.h) > 0.01 || L.startsOf(l.time).join() !== L.startsOf(e.time).join()) out.push({ stu: s.id, d: e.d, kind: 'time', h: e.h, time: e.time, was: { h: l.h, time: l.time || '' } });
    }
    if (!seenStu.has(s.id)) continue;            // a student who is not in the calendar at all: no «not found» guesses
    for (const l of ls) if (l.h > 0 && !waits(s.id, l.d) && !nearDay.has(`${s.id}|${l.d}`) && !mine.some((e) => e.d === l.d)) out.push({ stu: s.id, d: l.d, kind: 'gone', h: 0, time: '', was: { h: l.h, time: l.time || '' } });
  }
  // μεταφορά: νέο μάθημα στο ημερολόγιο + λείπει μάθημα του προγράμματος του ίδιου μαθητή, ως 7 μέρες απόσταση → μία πρόταση «μεταφορά»
  for (const a of out.filter((x) => x.kind === 'add')) {
    const g = out.filter((x) => x.kind === 'gone' && x.stu === a.stu && !x.used && Math.abs(Date.parse(x.d) - Date.parse(a.d)) <= 7 * 864e5)
      .sort((x, y) => Math.abs(Date.parse(x.d) - Date.parse(a.d)) - Math.abs(Date.parse(y.d) - Date.parse(a.d)))[0];
    if (g) { g.used = 1; a.kind = 'move'; a.from = g.d; a.was = g.was; }
  }
  for (let i = out.length - 1; i >= 0; i--) if (out[i].used) out.splice(i, 1);
  return out.map((x) => ({ ...x, key: `${x.stu}|${x.d}|${x.kind}|${Math.round(x.h * 100) / 100}|${x.time}` })).filter((x) => !ign.has(x.key)).sort((a, b) => (a.d < b.d ? -1 : 1));
}
const setLx = (id, fields) => store.put(L.LSP, id, fields);
/** accept: the lesson of that day takes the calendar's hours / time (or «did not happen») */
export async function apply(x) {
  if (waits(x.stu, x.d) || (x.from && waits(x.stu, x.from))) return false;      // το άλλαξες όσο έτρεχε ο έλεγχος: μετράει η δική σου αλλαγή
  if (x.kind === 'move') {
    await store.batch(async () => {
      await setLx(`lx:${x.stu}:${x.from}`, { type: 'lx', stu: x.stu, d: x.from, h: 0, time: null, mvTo: x.d });
      await setLx(`lx:${x.stu}:${x.d}`, { type: 'lx', stu: x.stu, d: x.d, h: x.h, time: x.time || null, mv: x.from });
    }, 'Μεταφορά μαθήματος από το ημερολόγιο');
    return;
  }
  if (x.kind === 'gone' || x.kind === 'add') { const r = store.anyRecord(L.LSP, `lx:${x.stu}:${x.d}`); x.prev = r && !r._x ? { h: r.h ?? null, time: r.time ?? null } : null; }
  await setLx(`lx:${x.stu}:${x.d}`, { type: 'lx', stu: x.stu, d: x.d, h: x.h, time: x.time || null });
}
/** ↶ σε ακύρωση ή νέο μάθημα που πέρασε μόνο του: γυρίζει όπως ήταν και δεν ξαναπερνάει (ίδιο γεγονός) */
export async function undo(x) {
  const id = `lx:${x.stu}:${x.d}`;
  const v = x.prev || (x.kind === 'add' ? { h: 0, time: null } : { h: x.was.h, time: x.was.time || null });   // νέο → φεύγει (ή ξανά ακυρωμένο)              // όχι διαγραφή: ένα σβησμένο lx δεν ξαναζωντανεύει με put
  await setLx(id, { type: 'lx', stu: x.stu, d: x.d, h: v.h, time: v.time });
  await ignore(x);
}
export async function ignore(x) { const p = pref(); await setPref({ ign: [...(p.ign || []), x.key].slice(-400) }); }
export { studentOf };   // για δοκιμές

// ---------- εφαρμογή → ημερολόγιο: ό,τι αλλάζεις σε μάθημα γράφεται και στο Google (μέσω script) ----------
// Εγγραφή 'gout' ανά μαθητή: days {μέρα: πότε άλλαξε}. Όσο μια μέρα είναι εδώ, ο έλεγχος του ημερολογίου δεν την αγγίζει.
// Αρνητικό = περιμένει: μάθημα που δεν υπάρχει ακόμα στο ημερολόγιο και είναι πάνω από έναν μήνα μπροστά (γράφεται όταν πλησιάσει), ή δεν έχει ώρα.
// Τίποτα δεν σβήνεται από το ημερολόγιο: μάθημα που δεν θα γίνει παίρνει «❌», όπως από το 📅.
export const canWrite = () => L.hasLessons() && connected() && viaScript();
const outRec = (stu) => store.records('gout', [L.LSP]).find((r) => r.stu === stu) || null;
let grace = {}; try { grace = JSON.parse(localStorage.getItem('gcal.grace') || '{}') || {}; } catch (_) { /* */ }     // μόλις γράφτηκαν: το Google μπορεί για λίγο να δίνει ακόμα τα παλιά
const graced = (k) => grace[k] > Date.now();
export const waits = (stu, d) => !!outRec(stu)?.days?.[d] || graced(`${stu}|${d}`);
const lowDay = () => [pref().from || '0000', addDays(today(), -31)].sort()[1];
function snap(stu) {
  const m = new Map(); for (const l of L.lessons({ ...(stu ? { stu } : {}), from: lowDay() })) if (!L.student(l.stu)?.archived) m.set(`${l.stu}|${l.d}`, `${Math.round(l.h * 60)}|${L.startsOf(l.time)}`);
  return m;
}
/** τρέχει μια αλλαγή σου και σημειώνει ποιες μέρες του μαθητή (ή όλων, stu = null) άλλαξαν, για να γραφτούν στο ημερολόγιο. {r, n} */
export async function track(stu, fn) {
  if (!canWrite()) return { r: await fn(), n: 0 };
  const a = snap(stu), r = await fn(), b = snap(stu); const by = new Map(); let n = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) if (a.get(k) !== b.get(k)) { const [s, d] = k.split('|'); if (!by.has(s)) by.set(s, {}); by.get(s)[d] = Date.now(); n++; }
  for (const [s, days] of by) if (L.student(s)) await store.put(L.LSP, `gout:${s}`, { type: 'gout', stu: s, days: { ...(outRec(s)?.days || {}), ...days }, dev: store.state.device });
  return { r, n };
}
const at = (d, hhmm) => new Date(`${d}T${hhmm}:00`).getTime();
/** πότε γίνεται το μάθημα: [[έναρξη, λήξη] ms …]· χωρίς ώρα → η ώρα του γεγονότος που υπάρχει, αλλιώς null */
function spans(l, live) {
  const st = L.startsOf(l.time);
  if (st.length > 1) {
    const p = String(l.time).split('·').map((x) => x.match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/)).filter(Boolean).map((m) => [at(l.d, `${m[1].padStart(2, '0')}:${m[2]}`), at(l.d, `${m[3].padStart(2, '0')}:${m[4]}`)]);
    if (p.length === st.length && Math.abs(p.reduce((s, [a, b]) => s + b - a, 0) - l.h * 36e5) < 6e4) return p;
  }
  const a = st.length ? at(l.d, st[0]) : live[0] ? +new Date(live[0].a) : null;
  return a == null ? null : [[a, a + Math.round(l.h * 60) * 6e4]];
}
async function workCal() {
  if (!X.cals.length) await X.loadCals();
  const name = norm(pref().cal || 'Εργασία'); const cal = X.cals.find((c) => norm(c.name) === name) || (await X.loadCals()).find((c) => norm(c.name) === name);
  if (!cal) throw new Error(`δεν βρέθηκε το ημερολόγιο «${pref().cal || 'Εργασία'}»`);
  return cal;
}
/** γράφει στο Google ό,τι περιμένει· επιστρέφει πόσα γεγονότα άλλαξαν. Ό,τι αποτύχει μένει για την επόμενη φορά */
export async function push() {
  if (!canWrite()) return 0;
  const t = today(), low = lowDay(), hi = addDays(t, 31), now = Date.now(), mine = store.state.device;
  // άλλη συσκευή έκανε την αλλαγή: πρώτα εκείνη (μία ώρα· για όσα περιμένουν, μία μέρα), να μη γραφτεί δύο φορές
  const due = (r, d, ts) => (ts > 0 ? r.dev === mine || now - ts > 36e5 : d <= (r.dev === mine ? hi : addDays(hi, -1)));
  const jobs = store.records('gout', [L.LSP]).filter((r) => r.days && L.student(r.stu)).map((r) => ({ r, ds: Object.entries(r.days).filter(([d, ts]) => d < low || due(r, d, ts)).map(([d]) => d).sort() })).filter((j) => j.ds.length);
  if (!jobs.length) return 0;
  const cal = await workCal();
  const all = jobs.flatMap((j) => j.ds); const top = [...all, hi].sort().pop();
  const evs = (await X.readCal(cal.id, addDays(t, -38), addDays(top, 7))).filter((e) => !e.ad); const stus = L.students();
  const own = new Map(); for (const e of evs) { const s = studentOf(X.title(e), stus, e.l); if (s) (own.get(s.id) || own.set(s.id, []).get(s.id)).push({ e, d: ymd(new Date(e.a)), x: X.isX(e) }); }
  let wrote = 0, err = null;
  for (const { r, ds } of jobs) {
    const st = L.student(r.stu), mineEv = own.get(r.stu) || []; const extra = [], miss = [], wait = new Set(), fail = new Set();
    for (const d of ds) {
      if (d < low) continue;
      const live = mineEv.filter((m) => m.d === d && !m.x).sort((a, b) => (a.e.a < b.e.a ? -1 : 1)); const l = L.lessons({ stu: r.stu, from: d, to: d })[0];
      if (r.days[d] < 0 && live.length) continue;                       // μπήκε στο μεταξύ στο ημερολόγιο: μετράει εκείνο
      const want = l ? spans(l, live.map((m) => m.e)) : []; if (!want) { wait.add(d); continue; }
      const left = [...live];
      for (const [a, b] of want) { const i = left.findIndex((m) => Math.abs(+new Date(m.e.a) - a) < 6e4 && Math.abs(+new Date(m.e.b) - b) < 6e4); if (i >= 0) left.splice(i, 1); else miss.push({ d, a, b, mv: l.mv }); }
      extra.push(...left);
    }
    // μετακίνηση αντί για «❌ + νέο»: ίδια μέρα → δηλωμένη μεταφορά → ίδια εβδομάδα → το πιο κοντινό, ως 7 μέρες
    const gap = (m, x) => Math.abs(Date.parse(m.d) - Date.parse(x.d)) / 864e5; const ops = [];
    for (const ok of [(m, x) => m.d === x.d, (m, x) => m.mv === x.d, (m, x) => L.isoWeekStart(m.d) === L.isoWeekStart(x.d), (m, x) => gap(m, x) <= 7]) for (const m of miss) {
      if (m.done) continue; const c = extra.filter((x) => !x.done && ok(m, x)).sort((x, y) => gap(m, x) - gap(m, y))[0]; if (!c) continue;
      m.done = c.done = 1; ops.push({ ds: [m.d, c.d], run: () => X.move(c.e, new Date(m.a).toISOString(), new Date(m.b).toISOString()) });
    }
    for (const x of extra) if (!x.done) ops.push({ ds: [x.d], run: () => X.cancel(x.e, true) });
    // μαθητής που δεν γράφεται στο ημερολόγιο: ούτε τώρα (ένα μόνο γεγονός θα έκανε τα υπόλοιπα μαθήματά του να φαίνονται ακυρωμένα)
    const off = !mineEv.some((m) => m.d >= low && m.d <= hi) && L.lessons({ stu: r.stu, from: low, to: hi }).some((l) => !r.days[l.d]);
    const like = [...mineEv].sort((a, b) => (a.e.a < b.e.a ? 1 : -1))[0]?.e;
    const title = like ? X.title(like) : [st.cal, L.label(st), st.name, st.full].filter(Boolean).find((n) => studentOf(n, stus, st.addr || '') === st) || st.full || st.name;
    for (const m of miss) {
      if (m.done) continue; const a = new Date(m.a).toISOString(), b = new Date(m.b).toISOString();
      const c = mineEv.find((x) => x.x && !x.done && x.d === m.d);      // είχε ακυρωθεί εκεί: ξαναζωντανεύει
      if (c) { c.done = 1; ops.push({ ds: [m.d], run: async () => { const e = await X.cancel(c.e, false); if (+new Date(e.a) !== m.a || +new Date(e.b) !== m.b) await X.move(e, a, b); } }); }
      else if (off) continue;
      else if (m.d > hi) wait.add(m.d);
      else ops.push({ ds: [m.d], run: () => X.save(null, { cal: cal.id, s: title, l: like?.l || st.addr || '', n: '', ad: 0, a, b }) });
    }
    const res = await X.pool(ops, (o) => o.run(), 3);
    res.forEach((q, i) => { if (q.status === 'fulfilled') wrote++; else { err = err || q.reason; ops[i].ds.forEach((d) => fail.add(d)); } });
    const cur = { ...(outRec(r.stu)?.days || {}) };
    for (const d of ds) { if (cur[d] !== r.days[d] || fail.has(d)) continue; if (wait.has(d)) cur[d] = -Math.abs(cur[d]); else { delete cur[d]; grace[`${r.stu}|${d}`] = Date.now() + 3 * 6e4; } }      // άλλαξε ξανά όσο γραφόταν → μένει
    await store.put(L.LSP, `gout:${r.stu}`, { days: Object.keys(cur).length ? cur : null });
  }
  for (const k of Object.keys(grace)) if (!graced(k)) delete grace[k];
  try { localStorage.setItem('gcal.grace', JSON.stringify(grace)); } catch (_) { /* */ }
  if (err) throw err;
  return wrote;
}

// ---------- 🗓 επαναλαμβανόμενα συμβάντα → πρόγραμμα του μαθητή ----------
const PLAN = 'gcal.planAt';
export const planDue = () => { try { return Date.now() - Number(localStorage.getItem(PLAN) || 0) > 6 * 36e5; } catch (_) { return true; } };
/** το πρόγραμμα κάθε μαθητή γίνεται όπως τα επαναλαμβανόμενα του ημερολογίου, από σήμερα και πέρα (όχι με track(): η πηγή είναι το ημερολόγιο). Επιστρέφει τι άλλαξε */
export async function syncPlan() {
  if (!canWrite()) return [];
  const t = today(), to = addDays(t, 70), cal = await workCal(), stus = L.students();
  const ev = (await X.readCal(cal.id, addDays(t, -31), to)).filter((e) => !e.ad).map((e) => { const s = studentOf(e.s.replace(XP, ''), stus, e.l); const a = new Date(e.a), b = new Date(e.b); return s && { stu: s.id, d: ymd(a), h: Math.round(((b - a) / 36e5) * 1e6) / 1e6, time: `${hm(a)}–${hm(b)}`, x: XP.test(e.s), r: !!e.r }; }).filter(Boolean);
  // δικές σου αλλαγές που δεν γράφτηκαν (ή μόλις γράφτηκαν): ο μαθητής μένει για την επόμενη φορά
  const busy = (stu) => Object.values(outRec(stu)?.days || {}).some((ts) => ts > 0) || Object.keys(grace).some((k) => k.startsWith(`${stu}|`) && graced(k));
  const l = planOps(ev, to, busy, waits);
  for (const x of l) {
    await store.putMany(L.LSP, x.ops, { quiet: true });
    // αλλαγές μιας μέρας που είναι πια ίδιες με το πρόγραμμα δεν χρειάζονται (αλλιώς θα έμεναν «έκτακτο» ή «μεταφορά»)
    if (x.clean) for (const r of store.records('lx', [L.LSP])) if (r.stu === x.stu && r.d >= x.clean.from && r.d <= x.clean.to && L.wdOf(r.d) === x.wd && L.onWeek(x.clean, r.d) && r.v == null && Math.abs((r.h || 0) - x.h) < 1 / 60 + 1e-9 && L.startsOf(r.time).join() === L.startsOf(x.time).join() && L.holidayOn(r.d)?.kind !== 'αργία') await store.del(L.LSP, r.id, { quiet: true });
  }
  try { if (!stus.some((s) => busy(s.id))) localStorage.setItem(PLAN, String(Date.now())); } catch (_) { /* */ }
  return l;
}

/** 🥗 Διατροφή: προπονήσεις και εξορμήσεις από το κύριο ημερολόγιο (λέξεις στον τίτλο). Επιστρέφει [{d, time, from, to, title, kind:'train'|'out'}] */
export async function activities(from, to, train = [], out = []) {
  if (!hasToken()) throw new Error('χρειάζεται σύνδεση Google');
  const cals = await calendars(); const cal = cals.find((c) => c.primary); if (!cal) return [];
  let items = [], page = '';
  do {
    const q = new URLSearchParams({ timeMin: new Date(from + 'T00:00:00').toISOString(), timeMax: new Date(to + 'T23:59:59').toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', ...(page ? { pageToken: page } : {}) });
    const j = await g(`/calendars/${encodeURIComponent(cal.id)}/events?${q}`); items = items.concat(j.items || []); page = j.nextPageToken || '';
  } while (page);
  const has = (t, l) => l.some((k) => k && norm(t).includes(norm(k)));
  return items.filter((e) => e.status !== 'cancelled').map((e) => {
    const t = e.summary || ''; const kind = has(t, train) ? 'train' : has(t, out) ? 'out' : null; if (!kind) return null;
    if (e.start?.dateTime) { const a = new Date(e.start.dateTime), b = new Date(e.end.dateTime); return { d: ymd(a), from: hm(a), to: hm(b), time: `${hm(a)}–${hm(b)}`, title: t, kind }; }
    return { d: e.start?.date, from: null, to: null, time: 'όλη μέρα', title: t, kind };
  }).filter(Boolean);
}
