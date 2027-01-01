// ↩ Ακύρωση και επιστροφή χρημάτων: κάρτα στην Αρχική, κουτί μέσα στην κίνηση, και τα φύλλα «Ακυρώθηκε» / «Ήρθαν»
import { esc, eur, today, dFull, dShort, parseAmount } from '../util.js';
import * as R from '../refund.js';
import { anyRecord } from '../store.js';
import { sheet, afterSheet } from './lessons/ui.js';
import { done } from '../done.js';
import { icon } from './common.js';

const cm = (x) => String(x).replace('.', ',');
const nameOf = (r) => (r.desc || r.cat || '').replace(/ \(δόση \d+\/\d+\)$/, '');
const live = (sp, id) => { const r = anyRecord(sp, id); return r && !r._x ? { ...r, _sp: sp } : null; };
const ago = (n) => (n <= 0 ? 'σήμερα' : n === 1 ? 'από χθες' : `${n} μέρες`);

/** Αρχική: όσα ακυρώθηκαν και δεν ήρθαν ακόμα τα χρήματα */
export function refundCard() {
  const l = R.pending(); if (!l.length) return '';
  return `<div class="card" style="border-left:4px solid ${l.some((x) => x.late) ? 'var(--red)' : 'var(--amber)'}"><b>⏳ Περιμένω επιστροφή${l.length > 1 ? ` · ${eur(l.reduce((s, x) => s + x.a, 0))}` : ''}</b>
    ${l.map((x) => `<div class="row small" style="margin-top:8px;gap:8px"><span class="grow" style="cursor:pointer;overflow-wrap:anywhere" data-rfopen="${esc(x.r._sp)}/${esc(x.r.id)}">${icon(x.r)} ${esc(nameOf(x.r))} <b style="white-space:nowrap">${eur(x.a)}</b> <span class="${x.late ? 'neg' : 'muted'}" style="white-space:nowrap">· ${ago(x.days)}${x.late ? ', ψάξε το' : ''}</span></span><button class="btn sm" data-rfgot="${esc(x.r._sp)}/${esc(x.r.id)}" style="width:auto;flex:none">✓ Ήρθαν</button></div>`).join('')}</div>`;
}
export function bindRefund(root, ui) {
  const cut = (v) => { const i = v.indexOf('/'); return [v.slice(0, i), v.slice(i + 1)]; };
  root.querySelectorAll('[data-rfopen]').forEach((b) => b.addEventListener('click', () => ui.go(`#/edit/${b.dataset.rfopen}`)));
  root.querySelectorAll('[data-rfgot]').forEach((b) => b.addEventListener('click', () => { const r = live(...cut(b.dataset.rfgot)); if (r) arrivedSheet(ui, r, () => ui.render()); }));
}

/** μέσα στην κίνηση, πάνω από το ποσό */
export function refundBox(sp, id) {
  const r = live(sp, id); if (!r || !r.rf) return ''; const s = R.sums(r);
  return R.waiting(r)
    ? `<div class="note" style="margin-top:10px"><b>⏳ Ακυρώθηκε ${dFull(r.rf.d)}, περιμένω ${eur(s.wait)}</b><div class="small muted" style="margin:2px 0 8px">Μετράει στα έξοδα μέχρι να έρθουν τα χρήματα.</div>
      <div class="row" style="gap:8px"><button type="button" class="btn sm primary grow" data-rfarr>✓ Ήρθαν</button><button type="button" class="btn sm ghost grow" data-rfundo>Δεν ακυρώθηκε</button></div></div>`
    : `<div class="note" style="margin-top:10px"><b class="pos">✓ Επιστράφηκαν ${eur(s.got)}</b> <span class="small muted">${dFull(r.rf.gd)}</span><div class="small muted" style="margin:2px 0 8px">Από ${eur(s.total)} μένουν στα έξοδα <b>${eur(s.total - s.got)}</b>.</div>
      <div class="row" style="gap:8px"><button type="button" class="btn sm grow" data-rfarr>Άλλο ποσό</button><button type="button" class="btn sm ghost grow" data-rfundo>Δεν ήρθαν ακόμα</button></div></div>`;
}
export const refundBtn = (sp, id) => { const r = live(sp, id); return r && !r.rf && R.can(r) && r.a > 0 ? '<button type="button" class="btn" style="width:100%;margin-top:8px" data-rfcancel>↩ Ακυρώθηκε, περιμένω επιστροφή</button>' : ''; };
/** after(rf): η φόρμα κρατάει ό,τι έχεις γράψει και μαθαίνει μόνο τη νέα κατάσταση */
export function bindRefundForm(root, ui, sp, id, after) {
  const now = () => live(sp, id), end = () => after(now()?.rf || null);
  root.querySelector('[data-rfcancel]')?.addEventListener('click', () => { const r = now(); if (r) cancelSheet(ui, r, end); });
  root.querySelector('[data-rfarr]')?.addEventListener('click', () => { const r = now(); if (r) arrivedSheet(ui, r, end); });
  root.querySelector('[data-rfundo]')?.addEventListener('click', async (e) => { const r = now(); if (!r) return; e.target.disabled = true; await R.undo(r); end(); });
}

