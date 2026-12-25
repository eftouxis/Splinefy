// 📅 Ημερολόγιο: όλα τα Google ημερολόγια, μέσα από το δικό σου Apps Script («Splinefy υπενθυμίσεις», tools/reminders-gas.js → calOp).
// Χωρίς σύνδεση Google: διαβάζει και γράφει με το μυστικό κλειδί του script. Ό,τι φορτώθηκε μένει στη συσκευή (φαίνεται και χωρίς ίντερνετ).
// Γεγονός: {cal, id, s:τίτλος, l:τοποθεσία, n:σημειώσεις, ad:ολοήμερο, a/b: ISO ώρα (ή yyyy-mm-dd, b χωρίς να μετράει), r:επαναλαμβανόμενο, col}
import * as RM from './remind.js';
import { addDays, iso } from './util.js';

const LS = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (_) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* γεμάτο */ } } };
export const ready = () => !!RM.pref().url && !!RM.pref().key;
export let scriptOld = false;

let inflight = 0, wseq = 0;                     // αλλαγές σε εξέλιξη: όσο τρέχουν, ό,τι φέρνει το Google μπορεί να είναι παλιό
async function call(op, o = null, params = {}) {
  if (!o) return call0(op, o, params);
  inflight++; wseq++; try { return await call0(op, o, params); } finally { inflight--; wseq++; }
}
async function call0(op, o, params) {
  const r = RM.pref(); if (!r.url || !r.key) throw new Error('noscript');
  const res = o ? await fetch(r.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ k: r.key, op, o }) })
    : await fetch(`${r.url}?${new URLSearchParams({ k: r.key, op, ...params })}`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`script ${res.status}`);
  const txt = await res.text(); let j; try { j = JSON.parse(txt); } catch (_) { scriptOld = true; throw new Error('old'); }
  if (j.err === 'nocal' && op === 'ev') { scriptOld = true; throw new Error('old'); }        // παλιό script: δεν ξέρει το op
  if (j.err) throw new Error(j.err === 'forbidden' ? 'λάθος κλειδί του script' : /permission|access|denied|read.?only|δεν έχετε|άδεια/i.test(j.err) ? 'το ημερολόγιο είναι μόνο για ανάγνωση' : j.err === 'notfound' ? 'το γεγονός δεν βρέθηκε (άλλαξε ήδη;)' : j.err);
  scriptOld = false; return j;
}

