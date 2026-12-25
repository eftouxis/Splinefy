// Κατοικίδιο: βιβλιάριο υγείας — συμβάντα (pevent: επισκέψεις, εμβόλια, περιστατικά, ζυγίσματα…), έγγραφα (pdoc), στοιχεία & πρόγραμμα φροντίδας (pprofile).
// Όλα στον κοινό χώρο. Κανένα στοιχείο του ζώου μέσα στον κώδικα: όνομα, ιστορικό και πρόγραμμα έρχονται από τα δεδομένα (εισαγωγή .json ή καταχώριση).
// Τα αρχεία (PDF, φωτογραφίες) πάνε στο OneDrive, στον φάκελο «<κοινός φάκελος>/Υγεία <όνομα>».
import * as store from './store.js';
import { provider, freeName } from './sync.js';
import { parseISO, today, addMonths, docBlob, memo } from './util.js';
import * as C from './chores.js';

export const SP = 'shared';
export const KINDS = ['Επίσκεψη', 'Εμβόλιο', 'Περιστατικό', 'Ζύγισμα', 'Εξέταση', 'Επέμβαση', 'Αποπαρασίτωση', 'Αδένες', 'Περιποίηση'];
export const TONE = { Περιστατικό: 'red', Εμβόλιο: 'teal', Αποπαρασίτωση: 'teal', Επέμβαση: 'amber' };
const nrm = memo((s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ς/g, 'σ'));
export const norm = (s) => nrm(String(s ?? ''));
export function num(v) { v = String(v ?? '').trim().replace(',', '.'); const n = parseFloat(v); return isNaN(n) ? null : n; }

