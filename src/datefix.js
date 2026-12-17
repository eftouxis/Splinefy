// Ημερομηνία πάντα ηη/μμ/εεεε και ώρα 24ωρη, όποια γλώσσα κι αν έχει ο browser (π.χ. αγγλικά Windows → 11/30/2026, 3:45 PM).
// Το αληθινό πεδίο μένει από κάτω· από πάνω μια ετικέτα με ελληνική μορφή. Η ημερομηνία ανοίγει το ημερολόγιο του κινητού/browser,
// η ώρα όμως το δικό μας ρολόι με δείκτες (24ωρο, πρώτα ώρα και μετά λεπτά), γιατί ο επιλογέας του browser ακολουθεί τη γλώσσα του (πμ/μμ).
import { sheetHistory, sheetClosed } from './views/lessons/ui.js';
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
  if (i.type === 'date') i.addEventListener('click', () => { try { i.showPicker?.(); } catch (_) { /* */ } });
  else {                                                   // ώρα / ημερομηνία+ώρα: όχι ο επιλογέας του συστήματος
    i.readOnly = true;
    const open = (e) => { e.preventDefault(); if (!i.disabled) clock(i); };
    i.addEventListener('click', open);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); });
  }
  up();
}
const SEL = 'input[type=date], input[type=time], input[type=datetime-local]';
function scan(root) { root.querySelectorAll?.(SEL).forEach(wrap); }
export function initDateFix() {
  scan(document);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.(SEL)) wrap(n); else scan(n); } })
    .observe(document.body, { childList: true, subtree: true });
}

// ---------- ρολόι με δείκτες ----------
const p2 = (n) => String(n).padStart(2, '0');
const localNow = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
function clock(inp) {
  const dt = inp.type === 'datetime-local';
  const v0 = inp.value || (dt ? localNow() : localNow().slice(11));
  let day = dt ? v0.slice(0, 10) : '';
  let [h, m] = (dt ? v0.slice(11, 16) : v0.slice(0, 5)).split(':').map(Number);
  if (!Number.isFinite(h)) h = 0; if (!Number.isFinite(m)) m = 0;
  let mode = 'h';
  const R = 120, C = 130, RO = 100, RI = 66;              // ακτίνες: έξω δαχτυλίδι 1–12 (και λεπτά), μέσα 13–23 και 00
  const bg = document.createElement('div'); bg.className = 'sheet-bg clk-bg';
  const close = (byBtn) => { bg.remove(); if (byBtn) sheetClosed(); };
  bg._close = () => close(false);
  bg.innerHTML = `<div class="sheet clk">
    ${dt ? '<label class="f"><span>Ημερομηνία</span><input type="date" data-day></label>' : ''}
    <div class="clk-t"><button type="button" data-m="h"></button><b>:</b><button type="button" data-m="m"></button></div>
    <svg viewBox="0 0 ${2 * C} ${2 * C}" class="clk-d"></svg>
    <div class="row clk-b">${inp.required ? '' : '<button type="button" class="btn ghost" data-clr>Καθαρισμός</button>'}<span class="grow"></span>
      <button type="button" class="btn" data-no>Άκυρο</button><button type="button" class="btn primary" data-ok>OK</button></div></div>`;
  const svg = bg.querySelector('svg'), bh = bg.querySelector('[data-m=h]'), bm = bg.querySelector('[data-m=m]');
  const dayI = bg.querySelector('[data-day]'); if (dayI) dayI.value = day;
  const pos = (ang, r) => [C + r * Math.sin(ang), C - r * Math.cos(ang)];
  const draw = () => {
    bh.textContent = p2(h); bm.textContent = p2(m); bh.classList.toggle('on', mode === 'h'); bm.classList.toggle('on', mode === 'm');
    let s = `<circle cx="${C}" cy="${C}" r="${R}" class="clk-face"/>`;
    const sel = mode === 'h' ? [h % 12 / 12 * 2 * Math.PI, h >= 1 && h <= 12 ? RO : RI] : [m / 60 * 2 * Math.PI, RO];
    const [x, y] = pos(...sel);
    s += `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" class="clk-hand"/><circle cx="${C}" cy="${C}" r="4" class="clk-dot"/><circle cx="${x}" cy="${y}" r="18" class="clk-dot"/>`;
    const lab = (n, ang, r, small, on) => { const [a, b] = pos(ang, r); return `<text x="${a}" y="${b}" class="${small ? 'sm' : ''}${on ? ' on' : ''}">${n}</text>`; };
    if (mode === 'h') for (let k = 1; k <= 12; k++) { const ang = k / 12 * 2 * Math.PI; s += lab(k, ang, RO, false, h === k); const hi = k === 12 ? 0 : k + 12; s += lab(p2(hi), ang, RI, true, h === hi); }
    else for (let k = 0; k < 60; k += 5) s += lab(p2(k), k / 60 * 2 * Math.PI, RO, false, m === k);
    svg.innerHTML = s;
  };
  const pick = (e) => {
    const r = svg.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 2 * C - C, y = (e.clientY - r.top) / r.height * 2 * C - C;
    let ang = Math.atan2(x, -y); if (ang < 0) ang += 2 * Math.PI;
    if (mode === 'h') { const k = Math.round(ang / (2 * Math.PI) * 12) % 12; const inner = Math.hypot(x, y) < (RO + RI) / 2; h = inner ? (k === 0 ? 0 : k + 12) : (k === 0 ? 12 : k); }
    else m = Math.round(ang / (2 * Math.PI) * 60) % 60;
    draw();
  };
  let drag = false;
  svg.addEventListener('pointerdown', (e) => { drag = true; svg.setPointerCapture?.(e.pointerId); pick(e); e.preventDefault(); });
  svg.addEventListener('pointermove', (e) => { if (drag) pick(e); });
  const end = () => { if (!drag) return; drag = false; if (mode === 'h') { mode = 'm'; setTimeout(draw, 150); } };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  const set = (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
  bg.addEventListener('click', (e) => {
    const t = e.target.closest('button'); 
    if (e.target === bg || t?.dataset.no !== undefined) { close(true); return; }
    if (!t) return;
    if (t.dataset.m) { mode = t.dataset.m; draw(); }
    else if (t.dataset.clr !== undefined) { set(''); close(true); }
    else if (t.dataset.ok !== undefined) { const hm = `${p2(h)}:${p2(m)}`; day = dayI?.value || day; if (dt && !day) { dayI.focus(); return; } set(dt ? `${day}T${hm}` : hm); close(true); }
  });
  draw(); sheetHistory(bg); document.body.appendChild(bg);
}
