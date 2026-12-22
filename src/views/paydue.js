// «🧾 Για πληρωμή»: recurring items marked «Πληρώνω εγώ» whose day came. They count only after ✓,
// on the day of the ✓ (or the day written with the pencil). Used on the home page and in the office.
import { esc, eur, today, dShort, addDays, addMonths, parseAmount } from '../util.js';
import * as store from '../store.js';
import * as RO from '../recops.js';
import { sheet } from './lessons/ui.js';
import { pmTag } from './common.js';

const PEN = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const days = (d) => Math.round((new Date(today()) - new Date(d)) / 864e5);
const waits = (d) => { const n = days(d); return n <= 0 ? 'σήμερα' : n === 1 ? 'από χθες' : `περιμένει ${n} μέρες`; };

export function dueCard(list, title = '🧾 Για πληρωμή') {
  if (!list.length) return '';
  const tot = list.reduce((s, r) => s + (r.a || 0), 0);
  return `<div class="card" style="border-left:4px solid #e0a030"><div class="row"><b class="grow">${title} (${list.length})</b>${list.length > 1 ? `<b style="margin-right:8px">${eur(tot)}</b><button class="btn sm" data-due-all style="width:auto">✓ Όλα</button>` : ''}</div>
    ${list.map((r) => `<div class="row" style="gap:6px;border-top:1px solid var(--line);padding:6px 0;margin-top:4px"><span class="grow">${esc(r.desc || r.cat)}${pmTag(r)} <b>${eur(r.a)}</b> <span class="small ${days(r.d) > 7 ? 'neg' : 'muted'}">· ${dShort(r.d)} · ${waits(r.d)}</span></span>
      <button class="btn sm ghost" data-due-edit="${esc(r.id)}" title="Άλλο ποσό / ημερομηνία" style="width:auto;padding:5px 9px;color:var(--ink);display:inline-flex">${PEN}</button>
      <button class="btn sm" data-due-ok="${esc(r.id)}" title="Πληρώθηκε σήμερα" style="width:auto;padding:5px 12px">✓</button>
      <button class="btn sm ghost" data-due-skip="${esc(r.id)}" title="Όχι αυτή τη φορά" style="width:auto;padding:5px 9px">✕</button></div>`).join('')}</div>`;
}

/** getList: () => the current due list (so the handlers always see fresh data) */
export function bindDue(root, ui, getList) {
  const find = (id) => getList().find((x) => x.id === id);
  const put = (r, f) => store.put(r._sp, r.id, { type: 'recx', ...f });
  // ✓ = πληρώθηκε σήμερα: μπαίνει με τη σημερινή ημερομηνία (όχι της προγραμματισμένης)
  const okToday = (r) => put(r, { ok: 1, ...(r.d !== today() ? { d: today() } : {}) });
  root.querySelectorAll('[data-due-ok]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); const r = find(b.dataset.dueOk); if (r) await okToday(r); ui.toast(`${r?.desc || ''}: πληρώθηκε σήμερα ✓`); }));
  root.querySelector('[data-due-all]')?.addEventListener('click', async (e) => { e.stopPropagation(); const l = getList(); if (!(await ui.confirm(`Πληρώθηκαν σήμερα και τα ${l.length};`, '✓ Ναι, όλα'))) return; for (const r of l) await okToday(r); ui.toast('Μπήκαν στα έξοδα ✓'); });
  root.querySelectorAll('[data-due-skip]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation(); const r = find(b.dataset.dueSkip); if (!r) return;
    if (!(await ui.confirm(`${esc(r.desc)}: δεν θα πληρωθεί αυτή τη φορά;`, 'Όχι αυτή τη φορά'))) return; await put(r, { skip: 1 });
  }));
  root.querySelectorAll('[data-due-edit]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); const r = find(b.dataset.dueEdit); if (!r) return;
    sheet(`<div class="mid">${esc(r.desc)}${pmTag(r)}</div>
      <div class="grid2" style="margin-top:8px"><label class="f"><span>Ποσό €</span><input name="ra" inputmode="decimal" value="${String(r.a).replace('.', ',')}"></label><label class="f"><span>Πληρώθηκε στις</span><input type="date" name="rd" value="${r.d < today() ? today() : r.d}"></label></div>
      <button class="btn primary" data-ok="one" style="width:100%">✓ Μόνο αυτή τη φορά</button>
      <button class="btn" data-ok="fwd" style="width:100%;margin-top:6px">✓ Και για τα επόμενα (νέο ποσό)</button>
      <button class="btn ghost" data-no style="width:100%">Άκυρο</button>`, (el, close) => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelectorAll('[data-ok]').forEach((btn) => { btn.onclick = async () => {
        const a = parseAmount(el.querySelector('[name=ra]').value); if (a == null) { ui.toast('Γράψε ποσό'); return; }
        const d = el.querySelector('[name=rd]').value || today(); const od = r.id.split('@')[1];
        await put(r, { a, ok: 1, ...(d !== od ? { d } : {}) });
        if (btn.dataset.ok === 'fwd') {           // τα επόμενα με το νέο ποσό (οι προηγούμενες φορές μένουν όπως ήταν)
          const def = store.records('rec').find((x) => x.id === r.rec);
          if (def) { const nx = def.unit === 'd' ? addDays(od, def.every || 1) : addMonths(od, def.every || 1); await RO.fromHere(def, nx, { a, start: nx }); }
        }
        close(); ui.toast(btn.dataset.ok === 'fwd' ? 'Πληρώθηκε · νέο ποσό και για τα επόμενα ✓' : 'Πληρώθηκε ✓');
      }; });
    });
  }));
}
