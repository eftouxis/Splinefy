import { PA, PB, KID, AB, genN } from '../who.js';
import { esc, eur, dShort, norm, monthLabel, dayOf } from '../util.js';
import { fx, othSum } from '../ledger.js';
import { spaceById, state, records } from '../store.js';
import { tsOf } from '../hlc.js';
import { waiting, refunded, gone, orig } from '../refund.js';

export const ICON = {
  'Σούπερ μάρκετ': '🛒', 'Φαγητό έτοιμο': '🍽️', 'Σπίτι': '🏠', 'Πάγια έξοδα': '📄', 'Αγορές': '🛍️', 'Ευζωία': '💆', 'Ιατρικά': '💊',
  'Μεταφορικά': '🚌', 'Αυτοκίνητο': '🚗', 'Δίτροχα': '🛵', 'Διασκέδαση': '🎉', 'Δώρα': '🎁', 'Ταξίδι': '✈️', 'Κατοικίδιο': '🐾',
  'Οικογένεια': '👪', 'Διάφορα': '📦', 'Μισθός': '💼', 'Ιδιαίτερα': '📚', 'Πωλήσεις': '🏷️', 'Επιδόματα': '🏛️', 'Δώρο': '🎁',
  'Από οικογένεια': '👪', 'Ενοίκιο': '🔑', 'Άλλο': '➕', 'Επενδύσεις': '📈', 'Αποταμίευση': '🐷',
};
export const icon = (r) => (r.kind === 'Μεταφορά' ? '⇄' : ICON[r.cat] || '•');

/** «Α → Κοινό» style subtitle */
export function who(r) {
  if (r.kind === 'Μεταφορά') return `${esc(r.payer)} → ${esc(r.for)}`;
  const O = fx(r).O || (r.for === KID ? KID : r.for || 'Κοινό');
  const f = { O };
  // για ποιον είναι (Α / οι δύο / παιδί…) · ποιος πλήρωσε / πήρε
  const fo = r.kind === 'Έσοδο' ? (r.for === 'Κοινό' ? AB : r.for === KID ? KID : r.payer) : (f.O === 'Κοινό' ? AB : f.O);
  const others = (r.oth || []).map((o) => (String(o.p).startsWith('in:') ? o.p.slice(3) : records('person').find((x) => x.id === o.p)?.name)).filter(Boolean);
  const fw = others.length ? `${fo} + ${others.join(', ')}` : fo;          // μοιράζεται και με άλλους: φαίνεται αμέσως
  return r.payer ? `${esc(fw)} · ${r.kind === 'Έσοδο' ? 'πήρε' : 'πλήρωσε'} ${esc(r.payer)}` : esc(fw);
}

/** «· Νοέμβριος»: the month a payment is for (ΕΦΚΑ); the year only when it is not the year it was paid */
export const pmText = (r) => (!r.pm ? '' : r.pm.slice(0, 4) === (r.d || '').slice(0, 4) ? monthLabel(r.pm).split(' ')[0] : monthLabel(r.pm));
export const pmTag = (r) => (r.pm ? ` <span class="small muted">· ${esc(pmText(r))}</span>` : '');

