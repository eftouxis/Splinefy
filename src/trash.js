// «Πρόσφατα διαγραμμένα»: the groups of deletes of the last 30 days (trash records, synced like everything else)
import * as store from './store.js';
import { tsOf } from './hlc.js';
import { eur, dFull } from './util.js';

export const DAYS = 30;
const TYPES = {
  tx: 'Κίνηση', rec: 'Επαναλαμβανόμενο', recx: 'Μία φορά επαναλαμβανόμενου', lx: 'Μάθημα', sched: 'Πρόγραμμα μαθητή', student: 'Μαθητής',
  lnote: 'Σημείωση μαθητή', sal: 'Μισθός', hol: 'Αργία', chore: 'Εργασία', med: 'Αγωγή', car: 'Αυτοκίνητο', crem: 'Υπενθύμιση αυτοκινήτου', cnote: 'Σημείωση για το συνεργείο', cph: 'Φωτογραφία οχήματος',
  trip: 'Ταξίδι', goal: 'Στόχος', person: 'Άτομο', pmov: 'Κίνηση με άτομο', orep: 'Επιστροφή', ocl: 'Πελάτης', opart: 'Συνεργάτης',
  oex: 'Έξοδο γραφείου', ofix: 'Πάγιο γραφείου', odo: 'Εργασία γραφείου', hvisit: 'Επίσκεψη γιατρού', hlog: 'Ημερολόγιο υγείας', hguide: 'Οδηγία παιδιάτρου', hfever: 'Οδηγίες πυρετού', hprofile: 'Παιδί (στοιχεία)', hvac: 'Εμβόλιο', hlab: 'Εξετάσεις',
  hdoc: 'Έγγραφο υγείας', pevent: 'Συμβάν κατοικιδίου', pdoc: 'Έγγραφο κατοικιδίου', gwod: 'Προπόνηση', wiz: 'Παρτίδα Wizard', duel: 'Παρτίδα 7 Wonders Duel', p10: 'Παρτίδα Phase 10', gpr: 'Ρεκόρ', card: 'Κάρτα', sv: 'Ώρες φύλαξης',
};
const nameOf = (sp, id) => { const r = id && store.anyRecord(sp, id); return r ? (r.name || r.title || '') : ''; };
const dd = (d) => (/^\d{4}-\d\d-\d\d/.test(d || '') ? dFull(d.slice(0, 10)) : '');

/** one line for a record (also a deleted one) */
export function describe(r, sp) {
  if (!r) return 'Εγγραφή';
  const t = TYPES[r.type] || 'Εγγραφή';
  const join = (...a) => a.filter(Boolean).join(' · ');
  switch (r.type) {
    case 'tx': return join(r.desc || r.cat || 'Κίνηση', r.a != null ? eur(r.a) : '', dd(r.d));
    case 'rec': return join(r.name, r.a != null ? eur(r.a) : '', '↻');
    case 'recx': { const [rid, d] = String(r.id).split('@'); return join(nameOf(sp, rid) || t, dd(d)); }
    case 'lx': return join(`Μάθημα ${nameOf(sp, r.stu)}`.trim(), dd(r.d));
    case 'sv': return join(t, dd(r.d), r.t1 ? `${r.t1}${r.t2 ? `–${r.t2}` : ''}` : '');
    case 'sched': return `Πρόγραμμα ${nameOf(sp, r.stu)}`.trim();
    case 'lnote': return join(`Σημείωση ${nameOf(sp, r.stu)}`.trim(), r.text);
    default: return join(`${t}`, r.name || r.title || r.desc || r.disease || r.text || '', r.a != null ? eur(r.a) : '', dd(r.d));
  }
}
/** what a group was: its label, or the first deleted record (+ how many more) */
export function title(g) {
  const items = g.items || [];
  if (g.label) return g.label;
  if (!items.length) { const p = (g.prev || [])[0]; return p ? describe(store.anyRecord(p.sp, p.id), p.sp) : 'Διαγραφή'; }
  const first = describe(store.anyRecord(items[0].sp, items[0].id), items[0].sp);
  return items.length > 1 ? `${first} + ${items.length - 1} ακόμα` : first;
}
/** the groups of the last 30 days, newest first */
export function recent() {
  const from = Date.now() - DAYS * 864e5;
  return store.records('trash').filter((t) => (t.at || 0) >= from).sort((a, b) => b.at - a.at);
}
/** the groups that were brought back in the last 30 days («Αναίρεση» right after the delete, or «Επαναφορά» here): [{…, back: ms, backBy, undo}] */
export function restored() {
  const from = Date.now() - DAYS * 864e5; const out = [];
  for (const { id } of store.visibleSpaces()) for (const t of store.state.data[id]?.recs.values() || []) {
    if (t.type !== 'trash' || !t._x) continue; const back = tsOf(t._x);
    if (back >= from) out.push({ ...t, _sp: id, back, backBy: t._u, undo: back - (t.at || 0) < 15000 });
  }
  return out.sort((a, b) => b.back - a.back);
}
/** a group that was deleted but whose first record is there again (e.g. from a backup) */
export const present = (t) => (t.items || []).some((i) => { const r = store.anyRecord(i.sp, i.id); return r && !r._x; });

// ---- σβήστηκε σε μία συσκευή ενώ μια άλλη, που δεν το ήξερε ακόμα, το άλλαζε: μένει σβησμένο, αλλά το λέμε ----
const devOf = (t) => String(t).split('.')[2], QUIET = new Set(['used', 'uses']);      // το άνοιγμα μιας κάρτας δεν είναι αλλαγή
const AUTO = { sv: new Set(['ge', 'gt', 'gn', 'go']) };                                     // ό,τι γράφει μόνη της η εφαρμογή (σύνδεση με το ημερολόγιο, sitcal.js): δεν το άλλαξε κάποιος
const okRec = (sp) => store.anyRecord(sp, 'delok');
/** [{t: η ομάδα διαγραφής, key, by, ed: ποιος το άλλαξε}] όσα δεν έχουν απαντηθεί */
export function clashes() {
  const out = [];
  for (const t of recent()) for (const i of t.items || []) {
    const r = store.anyRecord(i.sp, i.id); if (!r?._x) continue;
    if (!Object.entries(r._t).some(([f, w]) => !f.startsWith('*') && !QUIET.has(f) && !AUTO[r.type]?.has(f) && w > r._x && devOf(w) !== devOf(r._x))) continue;
    const key = `${t.id}|${i.id}`; if ((okRec(t._sp)?.keys || []).includes(key)) continue;
    out.push({ t, key, by: t.by, ed: r._u }); break;                                    // μία φορά ανά διαγραφή
  }
  return out;
}
/** «Να μείνει σβησμένο»: δεν ξαναρωτάει, σε καμία συσκευή */
export const settle = (x) => store.put(x.t._sp, 'delok', { type: 'pref', keys: [...(okRec(x.t._sp)?.keys || []), x.key].slice(-200) });
