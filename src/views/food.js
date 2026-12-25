// #/food — 🥗 Διατροφή: σήμερα, εβδομάδα, λίστα αγορών, κανόνες, βάρος
import { esc, today, dFull, parseAmount } from '../util.js';
import { sheet } from './lessons/ui.js';
import * as F from '../food.js';
import * as G from '../gcal.js';
import { addDays } from '../util.js';

const DN = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
const DS = ['Δε', 'Τρ', 'Τε', 'Πε', 'Πα', 'Σα', 'Κυ'];
let sel = null;                                   // επιλεγμένη ημέρα (0..6) — αρχικά σήμερα
const shopKey = 'food-shop';
const shopGet = () => { try { return JSON.parse(localStorage.getItem(shopKey)) || {}; } catch { return {}; } };
// προπονήσεις από το ημερολόγιο (κρατιούνται στη συσκευή, ανανεώνονται όταν υπάρχει σύνδεση Google)
const ACT = 'food-act';
const actGet = () => { try { return JSON.parse(localStorage.getItem(ACT)) || { at: 0, list: [] }; } catch { return { at: 0, list: [] }; } };
const TRAIN = ['crossfit', 'προπόνηση', 'γυμναστήριο', 'gym', 'wod', 'τρέξιμο', 'δύναμη'], OUT = ['πεζοπορ', 'κυκλική', 'βουνό', 'ορειβασ', 'hike'];
async function actFetch(P) {
  const t = today(); const mon = addDays(t, -F.dayIdx(t));
  const list = await G.activities(addDays(mon, -1), addDays(mon, 13), [...TRAIN, ...(P?.train || [])], [...OUT, ...(P?.out || [])]);
  try { localStorage.setItem(ACT, JSON.stringify({ at: Date.now(), list })); } catch { /* */ }
}
/** τι να φάω πριν/μετά, ανάλογα με την ώρα της προπόνησης */
function trainTip(a, P) {
  const sh = P?.shake ? ` ${P.shake}` : '';
  if (a.kind === 'out') return 'Μέρα με πολύ περπάτημα: πρόσθεσε περίπου 400–600 kcal. Πάρε μαζί σάντουιτς, 2 μπανάνες, ξηρούς καρπούς και 1,5–2 λίτρα νερό. Το βράδυ, κανονικό γεύμα με πρωτεΐνη.';
  const h = Number((a.from || '12').slice(0, 2));
  if (h < 9) return `Πριν: αρκεί νερό (αν θες, 1 κ.γ. μέλι). Μετά: το πρωινό του προγράμματος, μέσα σε 1 ώρα.${sh}`;
  if (h < 15) return `Πριν: το πρωινό 2–3 ώρες πριν (αν πεινάς, το δεκατιανό 1 ώρα πριν). Μετά: το μεσημεριανό, όσο πιο σύντομα γίνεται.${sh}`;
  if (h < 19) return `Πριν: το απογευματινό 1–2 ώρες πριν (με υδατάνθρακα). Μετά: το βραδινό.${sh}`;
  return `Πριν: το απογευματινό περίπου 1,5 ώρα πριν (με υδατάνθρακα). Το κυρίως βραδινό φάε το νωρίτερα, πριν την προπόνηση, ή κράτα το μικρότερο. Μετά: κάτι ελαφρύ με πρωτεΐνη.${sh}`;
}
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
      ${m.tip ? `<div class="small muted" style="margin-top:2px">💡 ${esc(m.tip)}</div>` : ''}${r === -1 && F.notes()[key] ? `<div class="small neg" style="margin-top:2px">👎 «${esc(F.notes()[key])}»</div>` : ''}</div>
    <div style="display:flex;flex-direction:column;gap:2px;flex:none"><button class="btn sm ghost" data-rate="${key}|1" style="width:auto;padding:2px 6px;${r === 1 ? '' : 'opacity:.35'}">👍</button><button class="btn sm ghost" data-rate="${key}|-1" style="width:auto;padding:2px 6px;${r === -1 ? '' : 'opacity:.35'}">👎</button></div></div>`;
}

export default {
  live: true,
  html() {
    const P = F.plan(); const t = today(); const ti = F.dayIdx(t); if (sel == null) sel = ti;
    const top = `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span></div>`;
    if (!P) return `${top}<div class="card">Δεν υπάρχει ακόμα πρόγραμμα. Πέρασέ το από <b>Ρυθμίσεις → Εισαγωγή</b> (αρχείο .json).</div>${weightCard()}`;
    const day = P.days?.[sel] || { meals: [] }; const isToday = sel === ti; const done = F.log(t)?.done || {}; const pr = F.prefs();
    const kc = day.meals.reduce((s, m) => s + (m.kcal || 0), 0), pp = day.meals.reduce((s, m) => s + (m.p || 0), 0);
    const nDone = day.meals.filter((_, i) => done[i]).length;
    const shop = shopGet();
    return `${top}
    ${P.goal ? `<div class="small muted" style="margin:-6px 4px 10px">${esc(P.goal)}</div>` : ''}
    ${(() => { const A = actGet(); const mon = addDays(t, -ti); const on = (i) => A.list.filter((a) => a.d === addDays(mon, i)); const sd = addDays(mon, sel); const acts = on(sel);
      const gc = !!G.pref().client;
      return `<div class="chips" style="margin-bottom:8px;flex-wrap:nowrap;overflow-x:auto">${DS.map((d, i) => `<button class="chip ${i === sel ? 'on' : ''}" data-day="${i}">${d}${on(i).some((a) => a.kind === 'train') ? ' 🏋️' : on(i).length ? ' 🥾' : ''}${i === ti ? ' •' : ''}</button>`).join('')}</div>
      ${acts.map((a) => `<div class="card" style="border-left:4px solid var(--brand);margin-bottom:8px"><b>${a.kind === 'train' ? '🏋️' : '🥾'} ${esc(a.title)} · ${esc(a.time)}</b><div class="small" style="margin-top:4px">${trainTip(a, P)}</div></div>`).join('')
        || (gc && A.at ? `<div class="small muted" style="margin:0 4px 8px">${sd < t ? '' : 'Χωρίς προπόνηση: ημέρα ξεκούρασης. Αν θες, κράτα λίγο μικρότερη τη μερίδα υδατάνθρακα (ψωμί, πατάτες, ρύζι).'}</div>` : '')}
      ${gc ? `<div class="row small muted" style="margin:-2px 4px 8px;gap:6px"><span class="grow">${A.at ? `📅 Προπονήσεις από το ημερολόγιο · ενημέρωση ${new Date(A.at).toLocaleString('el-GR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : '📅 Δες τις προπονήσεις σου από το ημερολόγιο'}</span><button class="btn sm ghost" data-actsync style="width:auto;padding:3px 9px">🔄</button></div>` : ''}`; })()}
    <div class="row" style="margin:0 4px 6px"><b class="grow">${isToday ? 'Σήμερα · ' : ''}${DN[sel]}</b><span class="small muted">${kc ? `~${num(kc, 0)} kcal` : ''}${pp ? ` · ${pp} g πρωτεΐνη` : ''}${isToday ? ` · ✓ ${nDone}/${day.meals.length}` : ''}</span></div>
    <div class="list">${day.meals.map((m, mi) => mealHtml(m, sel, mi, isToday, done, pr)).join('')}</div>
    ${isToday && P.water ? (() => { const g = Math.round(P.water * 4), w = F.log(t)?.water || 0; return `<div class="card" style="margin-top:10px"><div class="row"><b class="grow">💧 Νερό σήμερα</b><span class="small ${w >= g ? 'pos' : 'muted'}">${num(w * 0.25, 2)} / ${num(P.water, 1)} λίτρα</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px">${Array.from({ length: g }, (_, i) => `<button class="btn sm ghost" data-water="${i + 1}" style="width:auto;padding:4px 6px;font-size:18px;${i < w ? '' : 'opacity:.25'}">💧</button>`).join('')}</div>
      <div class="small muted" style="margin-top:4px">Κάθε σταγόνα = 1 ποτήρι (250 ml)${P.waterTip ? ` · ${esc(P.waterTip)}` : ''}</div></div>`; })() : ''}
    ${P.rules?.length ? `<details class="card" style="margin-top:12px"><summary><b>📋 Κανόνες & συμβουλές</b></summary><ul style="margin:8px 0 0;padding-left:18px">${P.rules.map((r) => `<li style="margin:5px 0">${esc(r)}</li>`).join('')}</ul></details>` : ''}
    ${P.shop?.length ? `<details class="card"><summary><b>🛒 Λίστα αγορών εβδομάδας</b></summary>${P.shop.map((g) => `<div class="small muted" style="margin:10px 0 2px">${esc(g.c)}</div>${g.items.map((x) => `<label class="row small" style="margin:3px 0"><input type="checkbox" data-shop="${esc(x)}" ${shop[x] ? 'checked' : ''} style="width:auto"> <span style="${shop[x] ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(x)}</span></label>`).join('')}`).join('')}
      <button class="btn sm ghost" data-shopclr style="margin-top:8px">Καθάρισμα λίστας</button></details>` : ''}
    ${weightCard()}
    <div class="row" style="margin:10px 4px;gap:8px"><span class="small muted grow">Με 👍/👎 σημειώνεις τι σου αρέσει και τι όχι.${P.ver ? ` · Πρόγραμμα: ${esc(P.ver)}` : ''}</span><button class="btn sm" data-fbexp style="width:auto">📤 Στείλε σχόλια</button></div>`;
  },
  mount(root, p, ui) {
    root.querySelector('[data-back]')?.addEventListener('click', () => ui.go('#/apps'));
    const P = F.plan();
    root.querySelector('[data-actsync]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { if (!G.hasToken()) await G.signIn(''); await actFetch(P); ui.toast('Ημερολόγιο ✓'); ui.render(); } catch (err) { ui.toast(String(err.message || err)); b.disabled = false; }
    });
    if (G.pref().client && G.hasToken() && Date.now() - actGet().at > 30 * 60e3) actFetch(P).then(() => ui.refresh()).catch(() => {});   // σιωπηλά, όταν υπάρχει ήδη σύνδεση
    root.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { sel = Number(b.dataset.day); ui.render(); }));
    root.querySelectorAll('[data-water]').forEach((b) => b.addEventListener('click', async () => { const n = Number(b.dataset.water); const cur = F.log(today())?.water || 0; await F.setWater(today(), cur === n ? n - 1 : n); }));
    root.querySelectorAll('[data-eat]').forEach((c) => c.addEventListener('change', async () => { await F.toggleMeal(today(), c.dataset.eat); }));
    root.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', async () => {
      const [k, v] = b.dataset.rate.split('|'); const was = F.prefs()[k]; await F.rate(k, Number(v));
      if (v === '-1' && was !== -1) sheet(`<div class="mid">👎 Τι δεν σου αρέσει;</div><input name="why" style="margin-top:8px"><button class="btn primary" data-ok style="width:100%;margin-top:8px">OK</button><button class="btn ghost" data-no style="width:100%">Χωρίς σχόλιο</button>`, (el, close) => {
        el.querySelector('[data-no]').onclick = close; el.querySelector('[name=why]').focus();
        el.querySelector('[data-ok]').onclick = async () => { const w = el.querySelector('[name=why]').value.trim(); if (w) await F.note(k, w); close(); };
      });
    }));
    root.querySelector('[data-fbexp]')?.addEventListener('click', async () => {
      const P2 = F.plan(); const pr = F.prefs(); const nt = F.notes(); const lines = [];
      for (const [k, v] of Object.entries(pr)) { if (!v) continue; const [di, mi] = k.split('-').map(Number); const m = P2?.days?.[di]?.meals?.[mi]; if (!m) continue; lines.push(`${v > 0 ? '👍' : '👎'} ${DN[di]} · ${m.k}: ${m.t}${nt[k] ? ` — «${nt[k]}»` : ''}`); }
      const txt = `Διατροφή — σχόλια (πρόγραμμα ${P2?.ver || ''}):\n${lines.join('\n') || '(κανένα ακόμα)'}`;
      try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); ui.toast('Αντιγράφηκε ✓ — στείλ’ το στον Claude'); } } catch { try { await navigator.clipboard.writeText(txt); ui.toast('Αντιγράφηκε ✓'); } catch { /* */ } }
    });
    root.querySelectorAll('[data-shop]').forEach((c) => c.addEventListener('change', () => { const s = shopGet(); s[c.dataset.shop] = c.checked ? 1 : 0; try { localStorage.setItem(shopKey, JSON.stringify(s)); } catch { /* */ } ui.render(); }));
    root.querySelector('[data-shopclr]')?.addEventListener('click', () => { try { localStorage.removeItem(shopKey); } catch { /* */ } ui.render(); });
    root.querySelector('[data-wsave]')?.addEventListener('click', async () => {
      const w = parseAmount(root.querySelector('[name=fw]').value, true), fat = parseAmount(root.querySelector('[name=ffat]').value || '', true);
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
    ${last ? `<div class="row"><div class="grow"><div class="mid">${num(last.w, 2)} kg</div><div class="small muted">${dFull(last.d)}${last.src ? ` · ${esc(last.src)}` : ''}</div><div class="small" style="margin-top:2px">${esc(F.measTxt({ ...last, w: null }))}</div>${(() => { const pv = ws[ws.length - 2]; if (!pv) return ''; const dd = F.MEAS.filter(([k]) => k !== 'w' && last[k] != null && pv[k] != null).map(([k, l, u, d]) => { const x = last[k] - pv[k]; return `${l} ${x > 0 ? '+' : ''}${num(x, d)}${u ? ' ' + u : ''}`; }); return dd.length ? `<div class="small muted">από ${dFull(pv.d)}: ${esc(dd.join(' · '))}</div>` : ''; })()}</div>
      ${ws.length > 1 ? `<div style="text-align:right"><div class="${last.w <= first.w ? 'pos' : 'neg'}"><b>${last.w - first.w > 0 ? '+' : ''}${num(last.w - first.w, 2)} kg</b></div><div class="small muted">από ${dFull(first.d)}</div>${rate != null ? `<div class="small muted">${rate > 0 ? '+' : ''}${num(rate, 2)} kg/εβδ. (4 εβδ.)</div>` : ''}</div>` : ''}</div>${spark(ws.slice(-20))}` : '<div class="small muted">Καμία μέτρηση ακόμα.</div>'}
    <div class="row wrap" style="gap:6px;margin-top:10px"><input name="fw" inputmode="decimal" data-nocalc placeholder="κιλά" style="flex:1 1 40%;width:auto;min-width:0"><input name="ffat" inputmode="decimal" data-nocalc placeholder="λίπος %" style="flex:1 1 40%;width:auto;min-width:0"><span style="flex:1 1 150px;min-width:0"><input type="date" name="fwd" value="${today()}"></span><button class="btn sm primary" data-wsave style="width:auto">✓</button></div>
    ${ws.length ? `<details style="margin-top:8px"><summary class="small muted">Όλες οι μετρήσεις (${ws.length})</summary>${ws.slice().reverse().map((x) => `<div class="row small" style="padding:4px 0;border-top:1px solid var(--line)"><span class="grow">${dFull(x.d)}${x.src ? ` <span class="muted">· ${esc(x.src)}</span>` : ''}<br><span class="muted">${esc(F.measTxt({ ...x, w: null }))}</span></span><b>${num(x.w, 2)} kg</b><button class="btn sm ghost" data-wdel="${esc(x.id)}" style="width:auto;padding:2px 8px;margin-left:6px">✕</button></div>`).join('')}</details>` : ''}
  </div>`;
}