const head = (t, r, s) => `<div class="mid">${t}</div><div class="small muted" style="margin-bottom:10px;overflow-wrap:anywhere">${esc(nameOf(r))} · ${eur(s.total)}${s.n > 1 ? ` σε ${s.n} δόσεις` : ''} · ${dShort(r.d)}</div>`;
function amount(ui, el, max) {
  const a = parseAmount(el.querySelector('[name=rfa]').value);
  if (!(a > 0)) { ui.toast('Γράψε ποσό'); return null; }
  if (a > max + 0.004) { ui.toast(`Το πολύ ${eur(max)}, όσο κόστισε`); return null; }
  return a;
}
function cancelSheet(ui, r, end) {
  const s = R.sums(r);
  sheet(`${head('↩ Ακυρώθηκε', r, s)}
    <label class="f"><span>Πόσα περιμένω</span><input class="amount" name="rfa" inputmode="decimal" value="${cm(s.total)}"></label>
    <button class="btn primary" data-ok>Περιμένω τα χρήματα</button><button class="btn" data-now>Ήρθαν ήδη</button><button class="btn ghost" data-x>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('[data-ok]').onclick = async (e) => { const a = amount(ui, el, s.total); if (a == null) return; e.target.disabled = true; await R.cancel(r, a); close(); afterSheet(() => { ui.toast('Σημειώθηκε ✓'); end(); }); };
    el.querySelector('[data-now]').onclick = () => { const a = amount(ui, el, s.total); if (a == null) return; close(); afterSheet(() => arrivedSheet(ui, r, end, a)); };
  });
}
export function arrivedSheet(ui, r, end, a0 = null) {
  const s = R.sums(r), again = R.refunded(r);
  sheet(`${head('✓ Ήρθαν τα χρήματα', r, s)}
    <label class="f"><span>Πόσα επέστρεψαν</span><input class="amount" name="rfa" inputmode="decimal" value="${cm(a0 ?? (again ? s.got : s.wait || s.total))}"></label>
    <div class="small muted" data-left style="margin:-4px 2px 10px"></div>
    <label class="f"><span>Πότε</span><input type="date" name="rfd" value="${again ? r.rf.gd : today()}" max="${today()}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-x>Άκυρο</button>`, (el, close) => {
    const inp = el.querySelector('[name=rfa]');
    const left = () => { const a = parseAmount(inp.value) || 0, m = s.total - a; el.querySelector('[data-left]').innerHTML = m > 0.004 ? `Μένουν στα έξοδα <b>${eur(m)}</b>` : m > -0.005 ? 'Δεν μένει τίποτα στα έξοδα' : ''; };
    inp.addEventListener('input', left); left();
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('[data-ok]').onclick = async (e) => {
      const a = amount(ui, el, s.total); if (a == null) return; const d = el.querySelector('[name=rfd]').value || today();
      if (d > today()) { ui.toast('Η μέρα δεν έχει έρθει ακόμα'); return; }
      e.target.disabled = true; await R.arrived(r, a, d); close();
      afterSheet(() => { if (again) ui.toast('Αποθηκεύτηκε ✓'); else done({ kind: 'Έσοδο', a, icon: '↩️', what: nameOf(r), note: s.total - a > 0.004 ? `Μένουν στα έξοδα ${eur(s.total - a)}` : '' }); end(); });
    };
  });
}
