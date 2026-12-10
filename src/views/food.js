// #/food — 🥗 Διατροφή: σήμερα, εβδομάδα, λίστα αγορών, κανόνες, βάρος
import { esc, today, dFull, parseAmount } from '../util.js';
import * as F from '../food.js';

const DN = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
const DS = ['Δε', 'Τρ', 'Τε', 'Πε', 'Πα', 'Σα', 'Κυ'];
let sel = null;                                   // επιλεγμένη ημέρα (0..6) — αρχικά σήμερα
const shopKey = 'food-shop';
const shopGet = () => { try { return JSON.parse(localStorage.getItem(shopKey)) || {}; } catch { return {}; } };
const num = (x, d = 1) => Number(x).toLocaleString('el-GR', { maximumFractionDigits: d });

function spark(ws) {
  if (ws.length < 2) return '';
  const W = 320, H = 70, v = ws.map((x) => x.w), lo = Math.min(...v) - 0.5, hi = Math.max(...v) + 0.5;
  const pt = (x, i) => `${(i / (ws.length - 1)) * (W - 10) + 5},${H - 5 - ((x.w - lo) / (hi - lo)) * (H - 10)}`;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:70px"><polyline fill="none" stroke="var(--brand)" stroke-width="2.5" points="${ws.map(pt).join(' ')}"/>${ws.map((x, i) => `<circle cx="${pt(x, i).split(',')[0]}" cy="${pt(x, i).split(',')[1]}" r="3" fill="var(--brand)"/>`).join('')}</svg>`;
}

function mealHtml(m, di, mi, isToday, done, pr) {
  const key = `${di}-${mi}`, r = pr[key];
  return `<div class="item" style="align-items:flex-start;gap:10px">
    ${isToday ? `<input type="checkbox" data-eat="${mi}" ${done[mi] ? 'checked' : ''} style="width:22px;height:22px;margin-top:2px;flex:none">` : ''}
    <div class="grow"><div class="t">${esc(m.k)}${m.fe ? ' <span title="Πλούσιο σε σίδηρο">🩸</span>' : ''} ${m.kcal ? `<span class="small muted">· ~${m.kcal} kcal${m.p ? ` · ${m.p} g πρωτ.` : ''}</span>` : ''}</div>
      <div class="s" style="white-space:normal;${done[mi] && isToday ? 'opacity:.55;text-decoration:line-through' : ''}">${esc(m.t)}</div>
      ${m.tip ? `<div class="small muted" style="margin-top:2px">💡 ${esc(m.tip)}</div>` : ''}</div>
    <div style="display:flex;flex-direction:column;gap:2px;flex:none"><button class="btn sm ghost" data-rate="${key}|1" style="width:auto;padding:2px 6px;${r === 1 ? '' : 'opacity:.35'}">👍</button><button class="btn sm ghost" data-rate="${key}|-1" style="width:auto;padding:2px 6px;${r === -1 ? '' : 'opacity:.35'}">👎</button></div></div>`;
}

