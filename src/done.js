// 🎉 «Καταχωρίστηκε» που φαίνεται: κάρτα στη μέση με το ποσό, και τα χαρτονομίσματά του πετάνε (έξοδο) ή πέφτουν (έσοδο).
// Δεν πιάνει πατήματα και φεύγει μόνη της. Με «λιγότερη κίνηση» στο κινητό μένει μόνο η κάρτα.
import { esc, eur } from './util.js';
import { split, img } from './cash.js';

const SAY = {
  'Έξοδο': ['Πέταξαν!', 'Έφυγαν!', 'Πάνε κι αυτά!', 'Αντίο, ευρώ!'],
  'Έσοδο': ['Μπήκαν!', 'Καλώς τα!', 'Κι άλλα τέτοια!', 'Ωραία!'],
  'Μεταφορά': ['Άλλαξαν χέρια!', 'Πέρασαν απέναντι!'],
};
let last = '';
const say = (kind) => { const l = (SAY[kind] || SAY['Μεταφορά']).filter((x) => x !== last); return (last = l[Math.floor(Math.random() * l.length)]); };

/** x = {kind, a, icon, what, note} · small: μικρή κάρτα πάνω (Καταχώριση και νέα: το ποσό και το πληκτρολόγιο μένουν ελεύθερα) */
export function done(x, small = false) {
  document.querySelectorAll('.donefx').forEach((e) => e.remove());
  const out = x.kind === 'Έξοδο', inc = x.kind === 'Έσοδο';
  const d = document.createElement('div'); d.className = `donefx ${out ? 'out' : inc ? 'in' : 'trf'}${small ? ' small-d' : ''}`; d.setAttribute('role', 'status');
  const bits = small ? [] : split(x.a, 7);
  const fly = bits.map((v, i) => {
    const side = bits.length > 1 ? (i / (bits.length - 1)) * 2 - 1 : 0.25;      // -1 αριστερά … 1 δεξιά
    return `<i style="--x:${Math.round(side * 38)}vw;--r:${Math.round(side * 50 + (i % 2 ? 14 : -14))}deg;animation-delay:${(0.3 + i * 0.09).toFixed(2)}s">${img(v, 52)}</i>`;
  }).join('');
  d.innerHTML = `<div class="done-fly" aria-hidden="true">${fly}</div>
    <div class="done-c"><span class="done-i">${esc(x.icon || '💶')}<b>✓</b></span>
      <div class="done-t"><span class="done-s">${say(x.kind)}</span>
        <span class="done-a">${out ? '−' : inc ? '+' : ''}${eur(x.a)}</span>
        <span class="done-w">Καταχωρίστηκε${x.what ? ` · ${esc(x.what)}` : ''}${x.note ? `<br>${esc(x.note)}` : ''}</span></div></div>`;
  document.body.appendChild(d); setTimeout(() => d.remove(), small ? 1800 : 2600);
}