// ---- data ----
const byD = (a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
export const profile = () => store.records('pprofile', [SP])[0] || {};
export const name = () => profile().name || 'Κατοικίδιο';
const stored = () => store.records('pevent', [SP]);
// her expenses (category «Κατοικίδιο», or her name in the description) → events in her history, on the date of the expense:
// «Μπάνιο» 12/10 → Περιποίηση. Read live from the movements (nothing copied); a day that already has an entry in the booklet is skipped.
const KW = [[/μπαν|κουρε|περιποι|grooming|νυχ/, 'Περιποίηση'], [/εμβολ|λυσσ|καλαζ|leish/, 'Εμβόλιο'], [/αδεν/, 'Αδένες'],
  [/αποπαρασ|παρασιτ|ψυλ|τσιμπουρ|bravecto|nexgard|simparica|frontline|advocate|drontal|milbemax|scalibor|seresto|κολαρο/, 'Αποπαρασίτωση'],
  [/επεμβ|χειρουρ|στειρ/, 'Επέμβαση'], [/εξετασ|αιματ|ακτινογ|υπερηχ/, 'Εξέταση'], [/κτην|γιατρ|vet|επισκεψ/, 'Επίσκεψη']];
const FOOD = /τροφ|κροκετ|λιχουδ|κονσερβ|σνακ|κοκαλ/;              // food is bought often and says nothing about her health: not in the history
export function txEvents() {
  const nm = norm(name()); const days = new Set(stored().map((e) => e.d));
  // old movements from Monefy / Splid / Excel (frozen, t.fx) count too: most of her history is there.
  // The same visit can be in two places (shared from Splid, my half from Monefy): one entry per day and kind, the shared one first.
  const seen = new Set();
  return [...store.records('tx')].sort((x, y) => (x._sp === SP ? 0 : 1) - (y._sp === SP ? 0 : 1)).filter((t) => (t.kind === 'Έξοδο' || t.kind === 'exp') && t.d && (t.cat === 'Κατοικίδιο' || (nm && norm(t.desc).includes(nm))) && !days.has(t.d) && !FOOD.test(norm(t.desc)))
    .map((t) => { const title = String(t.desc || '').trim(); const n = norm(title);
      return { id: `tx:${t._sp}/${t.id}`, tx: `${t._sp}/${t.id}`, d: t.d, kind: (KW.find(([re]) => re.test(n)) || [0, 'Έξοδο'])[1], title: title || 'Έξοδο', cost: t.a ?? null }; })
    .filter((e) => { const k = `${e.d}|${e.kind === 'Έξοδο' ? norm(e.title) : e.kind}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
export const events = () => [...stored(), ...txEvents()].sort(byD);
export const docs = () => store.records('pdoc', [SP]).sort(byD);
export const hasData = () => stored().length > 0 || !!profile().name;
export const docDir = () => `Υγεία ${name()}`;
/** text of an event used by search and by the care schedule */
export const evText = (e) => [e.kind, e.title, e.text, (e.vacc || []).join(' '), (e.meds || []).join(' '), e.vet, e.sev].filter(Boolean).join(' ');
export const weights = () => events().filter((e) => e.w != null).map((e) => ({ d: e.d, w: Number(e.w) })).sort((a, b) => (a.d < b.d ? -1 : 1));
/** every medicine ever given: {name, e} newest first */
export const meds = () => events().flatMap((e) => (e.meds || []).map((m) => ({ name: m, e })));
export const vaccEvents = () => events().filter((e) => e.vacc?.length || e.kind === 'Εμβόλιο');

// ---- care schedule (from the profile: [{t, every (months), kind?, kw?}]) → last time done & next due ----
export function matches(s, e) {
  if (s.kind && e.kind !== s.kind && !(s.kind === 'Αδένες' && e.glands)) return false;
  if (s.kw) { const t = norm(evText(e) + (e.glands ? ' αδενες' : '')); return norm(s.kw).split('|').some((k) => k && t.includes(k)); }
  if (s.kind === 'Ζύγισμα') return e.w != null;
  return true;
}
export function schedule() {
  const t = today(), ev = events();
  return (profile().schedule || []).map((s, i) => {
    const last = ev.find((e) => matches(s, e))?.d || null;
    const due = last && s.every ? addMonths(last, Number(s.every)) : null;
    return { ...s, i, last, due, st: !last ? 'none' : due && due < t ? 'late' : due && due <= addMonths(t, 1) ? 'due' : 'ok' };
  });
}
/** recurring tasks (Εργασίες) whose group is the pet's name — they carry the email reminders */
export const chores = () => { const n = norm(name()); return C.all().filter((c) => c.grp && norm(c.grp) === n); };

// ---- age ----
export function ageTxt(s = today()) {
  const b = profile().birth; if (!b) return '';
  const B = parseISO(b), d = parseISO(s); let m = (d.getFullYear() - B.getFullYear()) * 12 + d.getMonth() - B.getMonth(); if (d.getDate() < B.getDate()) m--;
  if (m < 0) return ''; const y = Math.floor(m / 12), mm = m % 12;
  return y ? `${y} ${y === 1 ? 'έτους' : 'ετών'}${mm ? ` ${mm} μ.` : ''}` : `${mm} μηνών`;
}
/** x for charts: months since birth (or since the first point) */
export const monthsAt = (s, base) => (parseISO(s) - parseISO(profile().birth || base)) / (864e5 * 30.4375);

// ---- quick-search chips from the data ----
export function quick(n = 12) {
  const cnt = new Map(); const add = (l, d) => { l = String(l || '').trim(); const k = norm(l); if (k.length < 3) return; const x = cnt.get(k) || { l, c: 0, d: '' }; x.c++; if (d > x.d) x.d = d; cnt.set(k, x); };
  for (const e of events()) {
    if (e.kind && !['Επίσκεψη', 'Ζύγισμα'].includes(e.kind)) add(e.kind, e.d);
    for (const m of e.meds || []) { const w = String(m).split(/[\s,(]+/)[0]; if (/^[\p{L}-]{3,}$/u.test(w)) add(w, e.d); }
    for (const v of e.vacc || []) add(String(v).split(/[\s(]+/)[0], e.d);
  }
  return [...cnt.values()].sort((a, b) => b.c - a.c || (a.d < b.d ? 1 : -1)).slice(0, n).map((x) => x.l);
}

// ---- import of a history file (.json — never part of the app's code) ----
const TYPES = ['pevent', 'pdoc', 'pprofile'];
export async function importFile(file, ask) {
  const j = JSON.parse(await file.text());
  const recs = (j.records || []).filter((r) => r && r.id && TYPES.includes(r.type) && (store.anyRecord(SP, r.id)?.type ?? r.type) === r.type);      // όχι πάνω σε εγγραφή άλλου είδους (π.χ. ρυθμίσεις)
  if (j.splinefy !== 'pet' || !recs.length) throw new Error('Δεν είναι αρχείο ιστορικού κατοικιδίου.');
  return store.addFile(SP, recs.map(({ id, ...set }) => ({ id, set })), ask);        // fixed ids: importing twice does not duplicate
}

// ---- files on OneDrive ----
async function dir() { const P = provider(); return { P, f: await P.folder(store.spaceById(SP).folder + '/' + docDir()) }; }
const cache = new Map();
export async function fileOf(doc) {
  if (!doc.file) return null;
  if (cache.has(doc.file)) return cache.get(doc.file);
  const { P, f } = await dir(); const b = await P.getBin(f, doc.file);
  if (b) cache.set(doc.file, docBlob(b, doc.file, doc.mime));
  return cache.get(doc.file) || null;
}
export async function upload(file, d, title, keep = null) {
  const ext = (file.name.match(/\.\w+$/) || [''])[0].toLowerCase();
  if (keep && keep.toLowerCase().endsWith(ext)) { const { P, f } = await dir(); await P.putBin(f, keep, file); cache.set(keep, file); return keep; }
  const safe = String(title || file.name).replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const name = `${d} ${safe}${ext && !safe.toLowerCase().endsWith(ext) ? ext : ''}`;
  const { P, f } = await dir(); const nm = await freeName(P, f, name); await P.putBin(f, nm, file); cache.set(nm, file);
  return nm;
}