// ---- ημερολόγια
export let cals = LS.get('calx.cals', []);
export const cal = (id) => cals.find((c) => c.id === id) || null;
export async function loadCals() { const j = await call('cals'); cals = (j.cals || []).sort((a, b) => b.def - a.def || b.own - a.own || a.name.localeCompare(b.name)); LS.set('calx.cals', cals); return cals; }
// ρυθμίσεις (ονόματα, ☆, ορατά, απόκρυψη ακυρωμένων): στον προσωπικό χώρο, ώστε να συγχρονίζονται σε κινητό, εφαρμογή και υπολογιστή.
// Πόσες μέρες φαίνονται μένει ανά συσκευή (άλλο στο κινητό, άλλο στον υπολογιστή).
import * as store from './store.js';
const mine = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
const synced = () => (mine() ? store.records('pref', [mine()]).find((r) => r.id === 'calx') : null) || null;
export const prefs = () => { const loc = LS.get('calx.p', { view: 3, hide: null }); const sy = synced(); return sy ? { ...loc, ...sy, view: loc.view || 3 } : loc; };
export function setPrefs(f) {
  LS.set('calx.p', { ...LS.get('calx.p', {}), ...f });
  const sp = mine(); if (!sp) return;
  const { view, ...rest } = { ...prefs(), ...f }; delete rest.type; delete rest.id; Object.keys(rest).forEach((k) => { if (k.startsWith('_')) delete rest[k]; });
  store.put(sp, 'calx', { type: 'pref', ...rest }).catch(() => {});
}
// μία φορά: ό,τι είχε μείνει μόνο σε αυτή τη συσκευή ανεβαίνει στον συγχρονισμό
export function adopt() { const loc = LS.get('calx.p', null); if (loc && mine() && !synced() && (loc.names || loc.star || loc.hide || loc.hideX)) setPrefs({}); }
// ✓ στο ⋮ = φαίνεται από προεπιλογή · ☆ = κουμπί στην μπάρα κάτω, που το ανοιγοκλείνει για λίγο (ως το επόμενο άνοιγμα της εφαρμογής)
const tmp = new Map();
const defHidden = () => { const h = prefs().hide; return new Set(h || cals.filter((c) => c.hid).map((c) => c.id)); };
const hidden = () => { const h = defHidden(); tmp.forEach((on, id) => { if (on) h.delete(id); else h.add(id); }); return h; };
export const visible = (def = false) => { const h = def ? defHidden() : hidden(); return cals.filter((c) => !h.has(c.id)); };
export const stars = () => { const s = prefs().star || []; return cals.filter((c) => s.includes(c.id)); };
export const isStar = (id) => (prefs().star || []).includes(id);
export function star(id) { const s = new Set(prefs().star || []); if (s.has(id)) s.delete(id); else s.add(id); setPrefs({ star: [...s] }); }
export function quick(id) { tmp.set(id, !isShown(id)); if (isShown(id) === !defHidden().has(id)) tmp.delete(id); }
export const isShown = (id) => !hidden().has(id);
export function toggle(id) { tmp.delete(id); const h = defHidden(); if (h.has(id)) h.delete(id); else h.add(id); setPrefs({ hide: [...h] }); import('./native.js').then((n) => n.calWidget()).catch(() => {}); }
/** όνομα μόνο για την εφαρμογή (στο Google μένει το ίδιο) */
export const nm = (c) => (c && (prefs().names || {})[c.id]) || c?.name || '';
export function rename(id, name) { const n = { ...(prefs().names || {}) }; if (name && name !== cal(id)?.name) n[id] = name; else delete n[id]; setPrefs({ names: n }); import('./native.js').then((x) => x.calWidget()).catch(() => {}); }
export const color = (e) => e.col || cal(e.cal)?.col || '#5b8def';

