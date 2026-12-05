import { esc, eur, dShort, norm } from '../util.js';
import { fx, othSum } from '../ledger.js';
import { spaceById, state, records } from '../store.js';

export const ICON = {
  'Σούπερ μάρκετ': '🛒', 'Φαγητό έτοιμο': '🍽️', 'Σπίτι': '🏠', 'Πάγια έξοδα': '📄', 'Αγορές': '🛍️', 'Ευζωία': '💆', 'Ιατρικά': '💊',
  'Μεταφορικά': '🚌', 'Αυτοκίνητο': '🚗', 'Δίτροχα': '🛵', 'Διασκέδαση': '🎉', 'Δώρα': '🎁', 'Ταξίδι': '✈️', 'Κατοικίδιο': '🐾',
  'Οικογένεια': '👪', 'Διάφορα': '📦', 'Μισθός': '💼', 'Ιδιαίτερα': '📚', 'Πωλήσεις': '🏷️', 'Επιδόματα': '🏛️', 'Δώρο': '🎁',
  'Από οικογένεια': '👪', 'Ενοίκιο': '🔑', 'Άλλο': '➕', 'Επενδύσεις': '📈', 'Αποταμίευση': '🐷',
};
export const icon = (r) => (r.kind === 'Μεταφορά' ? '⇄' : ICON[r.cat] || '•');

/** «Άλκης → Κοινό» style subtitle */
export function who(r) {
  if (r.kind === 'Μεταφορά') return `${esc(r.payer)} → ${esc(r.for)}`;
  const O = fx(r).O || (r.for === 'Φίλιππος' ? 'Φίλιππος' : r.for || 'Κοινό');
  const f = { O };
  // για ποιον είναι (Άλκης / Άλκης & Χαρά / Φίλιππος…)· ποιος πλήρωσε γράφεται μόνο όταν δεν είσαι εσύ
  const fo = r.kind === 'Έσοδο' ? (r.for === 'Κοινό' ? 'Άλκης & Χαρά' : r.for === 'Φίλιππος' ? 'Φίλιππος' : r.payer) : (f.O === 'Κοινό' ? 'Άλκης & Χαρά' : f.O);
  const others = (r.oth || []).map((o) => (String(o.p).startsWith('in:') ? o.p.slice(3) : records('person').find((x) => x.id === o.p)?.name)).filter(Boolean);
  const fw = others.length ? `${fo} + ${others.join(', ')}` : fo;          // μοιράζεται και με άλλους: φαίνεται αμέσως
  return r.payer && r.payer !== state.user ? `${esc(fw)} · ${r.kind === 'Έσοδο' ? 'πήρε' : 'πλήρωσε'} ${esc(r.payer)}` : esc(fw);
}

const BU = { 'Ρεύμα': 'kWh', 'Νερό': 'm³', 'Θέρμανση': 'μον.', 'Φυσικό αέριο': 'kWh', 'Αέριο': 'kWh' };
export function itemHtml(r, opts = {}) {
  const sign = r.kind === 'Έσοδο' ? '+' : r.kind === 'Μεταφορά' ? '' : '−';
  const cls = r.kind === 'Έσοδο' ? 'pos' : r.kind === 'Μεταφορά' ? '' : '';
  const sp = spaceById(r._sp);
  // only personal items get a tag (shared is the default); «Άλκης & Χαρά» in the text already means «μισά-μισά»
  const tag = sp && r._sp !== 'shared' && state.spaces.filter((s) => s.members.includes(state.user)).length > 1
    ? `<span class="space-tag">Προσωπικό</span>` : '';
  const future = r.d > opts.today;
  return `<div class="item" data-edit="${esc(r._sp)}/${esc(r.id)}" style="${future || r.skipped ? 'opacity:.55' : ''}">
    <div class="dot">${icon(r)}</div>
    <div class="grow"><div class="t">${esc(r.desc || r.cat || '')}${r.bill === 'Κοινόχρηστα' && r.period && !norm(r.desc || '').includes(norm(r.period.split(' ')[0])) ? ` <span class="small muted">· ${esc(r.period)}</span>` : ''}${r.rec ? ' <span class="small muted">↻</span>' : ''}</div>
      <div class="s">${opts.showDate ? dShort(r.d) + ' · ' : ''}${r.bill && r.bill !== 'Κοινόχρηστα' && (r.period || r.cons) ? `📄 ${[r.period && esc(r.period), r.cons && `${String(r.cons).replace('.', ',')} ${BU[r.bill] || ''}`.trim()].filter(Boolean).join(' · ')} · ` : ''}${esc(r.kind === 'Μεταφορά' ? 'Μεταφορά' : r.cat || '')} · ${who(r)}${r.trip && r.kind === 'Έξοδο' ? ` · <span style="color:var(--teal)">✈️ ${esc(r.trip)}</span>` : ''}${othSum(r) ? ` · ${(() => { const o = fx(r).O; return o === 'Κοινό' ? 'μέρος Άλκη & Χαράς' : 'μένει ' + esc(o); })()} ${eur((r.a || 0) - othSum(r))}` : ''} ${tag}</div></div>
    <div class="right"><div class="amt ${cls}" style="${r.skipped ? 'text-decoration:line-through' : ''}">${sign}${eur(opts.amt != null ? opts.amt : r.a)}</div>${opts.amt != null && Math.abs(opts.amt - (r.a || 0)) > 0.004 ? `<div class="small muted">από ${eur(r.a)}</div>` : ''}</div></div>`;
}
export function bindEdit(root, ui) {
  root.querySelectorAll('[data-edit]').forEach((el) => el.addEventListener('click', () => ui.go(`#/edit/${el.dataset.edit}`)));
}

/** when a record was first written (its «type» field never changes) — editing keeps the place in the list */
export const created = (r) => (r._t && (r._t.type || r._t.d)) || '';
