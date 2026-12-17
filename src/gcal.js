// Google Calendar (read only): the private lessons in the calendar («Όνομα», «Όνομα - Γ΄ Λυκείου» …) are compared with the
// lessons of the app; differences (other time, other duration, moved / extra lesson, not in the calendar) become suggestions
// — other time / day / duration, a new lesson and a lesson missing from the calendar (or «❌» cancelled there) are applied by themselves (new + cancelled with ↶, «↶ Όλα» for many); nothing is asked. Nothing before «sync from» is touched.
import * as store from './store.js';
import * as L from './lessons.js';
import { today, addDays, norm } from './util.js';
import * as RM from './remind.js';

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
const startOf = (time) => (String(time || '').match(/(\d{1,2})[:.](\d{2})/) || []).slice(1, 3).map((x) => x.padStart(2, '0')).join(':');
/** which student an event is: «Όνομα», «Όνομα - Γ΄ Λυκείου», «Όνομα - IB» (school periods, breaks etc. match nobody).
 *  «Όνομα στο ημερολόγιο» (s.cal) wins: the whole title or its first part. Two students with the same name →
 *  the one without such a name (e.g. a one-off «Κωνσταντίνος Γ Λυκείου» does not steal the regular Κωνσταντίνος). */
const key = (x) => norm(x).replace(/[^a-z0-9α-ω]+/g, ' ').trim();
const ckey = (x) => norm(x).replace(/[΄'’`΄.]/g, '').replace(/\s+/g, ' ').trim();   // τίτλος ημερολογίου: η παύλα μετράει («Κ. - Γ΄ Λυκείου» ≠ «Κ. Γ Λυκείου»)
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

/** είναι μάθημα; (τίτλος συμβάντος = μαθητής, όπως στον έλεγχο του ημερολογίου) — για να μη θεωρηθεί έξοδο */
export const isLesson = (title, loc = '') => L.hasLessons() && !!studentOf(title, [...L.students(), ...(L.archive() || [])], loc);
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
  const XP = /^\s*❌\s*/; const evAll = raw.map((e) => { const a = new Date(e.start.dateTime), b = new Date(e.end.dateTime); const t = String(e.summary || ''); const st = studentOf(t.replace(XP, ''), stus, e.location); return st && { stu: st.id, d: ymd(a), h: Math.round(((b - a) / 36e5) * 100) / 100, time: `${hm(a)}–${hm(b)}`, title: t, x: XP.test(t) }; }).filter(Boolean);
  const ev = evAll.filter((e) => !e.x);
  const ign = new Set(p.ign || []); const out = [];
  const seenStu = new Set(evAll.map((e) => e.stu));
  for (const s of stus) {
    const mine = ev.filter((e) => e.stu === s.id); const ls = L.lessons({ stu: s.id, from, to, all: true });
    for (const e of mine) {
      const l = ls.find((x) => x.d === e.d);
      if (!l || !(l.h > 0)) out.push({ stu: s.id, d: e.d, kind: 'add', h: e.h, time: e.time, was: null, occ: !L.slots(s.id).length || null });   // occ: χωρίς πρόγραμμα → μπαίνει μόνο του
      else if (Math.abs(l.h - e.h) > 0.01 || startOf(l.time) !== startOf(e.time)) out.push({ stu: s.id, d: e.d, kind: 'time', h: e.h, time: e.time, was: { h: l.h, time: l.time || '' } });
    }
    if (!seenStu.has(s.id)) continue;            // a student who is not in the calendar at all: no «not found» guesses
    for (const l of ls) if (l.h > 0 && !mine.some((e) => e.d === l.d)) out.push({ stu: s.id, d: l.d, kind: 'gone', h: 0, time: '', was: { h: l.h, time: l.time || '' } });
  }
  // μεταφορά: νέο μάθημα στο ημερολόγιο + λείπει μάθημα του προγράμματος του ίδιου μαθητή, ως 7 μέρες απόσταση → μία πρόταση «μεταφορά»
  for (const a of out.filter((x) => x.kind === 'add')) {
    const g = out.filter((x) => x.kind === 'gone' && x.stu === a.stu && !x.used && Math.abs(Date.parse(x.d) - Date.parse(a.d)) <= 7 * 864e5)
      .sort((x, y) => Math.abs(Date.parse(x.d) - Date.parse(a.d)) - Math.abs(Date.parse(y.d) - Date.parse(a.d)))[0];
    if (g) { g.used = 1; a.kind = 'move'; a.from = g.d; a.was = g.was; }
  }
  for (let i = out.length - 1; i >= 0; i--) if (out[i].used) out.splice(i, 1);
  return out.map((x) => ({ ...x, key: `${x.stu}|${x.d}|${x.kind}|${x.h}|${x.time}` })).filter((x) => !ign.has(x.key)).sort((a, b) => (a.d < b.d ? -1 : 1));
}
/** put σε lx· αν είχε σβηστεί κάποτε, ένα απλό put δεν το ξαναζωντανεύει (και η αλλαγή «περνούσε» ξανά και ξανά) */
async function setLx(id, fields) {
  const r = store.anyRecord(L.LSP, id);
  if (r && r._x) await store.putMany(L.LSP, [{ id, set: fields, undel: true }], { quiet: true }); else await store.put(L.LSP, id, fields);
}
/** accept: the lesson of that day takes the calendar's hours / time (or «did not happen») */
export async function apply(x) {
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