// ---- γεγονότα: μία λίστα στη συσκευή + ποιες μέρες φορτώθηκαν πότε
let evs = LS.get('calx.ev', []); let got = LS.get('calx.got', {});
const persist = () => {
  const lo = addDays(iso(new Date()), -45), hi = addDays(iso(new Date()), 120);        // κρατάει ~5 μήνες
  evs = evs.filter((e) => dayOf(e.b, e.ad, true) >= lo && dayOf(e.a, e.ad) <= hi);
  Object.keys(got).forEach((d) => { if (d < lo || d > hi) delete got[d]; });
  LS.set('calx.ev', evs); LS.set('calx.got', got);
  import('./native.js').then((n) => n.calWidget()).catch(() => {});
};
export const dayOf = (v, ad, end = false) => (ad ? (end ? addDays(v, -1) : v) : iso(new Date(end ? new Date(v).getTime() - 1 : v)));
export const keyOf = (e) => `${e.cal}|${e.id}|${e.a}`;
export const days = (e) => { const a = dayOf(e.a, e.ad), b = dayOf(e.b, e.ad, true); const out = []; for (let d = a; d <= (b < a ? a : b) && out.length < 62; d = addDays(d, 1)) out.push(d); return out; };
/** γεγονότα που πέφτουν μέσα στις μέρες from..to (ορατά ημερολόγια) */
export function inRange(from, to, def = false) { const sh = def ? defHidden() : hidden(); const hx = !!prefs().hideX; return evs.filter((e) => !sh.has(e.cal) && !(hx && isX(e)) && dayOf(e.a, e.ad) <= to && dayOf(e.b, e.ad, true) >= from); }
export const loadedAt = (from, to) => { let m = Infinity; for (let d = from; d <= to; d = addDays(d, 1)) m = Math.min(m, got[d] || 0); return m; };
let busy = null;
/** φέρνει from..to από το Google (όλα τα ορατά ημερολόγια) */
export async function fetchRange(from, to) {
  if (busy) await busy.catch(() => {});
  busy = (async () => {
    if (!cals.length) await loadCals();
    const ids = [...new Set([...visible(), ...visible(true)].map((c) => c.id))]; if (!ids.length) return;
    const seq = wseq;
    const j = await call('ev', null, { from, to, cals: ids.join(',') });
    if (inflight || seq !== wseq) return;                                       // άλλαξε κάτι στο μεταξύ: ξανά την επόμενη φορά
    const now0 = Date.now(); Object.keys(tomb).forEach((k) => { if (tomb[k] < now0) delete tomb[k]; }); LS.set('calx.tomb', tomb);
    const fresh = (j.ev || []).map((e) => fromSrv(e, ids[e.c])).filter((e) => !tomb[keyOf(e)]);
    if (j.bd) LS.set('calx.bd', j.bd);
    const set = new Set(ids);
    evs = evs.filter((e) => !(set.has(e.cal) && dayOf(e.a, e.ad) <= to && dayOf(e.b, e.ad, true) >= from) || e.tmp).concat(fresh);
    const now = Date.now(); for (let d = from; d <= to; d = addDays(d, 1)) got[d] = now;
    persist();
  })();
  try { await busy; } finally { busy = null; }
}
/** from..to από το Google χωρίς να μπουν στη λίστα της συσκευής (π.χ. το ιστορικό των τελευταίων μηνών για τα 💶 έξοδα) */
export async function peek(from, to) {
  if (!cals.length) await loadCals();
  const ids = visible(true).map((c) => c.id); if (!ids.length) return [];
  const j = await call('ev', null, { from, to, cals: ids.join(',') });
  return (j.ev || []).map((e) => fromSrv(e, ids[e.c]));
}
/** from..to από ένα μόνο ημερολόγιο, όπως είναι τώρα στο Google */
export async function readCal(id, from, to) { const j = await call('ev', null, { from, to, cals: id }); if ((j.bad || []).length) throw new Error('το ημερολόγιο δεν διαβάζεται'); return (j.ev || []).map((e) => fromSrv(e, id)); }
/** κατάσταση γενεθλίων στο script: 'ok', 'noapi', 'auth' ή μήνυμα λάθους */
export const bdState = () => LS.get('calx.bd', 'ok');
/** fn για κάθε στοιχείο, το πολύ n μαζί· επιστρέφει allSettled */
export async function pool(list, fn, n = 4) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; try { out[k] = { status: 'fulfilled', value: await fn(list[k]) }; } catch (reason) { out[k] = { status: 'rejected', reason }; } } }));
  return out;
}
export const forget = () => { got = {}; LS.set('calx.got', got); };