export default {
  live: true,
  html() {
    const P = F.plan(); const t = today(); const ti = F.dayIdx(t); if (sel == null) sel = ti;
    const top = `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow">🥗 Διατροφή</h1></div>`;
    if (!P) return `${top}<div class="card">Δεν υπάρχει ακόμα πρόγραμμα. Πέρασέ το από <b>Ρυθμίσεις → Εισαγωγή</b> (αρχείο .json).</div>${weightCard()}`;
    const day = P.days?.[sel] || { meals: [] }; const isToday = sel === ti; const done = F.log(t)?.done || {}; const pr = F.prefs();
    const kc = day.meals.reduce((s, m) => s + (m.kcal || 0), 0), pp = day.meals.reduce((s, m) => s + (m.p || 0), 0);
    const nDone = day.meals.filter((_, i) => done[i]).length;
    const shop = shopGet();
    return `${top}
    ${P.goal ? `<div class="small muted" style="margin:-6px 4px 10px">${esc(P.goal)}</div>` : ''}
    <div class="chips" style="margin-bottom:8px">${DS.map((d, i) => `<button class="chip ${i === sel ? 'on' : ''}" data-day="${i}">${d}${i === ti ? ' •' : ''}</button>`).join('')}</div>
    <div class="row" style="margin:0 4px 6px"><b class="grow">${isToday ? 'Σήμερα · ' : ''}${DN[sel]}</b><span class="small muted">${kc ? `~${num(kc, 0)} kcal` : ''}${pp ? ` · ${pp} g πρωτεΐνη` : ''}${isToday ? ` · ✓ ${nDone}/${day.meals.length}` : ''}</span></div>
    <div class="list">${day.meals.map((m, mi) => mealHtml(m, sel, mi, isToday, done, pr)).join('')}</div>
    ${P.rules?.length ? `<details class="card" style="margin-top:12px"><summary><b>📋 Κανόνες & συμβουλές</b></summary><ul style="margin:8px 0 0;padding-left:18px">${P.rules.map((r) => `<li style="margin:5px 0">${esc(r)}</li>`).join('')}</ul></details>` : ''}
    ${P.shop?.length ? `<details class="card"><summary><b>🛒 Λίστα αγορών εβδομάδας</b></summary>${P.shop.map((g) => `<div class="small muted" style="margin:10px 0 2px">${esc(g.c)}</div>${g.items.map((x) => `<label class="row small" style="margin:3px 0"><input type="checkbox" data-shop="${esc(x)}" ${shop[x] ? 'checked' : ''} style="width:auto"> <span style="${shop[x] ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(x)}</span></label>`).join('')}`).join('')}
      <button class="btn sm ghost" data-shopclr style="margin-top:8px">Καθάρισμα λίστας</button></details>` : ''}
    ${weightCard()}
    <div class="small muted" style="margin:10px 4px">Με 👍/👎 σημειώνεις τι σου αρέσει και τι όχι, για να βελτιωθεί το πρόγραμμα.${P.ver ? ` · Πρόγραμμα: ${esc(P.ver)}` : ''}</div>`;
  },
  mount(root, p, ui) {
    root.querySelector('[data-back]')?.addEventListener('click', () => ui.go('#/apps'));
    root.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { sel = Number(b.dataset.day); ui.render(); }));
    root.querySelectorAll('[data-eat]').forEach((c) => c.addEventListener('change', async () => { await F.toggleMeal(today(), c.dataset.eat); }));
    root.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', async () => { const [k, v] = b.dataset.rate.split('|'); await F.rate(k, Number(v)); }));
    root.querySelectorAll('[data-shop]').forEach((c) => c.addEventListener('change', () => { const s = shopGet(); s[c.dataset.shop] = c.checked ? 1 : 0; try { localStorage.setItem(shopKey, JSON.stringify(s)); } catch { /* */ } ui.render(); }));
    root.querySelector('[data-shopclr]')?.addEventListener('click', () => { try { localStorage.removeItem(shopKey); } catch { /* */ } ui.render(); });
    root.querySelector('[data-wsave]')?.addEventListener('click', async () => {
      const w = parseAmount(root.querySelector('[name=fw]').value), fat = parseAmount(root.querySelector('[name=ffat]').value || '');
      const d = root.querySelector('[name=fwd]').value || today();
      if (!(w > 20 && w < 300)) { ui.toast('Γράψε βάρος σε κιλά'); return; }
      await F.addWeight(d, w, fat > 0 && fat < 70 ? fat : null); ui.toast('Καταχωρίστηκε ✓');
    });
    root.querySelectorAll('[data-wdel]').forEach((b) => b.addEventListener('click', async () => { if (await ui.confirm('Διαγραφή μέτρησης;', 'Διαγραφή')) await F.delWeight(b.dataset.wdel); }));
  },
};

function weightCard() {
  const ws = F.weights(); const last = ws[ws.length - 1], first = ws[0];
  const wk = ws.filter((x) => x.d >= new Date(Date.now() - 28 * 864e5).toISOString().slice(0, 10));
  const rate = wk.length >= 2 ? (wk[wk.length - 1].w - wk[0].w) / Math.max(1, (new Date(wk[wk.length - 1].d) - new Date(wk[0].d)) / (7 * 864e5)) : null;
  return `<h2>⚖️ Βάρος</h2><div class="card">
    ${last ? `<div class="row"><div class="grow"><div class="mid">${num(last.w, 2)} kg</div><div class="small muted">${dFull(last.d)}${last.fat ? ` · λίπος ${num(last.fat)}%` : ''}</div></div>
      ${ws.length > 1 ? `<div style="text-align:right"><div class="${last.w <= first.w ? 'pos' : 'neg'}"><b>${last.w - first.w > 0 ? '+' : ''}${num(last.w - first.w, 2)} kg</b></div><div class="small muted">από ${dFull(first.d)}</div>${rate != null ? `<div class="small muted">${rate > 0 ? '+' : ''}${num(rate, 2)} kg/εβδ. (4 εβδ.)</div>` : ''}</div>` : ''}</div>${spark(ws.slice(-20))}` : '<div class="small muted">Καμία μέτρηση ακόμα.</div>'}
    <div class="row" style="gap:6px;margin-top:10px"><input name="fw" inputmode="decimal" placeholder="κιλά" style="width:80px"><input name="ffat" inputmode="decimal" placeholder="λίπος %" style="width:80px"><input type="date" name="fwd" value="${today()}" style="flex:1;min-width:0"><button class="btn sm primary" data-wsave style="width:auto">✓</button></div>
    ${ws.length ? `<details style="margin-top:8px"><summary class="small muted">Όλες οι μετρήσεις (${ws.length})</summary>${ws.slice().reverse().map((x) => `<div class="row small" style="padding:4px 0;border-top:1px solid var(--line)"><span class="grow">${dFull(x.d)}</span><b>${num(x.w, 2)} kg</b>${x.fat ? `<span class="muted" style="margin-left:8px">${num(x.fat)}%</span>` : ''}<button class="btn sm ghost" data-wdel="${esc(x.id)}" style="width:auto;padding:2px 8px;margin-left:6px">✕</button></div>`).join('')}</details>` : ''}
  </div>`;
}