const BU = { 'Ρεύμα': 'kWh', 'Νερό': 'm³', 'Θέρμανση': 'μον.', 'Φυσικό αέριο': 'kWh', 'Αέριο': 'kWh' };
export function itemHtml(r, opts = {}) {
  const sign = r.kind === 'Έσοδο' ? '+' : r.kind === 'Μεταφορά' ? '' : '−';
  const cls = r.kind === 'Έσοδο' ? 'pos' : r.kind === 'Μεταφορά' ? '' : '';
  const sp = spaceById(r._sp);
  // only personal items get a tag (shared is the default); «οι δύο» in the text already means «μισά-μισά»
  const tag = sp && r._sp !== 'shared' && state.spaces.filter((s) => s.members.includes(state.user)).length > 1
    ? `<span class="space-tag">Προσωπικό</span>` : '';
  const future = r.d > opts.today;
  const wait = waiting(r), all = gone(r);      // ↩ ακυρώθηκε και περιμένω τα χρήματα · επιστράφηκαν όλα
  const part = !all && opts.amt != null && Math.abs(opts.amt - (r.a || 0)) > 0.004;      // φαίνεται μόνο το μερίδιό μου
  const was = refunded(r) ? eur(orig(r).a) : '';
  return `<div class="item" data-edit="${esc(r._sp)}/${esc(r.id)}" style="${future || r.skipped || wait || all ? 'opacity:.55' : ''}">
    <div class="dot">${icon(r)}</div>
    <div class="grow"><div class="t"${all ? ' style="text-decoration:line-through"' : ''}>${esc(r.desc || r.cat || '')}${r.bill === 'Κοινόχρηστα' && r.period && !norm(r.desc || '').includes(norm(r.period.split(' ')[0])) ? ` <span class="small muted">· ${esc(r.period)}</span>` : ''}${pmTag(r)}${r.rec ? ' <span class="small muted">↻</span>' : ''}</div>
      <div class="s sx">${wait ? `⏳ περιμένω ${eur(r.rf.w)} · ` : was ? `<span class="pos">✓ επιστράφηκαν ${eur(r.rf.g)}</span> · ` : ''}${[opts.showDate && dShort(r.d), entryTime(r)].filter(Boolean).map((x) => x + ' · ').join('')}${r.bill && r.bill !== 'Κοινόχρηστα' && (r.period || r.cons) ? `📄 ${[r.period && esc(r.period), r.cons && `${esc(String(r.cons).replace('.', ','))} ${BU[r.bill] || ''}`.trim()].filter(Boolean).join(' · ')} · ` : ''}${esc(r.kind === 'Μεταφορά' ? 'Μεταφορά' : r.cat || '')} · ${who(r)}${r.trip && r.kind === 'Έξοδο' ? ` · <span style="color:var(--teal)">✈️ ${esc(r.trip)}</span>` : ''}${othSum(r) ? ` · ${(() => { const o = fx(r).O; return o === 'Κοινό' ? `μέρος ${genN(PA)} & ${genN(PB)}` : 'μένει ' + esc(o); })()} ${eur((r.a || 0) - othSum(r))}` : ''}${r.note ? ` · 📝 ${esc(r.note)}` : ''} ${tag}</div></div>
    <div class="right"><div class="amt ${cls}" style="${r.skipped || all ? 'text-decoration:line-through' : ''}">${sign}${all ? was : eur(opts.amt != null ? opts.amt : r.a)}</div>${was && !all && !part ? `<div class="small muted" style="text-decoration:line-through">${was}</div>` : ''}${part ? `<div class="small muted">από ${eur(r.a)}</div>` : ''}</div></div>`;
}
export function bindEdit(root, ui) {
  root.querySelectorAll('[data-edit]').forEach((el) => el.addEventListener('click', () => ui.go(`#/edit/${el.dataset.edit}`)));
}

/** when a record was first written (its «type» field never changes) — editing keeps the place in the list */
export const created = (r) => (r._t && (r._t.type || r._t.d)) || '';
/** newest first: by day, and inside the day the one written last on top */
export const newest = (a, b) => { if (a.d !== b.d) return a.d < b.d ? 1 : -1; const x = created(a), y = created(b); return x === y ? 0 : x < y ? 1 : -1; };
/** «21:04»: the time it was written, only when that was on its own day (a movement written later for an older day shows no time) */
export function entryTime(r) {
  const t = tsOf(created(r)); if (!t || dayOf(t) !== r.d) return '';
  const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
/** εισαγωγή αρχείου: όσα έχουν σβηστεί ή διορθωθεί με το χέρι μέσα στην εφαρμογή αλλάζουν μόνο αν το θέλει */
export const askFile = (ui) => (what, n) => (what === 'gone'
  ? ui.confirm(n === 1 ? 'Μία εγγραφή του αρχείου την έχεις σβήσει. Να ξαναμπεί;' : `${n} εγγραφές του αρχείου τις έχεις σβήσει. Να ξαναμπούν;`, n === 1 ? 'Να ξαναμπεί' : 'Να ξαναμπούν', false, n === 1 ? 'Να μείνει σβησμένη' : 'Να μείνουν σβησμένες')
  : ui.confirm(n === 1 ? 'Μία εγγραφή την έχεις διορθώσει με το χέρι και το αρχείο λέει άλλα. Τι να μείνει;' : `${n} εγγραφές τις έχεις διορθώσει με το χέρι και το αρχείο λέει άλλα. Τι να μείνει;`, 'Όσα λέει το αρχείο', true, 'Οι διορθώσεις μου'));