// ---- αλλαγές: φαίνονται αμέσως, γράφονται στο Google από πίσω· αν αποτύχει, γυρνάνε πίσω
const replace = (old, nu) => { const k = keyOf(old); const i = evs.findIndex((e) => keyOf(e) === k); if (i >= 0) { if (nu) evs[i] = nu; else evs.splice(i, 1); } else if (nu) evs.push(nu); persist(); };
const fromSrv = (e, cal) => ({ cal, id: e.i, s: e.s || '', l: e.l || '', n: e.n || '', ad: e.ad ? 1 : 0, a: e.a, b: e.b, r: e.r ? 1 : 0, col: e.col || '', ...(e.bt ? { bt: e.bt } : {}), ...(e.bp ? { bp: e.bp } : {}) });
// ❌ «Ακυρώθηκε»: το γεγονός μένει, ο τίτλος στο Google παίρνει μπροστά «❌ » (φαίνεται παντού)· εδώ διαγραμμένο, ή κρυφό
const XP = /^❌\s*/;
export const isX = (e) => XP.test(e.s || '');
export const title = (e) => e.bt || String(e.s || '').replace(XP, '') || '(χωρίς τίτλο)';
export async function cancel(e, on) {
  const s = on ? '❌ ' + String(e.s || '').replace(XP, '') : String(e.s || '').replace(XP, '');
  const nu = { ...e, s, tmp: 1 }; replace(e, nu);
  try { const j = await call('title', { cal: e.cal, id: e.id, a: e.a, s, x: on ? 1 : 0 }); const done = fromSrv(j.e, e.cal); replace(nu, { ...done, ...(e.bt ? { bt: e.bt } : {}), ...(e.bp ? { bp: e.bp } : {}) }); return done; } catch (x) { replace(nu, e); throw x; }
}
export async function move(e, na, nb) {
  const nu = { ...e, a: na, b: nb, tmp: 1 }; replace(e, nu);
  try { const j = await call('move', { cal: e.cal, id: e.id, a: e.a, na, nb }); const done = fromSrv(j.e, e.cal); replace(nu, done); return done; } catch (x) { replace(nu, e); throw x; }
}
export async function copy(e, na, nb) {
  const nu = { ...e, id: 'tmp' + Date.now(), a: na, b: nb, tmp: 1 }; replace(nu, nu);
  try { const j = await call('copy', { cal: e.cal, id: e.id, a: e.a, na, nb }); const done = fromSrv(j.e, e.cal); replace(nu, done); return done; } catch (x) { replace(nu, null); throw x; }
}
/** νέο (e = null) ή αλλαγή: f = {cal, s, l, n, ad, a, b} */
export async function save(e, f) {
  const nu = { ...(e || {}), ...f, n: f.n ?? e?.n ?? '', id: e?.id || 'tmp' + Date.now(), tmp: 1 }; if (e) replace(e, nu); else replace(nu, nu);
  try {
    const j = await call('save', { cal: e ? e.cal : f.cal, ncal: f.cal, id: e?.id || '', a: e?.a || '', s: f.s, l: f.l, n: f.n, ad: f.ad ? 1 : 0, na: f.a, nb: f.b });
    const done = fromSrv(j.e, f.cal); replace(nu, done); return done;
  } catch (x) { replace(nu, e || null); throw x; }
}
/** scope: 'one' (μόνο αυτό) · 'fwd' (αυτό και τα επόμενα) · 'all' (όλη η σειρά) */
let tomb = LS.get('calx.tomb', {});            // όσα σβήστηκαν πρόσφατα: να μην ξαναφανούν από παλιά απάντηση του Google
export async function del(e, scope = 'one') {
  const gone = evs.filter((x) => x.cal === e.cal && x.id === e.id && (scope === 'all' || (scope === 'fwd' ? x.a >= e.a : x.a === e.a)));
  evs = evs.filter((x) => !gone.includes(x)); const ks = gone.map(keyOf); ks.forEach((k) => { tomb[k] = Date.now() + 5 * 6e4; }); LS.set('calx.tomb', tomb); persist();
  try { await call('del', { cal: e.cal, id: e.id, a: e.a, scope }); } catch (x) { ks.forEach((k) => delete tomb[k]); LS.set('calx.tomb', tomb); evs = evs.concat(gone); persist(); throw x; }
  if (scope !== 'one') forget();
}
/** για το widget: τα επόμενα γεγονότα από τη συσκευή (ό,τι έχει φορτωθεί) */
export function upcoming(daysAhead = 7) { const t = iso(new Date()); return inRange(t, addDays(t, daysAhead)).sort((x, y) => (dayOf(x.a, x.ad) === dayOf(y.a, y.ad) ? (y.ad - x.ad) || (x.a < y.a ? -1 : 1) : dayOf(x.a, x.ad) < dayOf(y.a, y.ad) ? -1 : 1)); }
