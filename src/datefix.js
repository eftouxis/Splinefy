// Ημερομηνία πάντα ηη/μμ/εεεε και ώρα 24ωρη, όποια γλώσσα κι αν έχει ο browser (π.χ. αγγλικά Windows → 11/30/2026, 3:45 PM).
// Το αληθινό πεδίο μένει από κάτω (ρολόι/ημερολόγιο του κινητού όταν το πατάς)· από πάνω μια ετικέτα με ελληνική μορφή.
const fmt = (i) => {
  const v = i.value; if (!v) return '';
  const dmy = (x) => { const [y, m, d] = x.split('-'); return `${d}/${m}/${y}`; };
  if (i.type === 'date') return dmy(v);
  if (i.type === 'datetime-local') { const [d, t = ''] = v.split('T'); return `${dmy(d)} ${t.slice(0, 5)}`; }
  return v.slice(0, 5);
};
function wrap(i) {
  if (i._df || !i.parentNode) return; i._df = true;
  const w = document.createElement('span'); w.className = 'dfix';
  const l = document.createElement('span'); l.className = 'dfix-l';
  if (i.style.flex) { w.style.flex = i.style.flex; } if (i.style.width) { w.style.width = i.style.width; i.style.width = '100%'; }
  if (i.style.margin) { w.style.margin = i.style.margin; i.style.margin = '0'; }
  i.parentNode.insertBefore(w, i); w.appendChild(i); w.appendChild(l);
  requestAnimationFrame(() => { const cs = getComputedStyle(i); l.style.font = cs.font; l.style.left = `${parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)}px`; if (cs.textAlign === 'center') { l.style.left = '0'; l.style.right = '0'; l.style.textAlign = 'center'; } });
  const up = () => { l.textContent = fmt(i) || ({ date: 'ηη/μμ/εεεε', 'datetime-local': 'ηη/μμ/εεεε --:--' }[i.type] || '--:--'); l.classList.toggle('empty', !i.value); };
  i.addEventListener('input', up); i.addEventListener('change', up);
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');      // και όταν ο κώδικας αλλάζει την τιμή
  Object.defineProperty(i, 'value', { get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); up(); }, configurable: true });
  i.addEventListener('click', () => { try { i.showPicker?.(); } catch (_) { /* */ } });
  up();
}
const SEL = 'input[type=date], input[type=time], input[type=datetime-local]';
function scan(root) { root.querySelectorAll?.(SEL).forEach(wrap); }
export function initDateFix() {
  scan(document);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.(SEL)) wrap(n); else scan(n); } })
    .observe(document.body, { childList: true, subtree: true });
}
