// #/office… — Γραφείο της Χαράς: home, client payments, office expenses, clients, partners, statistics, fixed costs
import { esc, eur, today, dShort, dFull, MONTHS, MSHORT, parseAmount, norm, addMonths, addDays } from '../../util.js';
import { officeTasks } from '../chores.js';
import * as store from '../../store.js';
import * as O from '../../office.js';
import * as RO from '../../recops.js';
import { syncBadge } from '../../main.js';
import { sheet } from '../lessons/ui.js';
import { entryView, srcWhoHtml, bindSrcWho, srcOptions, partPickHtml, bindPartPick, resolvePart } from './entry.js';

const k0 = (x) => `${Math.round(x || 0).toLocaleString('el-GR')} €`;
let cmpM = 'inc';
const back = (h) => `<button class="btn sm ghost" data-back="${h || ''}">‹</button>`;
const bindCommon = (root, ui) => {
  root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => (b.dataset.back ? ui.go(b.dataset.back) : ui.back())));
  root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.go)));
  root.querySelectorAll('[data-pfee]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); pfeeSheet(); }));
};
/** the office pays back someone who paid office expenses (a shared record, so the other side sees it too) */
window.__repaySheet = (who) => repaySheet(who);
function repaySheet(who) {
  const x = O.officeDebts().find((d) => d.who === who); if (!x) return;
  sheet(`<div class="mid">Επιστροφή ${who === 'Άλκης' ? 'στον Άλκη' : 'σε ' + esc(who)}</div><div class="small muted">Το γραφείο του χρωστάει ${eur(x.owed)}. Δεν είναι έξοδο (το έξοδο μετρήθηκε ήδη), απλώς βγαίνουν τα χρήματα από το γραφείο.</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Ποσό (€)</span><input name="a" inputmode="decimal" value="${String(x.owed).replace('.', ',')}"></label><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${today()}"></label></div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { const a = parseAmount(el.querySelector('[name=a]').value); if (!a) return; await store.put('shared', null, { type: 'orep', d: el.querySelector('[name=d]').value || today(), a, to: who }); close(); };
  });
}
const pctS = (x) => (x ? String(Math.round(x * 10000) / 100).replace('.', ',') : '');
/** commission rates per payment method: % of the amount and/or a fixed € per payment */
function pfeeSheet() {
  const F = O.payFees(), H = O.payFeeHistory();
  const desc = (R) => Object.entries(R).map(([k, v]) => `${esc(k)} ${pctS(v.p) || 0}%${v.f ? ` + ${String(v.f).replace('.', ',')} €` : ''}`).join(' · ') || 'καμία προμήθεια';
  sheet(`<div class="mid">Προμήθειες κάρτας / IRIS</div><div class="small muted">Ό,τι κρατάει η τράπεζα σε κάθε πληρωμή. Μπαίνει μόνο του στα έξοδα του γραφείου, ένα ποσό τον μήνα για κάθε τρόπο («${O.COMM_CAT}»). Άδειο = καμία προμήθεια.</div>
    <label class="f" style="margin-top:10px"><span>Ισχύει για πληρωμές από</span><input type="date" name="from" value="${today()}"></label>
    <div class="small muted" style="margin:-4px 2px 4px">Οι πληρωμές πριν από αυτή την ημερομηνία κρατάνε τις χρεώσεις που ίσχυαν τότε.</div>
    <table class="t" style="margin:10px 0"><tr><th></th><th>% στο ποσό</th><th>+ € ανά πληρωμή</th></tr>
    ${O.FEE_PAYS.map((k) => `<tr><td>${esc(k)}</td><td><input data-p="${esc(k)}" inputmode="decimal" value="${pctS(F[k]?.p)}" placeholder="${k === 'POS' ? '1,2' : k === 'IRIS' ? '0,5' : '—'}" style="width:80px;padding:6px 8px"></td><td><input data-f="${esc(k)}" inputmode="decimal" value="${F[k]?.f ? String(F[k].f).replace('.', ',') : ''}" placeholder="0" style="width:70px;padding:6px 8px"></td></tr>`).join('')}</table>
    ${H.length ? `<div class="small" style="margin:0 2px 12px"><b>Ιστορικό</b>${H.slice().reverse().map((x, i) => `<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span style="flex:1">${x.from <= '2000-01-01' ? 'από την αρχή' : 'από ' + dFull(x.from)}: ${desc(x.rates)}</span><button class="btn sm ghost" data-delh="${esc(x.from)}" style="color:var(--red);width:auto;flex:none;margin:0">✕</button></div>`).join('')}</div>` : ''}
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelectorAll('[data-delh]').forEach((b) => b.addEventListener('click', async () => { await store.put(O.OSP, 'office', { type: 'opref', pfh: H.filter((x) => x.from !== b.dataset.delh), pfee: null }); close(); }));
    el.querySelector('[data-ok]').onclick = async () => {
      const out = {}; const from = el.querySelector('[name=from]').value || today();
      for (const k of O.FEE_PAYS) { const p = (parseAmount(el.querySelector(`[data-p="${k}"]`).value) || 0) / 100, f = parseAmount(el.querySelector(`[data-f="${k}"]`).value) || 0; if (p || f) out[k] = { p, f }; }
      await store.put(O.OSP, 'office', { type: 'opref', pfh: H.filter((x) => x.from !== from).concat([{ from, rates: out }]), pfee: null }); close();
    };
  });
}
const payRow = (r) => `<div class="item" data-go="#/office/in/${esc(r.id)}"><div class="dot">💶</div>
  <div class="grow"><div class="t">${esc(r.cl || '—')}</div><div class="s">${dShort(r.d)} · ${esc(r.svc || '')}${r.pay ? ' · ' + esc(r.pay) : ''}${r.part ? ' · 🤝 ' + esc(O.partner(r.part)?.name || '') : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div>
  <div class="right"><div class="amt pos">+${eur(r.a)}</div>${r.due ? `<div class="small ${r.due > 0 ? 'pos' : 'neg'}">${r.due > 0 ? 'χρωστάει' : 'του χρωστάς'} ${eur(Math.abs(r.due))}</div>` : ''}${r.rcpt ? (r.rpend ? '<div class="small" style="color:var(--amber, #b7791f)">🧾 για έκδοση</div>' : '<div class="small muted">🧾 απόδειξη</div>') : ''}</div></div>`;
const expRow = (r) => r.comm ? `<div class="item" data-pfee style="cursor:pointer"><div class="dot">💳</div>
  <div class="grow"><div class="t">${esc(r.desc)}</div><div class="s">${dShort(r.d)} · ${esc(r.cat)} · υπολογίζεται μόνο του</div></div><div class="amt">−${eur(r.a)}</div></div>` : `<div class="item" data-go="${r.sal ? `#/rec/${esc(r._sp)}/${esc(r.rec)}` : r.rec || r.ext ? `#/edit/${esc(r._sp)}/${encodeURIComponent(r.id)}` : `#/office/ex/${esc(r.id)}`}"><div class="dot">${r.sal ? '👩‍⚕️' : r.ext ? '🏠' : r.rec ? '↻' : '🧾'}</div>
  <div class="grow"><div class="t">${esc(r.desc || r.cat || '')}</div><div class="s">${dShort(r.d)} · ${esc(r.cat || '')}${r.part ? ' · 🤝 ' + esc(O.partner(r.part)?.name || '') : ''}${r.pay ? ' · ' + esc(r.pay) : ''}${r.ooff ? ' · το χρωστάει το γραφείο' : ''}</div></div>
  <div class="right"><div class="amt">−${eur(r.a)}</div>${r.inv ? `<div class="small muted">📑 τιμολόγιο · ΦΠΑ ${eur(O.invVat(r))}</div>` : ''}</div></div>`;

let monthOff = 0;
const L = (period, f) => `#/office/list/${period}/${encodeURIComponent(f)}`;
const home = {
  html() {
    const t = today(); const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + monthOff);
    const m = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`;
    const z = O.monthTotals(m); const ly = O.totals(`${Number(m.slice(0, 4)) - 1}${m.slice(4)}-01`, `${Number(m.slice(0, 4)) - 1}${m.slice(4)}-${monthOff === 0 ? t.slice(8) : '31'}`);
    const owed = O.partners().map((p) => ({ p, ...O.partnerStatus(p.id) })).filter((x) => Math.abs(x.owed) > 0.004);
    const recent = O.incomes().slice(0, 8);
    const upcoming = O.expenses(true).filter((r) => r.d > t && r.d <= addMonths(t, 1).slice(0, 10)).reverse().slice(0, 6);
    const pend = O.pendingReceipts();
    const odebts = O.officeDebts().filter((x) => x.owed > 0.004);
    return `<div class="top"><h1>Γραφείο</h1>${syncBadge()}</div>
    <span class="ac" style="margin-bottom:10px"><input type="search" name="find" placeholder="🔍 Πελάτης (όνομα)" autocomplete="off"><span class="ac-list" data-ac hidden></span></span>
    <div class="grid2 quick" style="margin-bottom:12px"><a class="btn green" href="#/office/in/new">+ Έσοδο γραφείου</a><a class="btn red" href="#/office/ex/new">− Έξοδο γραφείου</a></div>
    <div class="card">
      <div class="row"><button class="btn sm ghost" data-m="-1">◀</button><div class="grow center mid">${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}${monthOff === 0 ? ' <span class="small muted">ως σήμερα</span>' : ''}</div>
        <button class="btn sm ghost" data-m="1" ${monthOff >= 0 ? 'disabled' : ''}>▶</button></div>
      <div class="grid3 center" style="margin-top:10px">
        <div data-go="${L(m, 'in')}" style="cursor:pointer"><div class="small muted">Έσοδα ›</div><div class="mid pos">${eur(z.inc)}</div></div>
        <div data-go="${L(m, 'ex')}" style="cursor:pointer"><div class="small muted">Έξοδα ›</div><div class="mid neg">${eur(z.exp)}</div></div>
        <div data-go="#/office/list/${m}" style="cursor:pointer"><div class="small muted">Κέρδος ›</div><div class="mid ${z.inc - z.exp < 0 ? 'neg' : 'pos'}">${eur(z.inc - z.exp)}</div></div></div>
      <div class="small muted center" style="margin-top:6px">Κέρδος = έσοδα − έξοδα του μήνα (πριν τον μισθό σου) · πέρσι τον ίδιο μήνα: ${eur(ly.inc - ly.exp)}</div>
      <details style="margin-top:8px"><summary class="small" style="cursor:pointer;text-align:center">Λεπτομέρειες μήνα</summary>
        <div class="small" style="margin-top:6px;line-height:1.7">
          <div class="row"><span class="grow">Πληρωμές πελατών</span><b>${z.n}</b></div>
          <div class="row"><span class="grow"><a href="${L(m, 'rcpt')}">Από αυτές με απόδειξη</a></span><b>${eur(z.rcpt)}</b></div>
          <div class="row"><span class="grow">Έσοδα χωρίς τον ΦΠΑ</span><b>${eur(z.net)}</b></div>
          <div class="row"><span class="grow">ΦΠΑ αποδείξεων (<span data-vatset style="text-decoration:underline;cursor:pointer">${String(Math.round(O.vatRate() * 1000) / 10).replace('.', ',')}%</span>)</span><b>${eur(z.vat)}</b></div>
          ${z.ninv ? `<div class="row"><span class="grow"><a href="${L(m, 'inv')}">Αγορές με τιμολόγιο</a> · ΦΠΑ ${eur(z.ivat)}</span><b>${eur(z.inv)}</b></div>` : ''}
          ${z.fee ? `<div class="row"><span class="grow">Αμοιβές συνεργατών (μέσα στα έξοδα)</span><b>${eur(z.fee)}</b></div>` : ''}
          ${z.disc ? `<div class="row"><span class="grow">Εκπτώσεις σε πελάτες συνεργατών</span><b>${eur(z.disc)}</b></div>` : ''}
          <div class="row"><span class="grow"><span data-pfee style="text-decoration:underline;cursor:pointer">Προμήθειες κάρτας / IRIS</span></span><b>${eur(z.byCat.get(O.COMM_CAT) || 0)}</b></div>
          <div class="row"><span class="grow">Μισθός σου</span><b>${eur(z.sal)}</b></div>
          <div class="row"><span class="grow">Μένουν στο γραφείο (κέρδος − μισθός)</span><b class="${z.res < 0 ? 'neg' : 'pos'}">${eur(z.res)}</b></div>
          <div class="row muted"><span class="grow">Ίδιος μήνας πέρσι</span><span>έσοδα ${eur(ly.inc)} · έξοδα ${eur(ly.exp)}</span></div>
        </div></details></div>
    ${(() => { const due = O.recDue(); if (!due.length) return '';
      return `<div class="card" style="border-left:4px solid var(--teal)"><div class="row"><b class="grow">↻ Πάγια που ήρθαν (${due.length})</b>${due.length > 1 ? '<button class="btn sm" data-rok-all style="width:auto">✓ Όλα</button>' : ''}</div>
      <div class="small muted" style="margin:2px 0 6px">Μετράνε στα έξοδα του γραφείου όταν πατήσεις ✓ (πληρώθηκε). Το ✓ το περνάει με τη σημερινή ημερομηνία· με το μολύβι αλλάζεις ποσό ή ημερομηνία (μόνο αυτή τη φορά ή και για τα επόμενα).</div>
      ${due.map((r) => `<div class="row" style="gap:6px;border-top:1px solid var(--line);padding:6px 0"><span class="grow">${esc(r.desc)} <b>${eur(r.a)}</b> <span class="small muted">· ${dShort(r.d)}${r.cat ? ' · ' + esc(r.cat) : ''}</span></span>
        <button class="btn sm ghost" data-redit="${esc(r.id)}" title="Αλλαγή ποσού / ημερομηνίας" style="width:auto;padding:5px 9px;color:var(--ink);display:inline-flex"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
        <button class="btn sm" data-rok="${esc(r.id)}" title="Πληρώθηκε" style="width:auto;padding:5px 12px">✓</button>
        <button class="btn sm ghost" data-rskip="${esc(r.id)}" title="Όχι αυτή τη φορά" style="width:auto;padding:5px 9px">✕</button></div>`).join('')}</div>`; })()}
    ${pend.length ? (() => { const tot = pend.reduce((s, r) => s + (r.a || 0), 0);
      return `<div class="card"><div class="row"><b class="grow">🧾 Αποδείξεις για έκδοση (${pend.length})</b><b>${eur(tot)}</b></div>
      <div class="small muted" style="margin:2px 0 6px">Πάτα OK όταν κόψεις την απόδειξη· πάτα τη γραμμή για την πληρωμή.</div>
      ${pend.map((r) => { const sp = O.split(r.a || 0, true, r.vr != null ? r.vr : O.vatRate()); return `<div class="row" data-go="#/office/in/${esc(r.id)}" style="cursor:pointer;border-top:1px solid var(--line, #e5e5e5);padding:6px 0;gap:8px">
        <div class="grow"><div><b>${esc(r.cl || '—')}</b> <span class="small muted">· ${dShort(r.d)}${r.svc ? ' · ' + esc(r.svc) : ''}${r.pay ? ' · ' + esc(r.pay) : ''}</span></div>
        <div class="small muted">Χωρίς ΦΠΑ ${eur(sp.net)} · ΦΠΑ ${eur(sp.vat)} · Σύνολο <b>${eur(r.a)}</b></div></div>
        <button class="btn sm" data-rok="${esc(r.id)}" style="width:auto;flex:none">OK</button></div>`; }).join('')}
      ${pend.length > 1 ? `<button class="btn sm ghost" data-rall style="margin-top:6px">✓ Τις έκοψα όλες</button>` : ''}</div>`; })() : ''}
    
    <h2>Τελευταίες πληρωμές</h2>
    <div class="list">${recent.map(payRow).join('') || '<div class="item muted">Καμία ακόμα</div>'}</div>
    ${upcoming.length ? `<h2>Έρχονται (30 μέρες)</h2><div class="list">${upcoming.map(expRow).join('')}</div>` : ''}`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelectorAll('[data-rok]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); await store.put(O.OSP, b.dataset.rok, { rpend: null, rdone: today() }); ui.toast('Η απόδειξη βγήκε από την αναμονή ✓'); }));
    const recPut = (id, f) => { const r = O.recDue().find((x) => x.id === id); return store.put(r?._sp || O.OSP, id, { type: 'recx', ...f }); };
    // ✓ = πληρώθηκε σήμερα: μπαίνει στα έξοδα με τη σημερινή ημερομηνία (όχι της προγραμματισμένης)
    const okToday = (r) => recPut(r.id, { ok: 1, ...(r.d < today() ? { d: today() } : {}) });
    root.querySelectorAll('[data-rok]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); const r = O.recDue().find((x) => x.id === b.dataset.rok); if (r) await okToday(r); ui.toast('Μπήκε στα έξοδα σήμερα ✓'); }));
    root.querySelector('[data-rok-all]')?.addEventListener('click', async () => { for (const r of O.recDue()) await okToday(r); ui.toast('Μπήκαν στα έξοδα ✓'); });
    root.querySelectorAll('[data-rskip]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); if (!(await ui.confirm('Να μη μετρήσει αυτή τη φορά;', 'Όχι αυτή τη φορά'))) return; await recPut(b.dataset.rskip, { skip: 1 }); }));
    root.querySelectorAll('[data-redit]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const r = O.recDue().find((x) => x.id === b.dataset.redit); if (!r) return;
      import('../lessons/ui.js').then(({ sheet }) => sheet(`<div class="mid">${esc(r.desc)}</div><div class="small muted" style="margin-bottom:8px">αυτή τη φορά</div>
        <div class="grid2"><label class="f"><span>Ποσό €</span><input name="ra" inputmode="decimal" value="${String(r.a).replace('.', ',')}"></label><label class="f"><span>Πληρώθηκε στις</span><input type="date" name="rd" value="${r.d < today() ? today() : r.d}"></label></div>
        <button class="btn primary" data-ok="one" style="width:100%">✓ Μόνο αυτή τη φορά</button>
        <button class="btn" data-ok="fwd" style="width:100%;margin-top:6px">✓ Και για τα επόμενα (νέο ποσό)</button>
        <button class="btn ghost" data-no style="width:100%">Άκυρο</button>`, (el, close) => {
        el.querySelector('[data-no]').onclick = close;
        el.querySelectorAll('[data-ok]').forEach((btn) => { btn.onclick = async () => {
          const a = parseAmount(el.querySelector('[name=ra]').value); if (a == null) { ui.toast('Γράψε ποσό'); return; } const d = el.querySelector('[name=rd]').value;
          const od = r.id.split('@')[1];
          await recPut(r.id, { a, ok: 1, ...(d && d !== od ? { d } : {}) });
          if (btn.dataset.ok === 'fwd') {           // τα επόμενα με το νέο ποσό (οι προηγούμενες φορές μένουν όπως ήταν)
            const def = store.records('rec').find((x) => x.id === r.rec);
            if (def) { const nx = def.unit === 'd' ? addDays(od, def.every || 1) : addMonths(od, def.every || 1); await RO.fromHere(def, nx, { a, start: nx }); }
          }
          close(); ui.toast(btn.dataset.ok === 'fwd' ? 'Μπήκε στα έξοδα · νέο ποσό και για τα επόμενα ✓' : 'Μπήκε στα έξοδα ✓');
        }; });
      }));
    }));
    root.querySelector('[data-rall]')?.addEventListener('click', async () => { const ids = O.pendingReceipts().map((r) => r.id); if (!(await ui.confirm(`Κόπηκαν και οι ${ids.length} αποδείξεις;`, 'Ναι, όλες'))) return; for (const id of ids) await store.put(O.OSP, id, { rpend: null, rdone: today() }); ui.toast('Έγινε ✓'); });
    root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { monthOff = Math.min(0, monthOff + Number(b.dataset.m)); ui.render(); }));
    const fi = root.querySelector('[name=find]'), box = root.querySelector('[data-ac]');
    const showF = () => { const q = norm(fi.value).trim(); if (!q) { box.hidden = true; return; }
      const hits = O.clients().filter((c) => norm(c.name).includes(q)).sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1) || (a.last < b.last ? 1 : -1)).slice(0, 8);
      box.innerHTML = hits.map((c) => `<button type="button" data-acv="${esc(c.name)}"><b>${esc(c.name)}</b><span class="small muted">${c.n ? `${c.n}× · ${dFull(c.last)}` : 'χωρίς πληρωμές ακόμα'}</span></button>`).join('') || '<button type="button" disabled><span class="muted">Κανένας πελάτης</span></button>'; box.hidden = false; };
    fi.addEventListener('input', showF); fi.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
    box.addEventListener('pointerdown', (e) => e.preventDefault());
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-acv]'); if (b) ui.go(`#/office/c/${encodeURIComponent(b.dataset.acv)}`); });
    fi.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const b = box.querySelector('[data-acv]'); if (b) ui.go(`#/office/c/${encodeURIComponent(b.dataset.acv)}`); });
    root.querySelector('[data-vatset]')?.addEventListener('click', () => sheet(`<div class="mid">ΦΠΑ στις αποδείξεις</div><div class="small muted">Ισχύει για τις νέες πληρωμές με απόδειξη (οι παλιές κρατάνε το ποσοστό που είχαν).</div>
      <label class="f" style="margin-top:10px"><span>Ποσοστό ΦΠΑ (%)</span><input name="v" inputmode="decimal" value="${String(Math.round(O.vatRate() * 1000) / 10).replace('.', ',')}"></label>
      <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-ok]').onclick = async () => { const v = parseAmount(el.querySelector('[name=v]').value); if (v == null) return; await store.put(O.OSP, 'office', { type: 'opref', vat: v / 100 }); close(); };
    }));
  },
};
function salarySheet(ui) {
  const s = O.salaryDef();
  if (s) { ui.go(`#/rec/${s._sp}/${s.id}`); return; }
  sheet(`<div class="mid">👩‍⚕️ Μισθός Χαράς</div><div class="small muted">Κάθε μήνα βγαίνει από το γραφείο (έξοδο) και μπαίνει στα προσωπικά σου (έσοδο «Μισθός»). Αλλαγές ποσού αργότερα: πατάς ξανά εδώ.</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Ποσό τον μήνα (€)</span><input name="a" inputmode="decimal" placeholder="π.χ. 2000"></label>
    <label class="f"><span>Πρώτη φορά</span><input type="date" name="start" value="${today()}"></label></div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const a = parseAmount(el.querySelector('[name=a]').value); if (!a) { ui.toast('Γράψε ποσό'); return; }
      await store.put(O.OSP, null, { type: 'rec', name: O.SAL_NAME, a, cat: 'Μισθός', kind: 'Έσοδο', payer: 'Χαρά', for: '', unit: 'm', every: 1, start: el.querySelector('[name=start]').value || today(), salary: 1 });
      close(); ui.toast('Ο μισθός μπήκε ✓');
    };
  });
}
function goalSheet(ui) {
  const pr = O.pref(); const v = (x) => (x ? String(x).replace('.', ',') : '');
  sheet(`<div class="mid">🏢 Υπόλοιπο γραφείου</div><div class="small muted">Γράψε πόσα έχει πραγματικά το γραφείο (λογαριασμός + μετρητά) μια μέρα. Από εκεί και πέρα προσθέτει τα έσοδα και αφαιρεί τα έξοδα και τον μισθό σου.</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Πραγματικό υπόλοιπο (€)</span><input name="open" inputmode="decimal" value="${v(pr.open)}" placeholder="π.χ. 1500"></label>
    <label class="f"><span>Στις</span><input type="date" name="asOf" value="${esc(pr.asOf || today())}"></label></div>
    <label class="f"><span>Στόχος μαξιλαριού γραφείου (€)</span><input name="goal" inputmode="decimal" value="${v(pr.goal)}" placeholder="π.χ. 3 × πάγια μήνα"></label>
    <div class="small muted" style="margin-bottom:10px">Πάγια γραφείου τον μήνα: ${eur(O.fixed().reduce((s, x) => s + (x.m || 0), 0))} — συνήθως μαξιλάρι = 3–6 μήνες πάγια.</div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { const open = el.querySelector('[name=open]').value.trim(); await store.put(O.OSP, 'office', { type: 'opref', goal: parseAmount(el.querySelector('[name=goal]').value) || 0, open: parseAmount(open) || 0, asOf: open ? el.querySelector('[name=asOf]').value || today() : null }); close(); };
  });
}

let listQ = '';
const list = {
  html([arg]) {
    const sl = (arg || '').indexOf('/'); let m = sl < 0 ? arg : arg.slice(0, sl); const flt = sl < 0 ? '' : arg.slice(sl + 1);
    m = m || today().slice(0, 7); const isY = m.length === 4;
    const n = norm(listQ).trim();
    const F = O.filtered(n ? '' : m, flt);
    const inc = n ? O.incomes(true).filter((r) => norm(`${r.cl} ${r.svc} ${r.note || ''} ${r.pay || ''}`).includes(n)) : F.inc;
    const exp = n ? O.expenses(true).filter((r) => norm(`${r.desc} ${r.cat} ${r.note || ''}`).includes(n)) : F.exp;
    const all = [...inc.map((r) => ({ r, k: 'in' })), ...exp.map((r) => ({ r, k: 'ex' }))].sort((a, b) => (a.r.d < b.r.d ? 1 : -1));
    const si = inc.reduce((s, r) => s + (r.a || 0), 0), se = exp.reduce((s, r) => s + (r.a || 0), 0);
    let html = '', last = '';
    for (const { r, k } of all.slice(0, 400)) { if (r.d !== last) { html += `<div class="day">${dShort(r.d)}${n ? ' ' + r.d.slice(0, 4) : ''}</div>`; last = r.d; } html += k === 'in' ? payRow(r) : expRow(r); }
    const [y, mo] = m.split('-').map(Number); const nav = (d) => (isY ? String(y + d) : addMonths(`${m}-01`, d).slice(0, 7)) + (flt ? '/' + flt : '');
    return `<div class="top">${back('#/office')}<h1>Κινήσεις γραφείου</h1></div>
    <input type="search" name="q" placeholder="🔍 Πελάτης, υπηρεσία, έξοδο…" value="${esc(listQ)}" style="margin-bottom:10px">
    ${n ? '' : `<div class="row" style="margin-bottom:8px"><button class="btn sm ghost" data-mm="${esc(nav(-1))}">◀</button><div class="grow center mid">${isY ? y : `${MONTHS[mo - 1]} ${y}`}</div><button class="btn sm ghost" data-mm="${esc(nav(1))}">▶</button></div>`}
    ${flt && !n ? `<div class="note row" style="margin-bottom:8px"><span class="grow">${esc(O.FILTER_LABEL(flt))}</span><button class="btn sm ghost" data-mm="${esc(m)}">✕</button></div>` : ''}
    <div class="card grid3 center" style="padding:10px 6px;margin-bottom:8px"><div><div class="small muted">Έσοδα</div><b class="pos">${eur(si)}</b></div><div><div class="small muted">Έξοδα</div><b class="neg">${eur(se)}</b></div><div><div class="small muted">Διαφορά</div><b class="${si - se < 0 ? 'neg' : 'pos'}">${eur(si - se)}</b></div></div>
    <div class="list">${html || '<div class="item muted">Καμία κίνηση</div>'}</div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelectorAll('[data-mm]').forEach((b) => b.addEventListener('click', () => ui.go(`#/office/list/${encodeURI(b.dataset.mm)}`)));
    const qi = root.querySelector('[name=q]');
    qi.addEventListener('input', () => { listQ = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { ui.render(); const x = document.querySelector('[name=q]'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); });
  },
};

let clQ = '';
const clientsView = {
  html() {
    const n = norm(clQ).trim(); const t = today();
    const all = O.clients(); const cs = all.filter((c) => !n || norm(c.name).includes(n) || (c.card?.phone || '').includes(n)).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name.localeCompare(b.name, 'el')));
    const act = cs.filter((c) => c.last && c.last >= addMonths(t, -2)); const noPay = all.filter((c) => !c.n).length;
    return `<div class="top">${back('#/office')}<h1>Πελάτες</h1><button class="btn sm primary" data-newcl>+ Πελάτης</button></div>
    <input type="search" name="q" placeholder="🔍 Όνομα ή τηλέφωνο" value="${esc(clQ)}" style="margin-bottom:8px">
    <div class="small muted" style="margin:0 4px 8px">${cs.length} πελάτες · ${act.length} με επίσκεψη τους τελευταίους 2 μήνες${noPay && !n ? ` · ${noPay} χωρίς πληρωμές (από τη λίστα πελατών)` : ''}</div>
    <div class="list">${cs.slice(0, 300).map((c) => `<div class="item" data-go="#/office/c/${encodeURIComponent(c.name)}"><div class="dot">${esc(c.name.slice(0, 1))}</div>
      <div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${c.n ? `${c.n} ${c.n === 1 ? 'πληρωμή' : 'πληρωμές'} · τελευταία ${dFull(c.last)}${c.lastSvc ? ' · ' + esc(c.lastSvc) : ''}` : `ανενεργός${c.card?.phone ? ' · ' + esc(c.card.phone) : ''}`}</div></div>
      <div class="amt ${c.n ? '' : 'muted'}">${c.n ? eur(c.sum) : '—'}</div></div>`).join('') || '<div class="item muted">Κανένας</div>'}</div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelector('[data-newcl]').addEventListener('click', () => clientSheet(ui, null, clQ));
    const qi = root.querySelector('[name=q]');
    qi.addEventListener('input', () => { clQ = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { ui.render(); const x = document.querySelector('[name=q]'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); });
  },
};
const clientView = {
  html([name]) {
    const ps = O.clientPays(name); const sum = ps.reduce((s, r) => s + (r.a || 0), 0); const due = O.clientDue(name); const cd = O.clientCard(name);
    return `<div class="top">${back()}<h1>${esc(name)}</h1><button class="btn sm" data-card>${cd ? 'Στοιχεία' : '+ Στοιχεία'}</button></div>
    ${(() => { const s = O.clientSource(name); return s ? `<div class="small muted" style="margin:-4px 4px 8px">Σε έμαθε από: <b>${esc(O.srcLabel(s))}</b>${s.who ? ` · ${s.src === 'Σύσταση από πελάτη' ? `<a href="#/office/c/${encodeURIComponent(s.who)}">${esc(s.who)}</a>` : esc(s.who)}` : ''}${s.set ? '' : ' (από τις πληρωμές του)'}</div>` : '<div class="small muted" style="margin:-4px 4px 8px">Από πού σε έμαθε: — (πάτα «Στοιχεία»)</div>'; })()}
    ${cd && (cd.phone || cd.email || cd.note) ? `<div class="card small">${cd.phone ? `📞 <a href="tel:${esc(cd.phone.replace(/[^\d+]/g, ''))}">${esc(cd.phone)}</a>` : ''}${cd.phone && cd.email ? ' · ' : ''}${cd.email ? `✉️ <a href="mailto:${esc(cd.email)}">${esc(cd.email)}</a>` : ''}${cd.note ? `<div class="muted" style="margin-top:4px">${esc(cd.note)}</div>` : ''}</div>` : ''}
    ${due ? `<div class="card kpi"><div class="label">${due > 0 ? 'Σου χρωστάει' : 'Του/της χρωστάς'}</div><div class="big ${due > 0 ? 'pos' : 'neg'}">${eur(Math.abs(due))}</div><div class="small muted">από την τελευταία πληρωμή — διορθώνεται εκεί</div></div>` : ''}
    <div class="grid3"><div class="card kpi"><div class="label">Σύνολο</div><div class="mid">${eur(sum)}</div></div>
      <div class="card kpi"><div class="label">Πληρωμές</div><div class="mid">${ps.length}</div></div>
      <div class="card kpi"><div class="label">Από</div><div class="mid">${ps.length ? dFull(ps[ps.length - 1].d) : '—'}</div></div></div>
    <a class="btn green" style="width:100%;margin-bottom:12px" href="#/office/in/new?cl=${encodeURIComponent(name)}">+ Έσοδο από ${esc(name.split(' ')[0])}</a>
    <div class="list">${ps.map(payRow).join('')}</div>`;
  },
  mount(root, [name], ui) { bindCommon(root, ui); root.querySelector('[data-card]').addEventListener('click', () => clientSheet(ui, O.clientCard(decodeURIComponent(name)), decodeURIComponent(name))); },
};
/** a client's card: name, phone, e-mail, note (renaming the card does not touch past payments) */
function clientSheet(ui, c, name = '') {
  sheet(`<div class="mid">${c ? 'Στοιχεία πελάτη' : 'Νέος πελάτης'}</div>
    <label class="f" style="margin-top:10px"><span>Ονοματεπώνυμο</span><input name="name" value="${esc(c?.name || name || '')}"></label>
    <div class="grid2"><label class="f"><span>Κινητό</span><input name="phone" inputmode="tel" value="${esc(c?.phone || '')}"></label><label class="f"><span>E-mail</span><input name="email" inputmode="email" value="${esc(c?.email || '')}"></label></div>
    ${(() => { const cur = c?.src ? { src: c.src, part: c.srcPart, who: c.srcWho } : (name ? O.clientSource(name) : null); const parts = O.partners();
      return `<label class="f"><span>Από πού σε έμαθε</span><select name="src"><option value=""></option>${srcOptions(cur?.src)}</select></label>
      <label class="f" data-srcpart style="${cur?.src === 'Συνεργαζόμενος χώρος' ? '' : 'display:none'}"><span>Ποιος χώρος / επιχείρηση σε σύστησε</span>${partPickHtml('srcPart', cur?.part)}</label>
      ${srcWhoHtml(cur?.src, cur?.who)}`; })()}
    <label class="f"><span>Σημείωση</span><input name="note" value="${esc(c?.note || '')}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${c ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή στοιχείων</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.del(c._sp, c.id); close(); });
    bindSrcWho(el, 'src', 'srcWho', (s) => { el.querySelector('[data-srcpart]').style.display = s === 'Συνεργαζόμενος χώρος' ? '' : 'none'; });
    bindPartPick(el, 'srcPart');
    el.querySelector('[data-ok]').onclick = async () => {
      const v = (k) => el.querySelector(`[name=${k}]`).value.trim() || null; const nm = v('name'); if (!nm) return;
      await store.put(O.OSP, c?.id || null, { type: 'ocl', name: nm, phone: v('phone'), email: v('email'), note: v('note'), src: v('src'), srcWho: v('src') && v('src') !== 'Συνεργαζόμενος χώρος' ? v('srcWho') : null, srcPart: v('src') === 'Συνεργαζόμενος χώρος' ? await resolvePart(v('srcPart'), v('srcPartN')) : null }); close();
      if (!c) ui.go(`#/office/c/${encodeURIComponent(nm)}`);
    };
  });
}

const partnersView = {
  html() {
    const ps = O.partners().map((p) => ({ p, c: O.partnerClients(p.id) })).sort((a, b) => (a.p.active === false) - (b.p.active === false) || b.c.n - a.c.n || a.p.name.localeCompare(b.p.name, 'el')).map((x) => x.p);
    return `<div class="top">${back('#/office')}<h1>Συνεργάτες</h1><button class="btn sm primary" data-new>+ Συνεργάτης</button></div>
    <div class="small muted" style="margin:-4px 4px 10px">Χώροι και επιχειρήσεις που σου στέλνουν πελάτες (στούντιο, γυμναστήρια, φαρμακεία, γιατροί…). Μπαίνουν και μόνοι τους όταν γράφεις νέο πελάτη «από συνεργαζόμενο χώρο». Πάτα έναν για στατιστικά, έκπτωση και αμοιβή.</div>
    <div class="list">${ps.map((p) => { const s = O.partnerStatus(p.id); return `<div class="item" style="display:block;${p.active === false ? 'opacity:.6' : ''}">
      <div class="row" data-go="#/office/p/${esc(p.id)}" style="cursor:pointer"><div class="grow"><div class="t">${esc(p.name)} <span class="small muted">· ${p.pct ? `αμοιβή ${fmtPct(p.pct)}` : 'χωρίς αμοιβή'}${p.disc ? ` · έκπτωση πελάτη ${Math.round(p.disc * 100)}%` : ''}${p.active === false ? ' · ανενεργός' : ''}</span></div>
        ${(() => { const c = O.partnerClients(p.id); return `<div class="s">${c.n} ${c.n === 1 ? 'πελάτης' : 'πελάτες'}${c.ny ? ` (${c.ny} φέτος)` : ''}${c.sum ? ` · έφεραν ${eur(c.sum)}` : ''}${s.fees || s.paid ? ` · αμοιβές ${eur(s.fees)} · πληρώθηκαν ${eur(s.paid)}` : ''}</div>`; })()}</div>
        <div class="right"><div class="amt ${s.owed > 0.004 ? 'neg' : 'muted'}">${s.owed > 0.004 ? eur(s.owed) : '✓'}</div><div class="small muted">${s.owed > 0.004 ? 'τους χρωστάς' : 'εντάξει'}</div></div></div>
      ${s.owed > 0.004 ? `<button class="btn sm" style="margin-top:8px" data-pay="${esc(p.id)}">Πλήρωσα ${esc(p.name)}</button>` : ''}</div>`; }).join('') || '<div class="item muted">Κανένας ακόμα</div>'}</div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelector('[data-new]').addEventListener('click', () => partnerSheet(ui, null));
    root.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', () => { const s = O.partnerStatus(b.dataset.pay); ui.go(`#/office/ex/new?part=${b.dataset.pay}&a=${String(Math.round(s.owed * 100) / 100).replace('.', ',')}`); }));
  },
};
const fmtPct = (x) => { const p = (x || 0) * 100; return Math.abs(p - 100 / 3) < 0.01 ? '⅓ (33,3%)' : `${String(Math.round(p * 10) / 10).replace('.', ',')}%`; };
function partnerSheet(ui, p) {
  sheet(`<div class="mid">${p ? 'Συνεργάτης' : 'Νέος συνεργάτης'}</div>
    <label class="f" style="margin-top:10px"><span>Όνομα</span><input name="name" value="${esc(p?.name || '')}" placeholder="π.χ. Μαρία"></label>
    <label class="f"><span>Αμοιβή συνεργασίας (ποσοστό)</span><input name="pct" value="${p ? (Math.abs((p.pct || 0) - 1 / 3) < 1e-6 ? '1/3' : String(Math.round((p.pct || 0) * 1000) / 10).replace('.', ',') + '%') : '0%'}" placeholder="0% = χωρίς αμοιβή · π.χ. 20% ή 1/3"></label>
    <label class="f"><span>Έκπτωση στον πελάτη που έρχεται από εκεί (%)</span><input name="disc" inputmode="decimal" value="${p ? (p.disc ? String(Math.round(p.disc * 1000) / 10).replace('.', ',') : '') : '15'}" placeholder="π.χ. 15 — άδειο = καμία"></label>
    <label class="row small" style="margin:0 2px 12px"><input type="checkbox" name="active" style="width:auto" ${p?.active === false ? '' : 'checked'}> Ενεργός (εμφανίζεται στις πληρωμές)</label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${p ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (O.partnerStatus(p.id).n) { ui.toast('Έχει πληρωμές — κάν’ τον ανενεργό'); return; }
      await store.del(p._sp, p.id); close();
    });
    el.querySelector('[data-ok]').onclick = async () => {
      const name = el.querySelector('[name=name]').value.trim(); if (!name) return;
      const raw = el.querySelector('[name=pct]').value.trim(); let pct = parseAmount(raw.replace('%', '')) || 0; if (raw.endsWith('%') || pct > 1) pct /= 100;
      const dsc = (parseAmount(el.querySelector('[name=disc]').value.replace('%', '')) || 0) / 100;
      await store.put(p?._sp || O.OSP, p?.id || null, { type: 'opart', name, pct, disc: dsc || null, active: el.querySelector('[name=active]').checked });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}

/** «Πηγές πελατών»: for any period, how many new clients each source brought, what they paid, who came back, and the advertising cost */
const SR = { p: 'y', from: '', to: '', open: '' };
const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function srRange() {
  const t = today(), y = Number(t.slice(0, 4)), n = new Date(t + 'T12:00');
  const back = (m) => { const d = new Date(n); d.setMonth(d.getMonth() - m); d.setDate(d.getDate() + 1); return isoD(d); };
  return ({ m: [t.slice(0, 8) + '01', t], m3: [back(3), t], m6: [back(6), t], y: [`${y}-01-01`, t], ly: [`${y - 1}-01-01`, `${y - 1}-12-31`], all: ['2000-01-01', t], c: [SR.from || `${y}-01-01`, SR.to || t] })[SR.p];
}
const sourcesView = {
  html() {
    const [from, to] = srRange(); const S = O.sourceStats(from, to);
    const pc = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
    const card = (x) => {
      const op = SR.open === x.src; const avg = x.n ? x.sum / x.n : 0;
      return `<div class="card" data-sopen="${esc(x.src)}" style="cursor:pointer">
        <div class="row"><b class="grow">${x.src === 'Συνεργαζόμενος χώρος' ? '🤝 ' : ''}${esc(x.src)}</b><b>${x.n} ${x.n === 1 ? 'νέος' : 'νέοι'}</b><span class="small muted" style="width:44px;text-align:right">${pc(x.n, S.n)}</span></div>
        ${S.n ? `<div class="bar" style="margin-top:4px"><i style="width:${Math.round((x.n / Math.max(1, S.list[0].n)) * 100)}%"></i></div>` : ''}
        <div class="small" style="margin-top:6px;line-height:1.7">
          ${x.n ? `<div class="row"><span class="grow">Πλήρωσαν μέχρι σήμερα</span><b>${eur(x.sum)}</b></div>
          <div class="row"><span class="grow">Ανά πελάτη (μ.ό.)</span><b>${eur(avg)}</b></div>
          <div class="row"><span class="grow">Ξαναήρθαν (πάνω από 1 πληρωμή)</span><b>${x.back} / ${x.n} · ${pc(x.back, x.n)}</b></div>` : ''}
          ${x.cost ? `<div class="row"><span class="grow">Κόστος ${x.src === 'Συνεργαζόμενος χώρος' ? '(αμοιβές + εκπτώσεις)' : 'διαφήμισης'}</span><b class="neg">${eur(x.cost)}</b></div>
          ${x.n ? `<div class="row"><span class="grow">Κόστος ανά νέο πελάτη</span><b>${eur(x.cost / x.n)}</b></div>
          <div class="row"><span class="grow">Απόδοση (έσοδα ÷ κόστος)</span><b class="${x.sum >= x.cost ? 'pos' : 'neg'}">${String(Math.round((x.sum / x.cost) * 10) / 10).replace('.', ',')}×</b></div>` : '<div class="muted">Κανένας νέος πελάτης ακόμα από αυτή τη διαφήμιση</div>'}` : ''}
        </div>
        ${op ? `<div style="margin-top:8px;border-top:1px solid var(--line, #ddd);padding-top:6px">
          ${x.subs.length > 1 || (x.subs[0] && x.subs[0].k !== '—') ? `<div class="small muted" style="margin-bottom:4px">${x.src === 'Συνεργαζόμενος χώρος' ? 'Ανά χώρο' : 'Ανά «ποιος / ποιο»'}</div>${x.subs.map((y) => `<div class="row small" style="margin:3px 0"><span class="grow">${y.k === '—' ? '<span class="muted">χωρίς λεπτομέρεια</span>' : esc(y.k)}</span><span style="width:70px;text-align:right">${y.n} ${y.n === 1 ? 'νέος' : 'νέοι'}</span><b style="width:80px;text-align:right">${eur(y.sum)}</b>${y.cost ? `<span class="small neg" style="width:70px;text-align:right">−${eur(y.cost)}</span>` : ''}</div>`).join('')}` : ''}
          ${x.costs.length ? `<div class="small muted" style="margin:8px 0 4px">Έξοδα διαφήμισης</div>${x.costs.map((r) => `<div class="row small" data-go="#/office/ex/${esc(r.id)}" style="margin:3px 0"><span class="grow">${dShort(r.d)} · ${esc(r.desc || r.cat || '')}</span><b>${eur(r.a)}</b></div>`).join('')}` : ''}
          ${x.list.length ? `<div class="small muted" style="margin:8px 0 4px">Πελάτες</div>${x.list.map((c) => `<div class="row small" data-go="#/office/c/${encodeURIComponent(c.name)}" style="margin:3px 0"><span class="grow">${esc(c.name)}${c.who && x.src !== 'Συνεργαζόμενος χώρος' ? ` <span class="muted">· ${esc(c.who)}</span>` : ''}</span><span class="muted" style="width:62px;text-align:right">${dShort(c.first)}</span><span style="width:34px;text-align:right">${c.n}×</span><b style="width:76px;text-align:right">${eur(c.sum)}</b></div>`).join('')}` : ''}
        </div>` : `<div class="small muted center" style="margin-top:4px">πάτα για λεπτομέρειες ▾</div>`}</div>`;
    };
    const noSrc = S.list.find((x) => x.src === O.NO_SRC);
    return `<div class="top">${back('#/office/stats')}<h1>Πηγές πελατών</h1></div>
    <div class="chips" style="margin-bottom:8px">${[['m', 'Αυτός ο μήνας'], ['m3', '3 μήνες'], ['m6', '6 μήνες'], ['y', 'Φέτος'], ['ly', 'Πέρσι'], ['all', 'Από την αρχή'], ['c', 'Διάστημα…']].map(([k, l]) => `<button class="chip ${SR.p === k ? 'on' : ''}" data-srp="${k}">${l}</button>`).join('')}</div>
    ${SR.p === 'c' ? `<div class="grid2" style="margin-bottom:8px"><label class="f" style="margin:0"><span>Από</span><input type="date" name="srf" value="${from}"></label><label class="f" style="margin:0"><span>Έως</span><input type="date" name="srt" value="${to}"></label></div>` : ''}
    <div class="card grid3 center" style="padding:10px 6px"><div><div class="small muted">Νέοι πελάτες</div><b>${S.n}</b></div><div><div class="small muted">Πλήρωσαν</div><b class="pos">${eur(S.sum)}</b></div><div><div class="small muted">Κόστος</div><b class="neg">${eur(S.cost)}</b></div></div>
    <div class="small muted" style="margin:0 4px 10px">Νέος πελάτης = η πρώτη του πληρωμή είναι μέσα στο διάστημα${SR.p === 'all' ? '' : ` (${dFull(from)} – ${dFull(to)})`}. «Πλήρωσαν» = όλα όσα έχουν πληρώσει από τότε μέχρι σήμερα. Κόστος = τα έξοδα με «Διαφήμιση για» αυτή την πηγή μέσα στο διάστημα, και για τους συνεργαζόμενους χώρους οι αμοιβές και οι εκπτώσεις.</div>
    ${S.list.filter((x) => x.src !== O.NO_SRC).map(card).join('') || '<div class="card muted">Κανένας νέος πελάτης σε αυτό το διάστημα</div>'}
    ${noSrc ? `${card(noSrc)}<div class="small muted" style="margin:-4px 4px 10px">Για να μετράνε κι αυτοί: πελάτης → «Στοιχεία» → «Από πού σε έμαθε».</div>` : ''}`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelectorAll('[data-srp]').forEach((b) => b.addEventListener('click', () => { SR.p = b.dataset.srp; ui.render(); }));
    root.querySelectorAll('[name=srf],[name=srt]').forEach((i) => i.addEventListener('change', () => { SR[i.name === 'srf' ? 'from' : 'to'] = i.value; ui.render(); }));
    root.querySelectorAll('[data-sopen]').forEach((c) => c.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) return; SR.open = SR.open === c.dataset.sopen ? '' : c.dataset.sopen; ui.render(); }));
  },
};

/** one partner: how many clients it brought (per year), what they paid, discounts, fees, its clients */
const partnerView = {
  html([id]) {
    const p = O.partner(id); if (!p) return `<div class="top">${back('#/office/partners')}<h1>Δεν βρέθηκε</h1></div>`;
    const c = O.partnerClients(p.id), s = O.partnerStatus(p.id);
    const years = [...new Set(c.list.map((x) => x.first.slice(0, 4)))].sort().reverse();
    return `<div class="top">${back('#/office/partners')}<h1>${esc(p.name)}</h1><button class="btn sm" data-edit>✎ Ρυθμίσεις</button></div>
    <div class="small muted" style="margin:-4px 4px 10px">${p.pct ? `Αμοιβή ${fmtPct(p.pct)}` : 'Χωρίς αμοιβή'} · ${p.disc ? `έκπτωση πελάτη ${String(Math.round(p.disc * 1000) / 10).replace('.', ',')}%` : 'χωρίς έκπτωση πελάτη'}${p.active === false ? ' · ανενεργός' : ''}</div>
    <div class="grid3"><div class="card kpi"><div class="label">Πελάτες</div><div class="mid">${c.n}</div><div class="small muted">${c.ny} φέτος</div></div>
      <div class="card kpi"><div class="label">Έφεραν</div><div class="mid pos">${eur(c.sum)}</div><div class="small muted">${c.n ? `${eur(c.sum / c.n)} / πελάτη` : '—'}</div></div>
      <div class="card kpi"><div class="label">Ξαναήρθαν</div><div class="mid">${c.back}/${c.n}</div><div class="small muted">${c.n ? Math.round((c.back / c.n) * 100) + '%' : '—'}</div></div></div>
    <div class="card small" style="line-height:1.8">
      <div class="row"><span class="grow">Πληρωμές μέσω ${esc(p.name)}</span><b>${c.pays} · ${eur(c.viaSum)}</b></div>
      <div class="row"><span class="grow">Εκπτώσεις που έκανες στους πελάτες του</span><b>${eur(c.disc)}</b></div>
      ${c.fees || s.paid ? `<div class="row"><span class="grow">Αμοιβές του · πληρώθηκαν</span><b>${eur(c.fees)} · ${eur(s.paid)}</b></div>` : ''}
      ${s.owed > 0.004 ? `<div class="row"><span class="grow">Του χρωστάς</span><b class="neg">${eur(s.owed)}</b></div><button class="btn sm" style="margin-top:6px" data-pay>Πλήρωσα ${esc(p.name)}</button>` : ''}</div>
    ${years.length > 1 ? `<h2>Νέοι πελάτες ανά χρονιά</h2><div class="card">${years.map((y) => { const k = c.list.filter((x) => x.first.startsWith(y)); return `<div class="row small" style="margin:4px 0"><span class="grow">${y}</span><span style="width:70px;text-align:right">${k.length} νέοι</span><b style="width:90px;text-align:right">${eur(k.reduce((a, x) => a + x.sum, 0))}</b></div>`; }).join('')}</div>` : ''}
    <h2>Πελάτες</h2><div class="list">${c.list.map((x) => `<div class="item" data-go="#/office/c/${encodeURIComponent(x.name)}"><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">από ${dFull(x.first)} · ${x.n} ${x.n === 1 ? 'πληρωμή' : 'πληρωμές'}</div></div><div class="amt">${eur(x.sum)}</div></div>`).join('') || '<div class="item muted">Κανένας ακόμα</div>'}</div>`;
  },
  mount(root, [id], ui) {
    bindCommon(root, ui);
    root.querySelector('[data-edit]')?.addEventListener('click', () => partnerSheet(ui, O.partner(id)));
    root.querySelector('[data-pay]')?.addEventListener('click', () => { const s = O.partnerStatus(id); ui.go(`#/office/ex/new?part=${id}&a=${String(Math.round(s.owed * 100) / 100).replace('.', ',')}`); });
  },
};

let statY = null;
const statsView = {
  html() {
    const t = today(); statY = statY || Number(t.slice(0, 4));
    const ms = O.months(statY); const rows = ms.map((m) => ({ m, ...O.monthTotals(m) }));
    const Y = O.totals(`${statY}-01-01`, `${statY}-12-31`);
    const n = Math.max(1, ms.length); const hasSal = Y.sal > 0.004;
    const sv = [...Y.bySvc.entries()].sort((a, b) => b[1] - a[1]); const ct = [...Y.byCat.entries()].sort((a, b) => b[1] - a[1]); const pm = [...Y.byPay.entries()].sort((a, b) => b[1] - a[1]);
    const top = O.clients().map((c) => ({ ...c, y: O.clientPays(c.name).filter((r) => r.d.startsWith(String(statY))).reduce((s, r) => s + (r.a || 0), 0) })).filter((c) => c.y > 0).sort((a, b) => b.y - a.y).slice(0, 10);
    const parts = O.partners().map((p) => ({ p, v: O.incomes().filter((r) => r.part === p.id && r.d.startsWith(String(statY))).reduce((s, r) => s + (r.fee || 0), 0) })).filter((x) => x.v > 0.004);
    const bar = (l, tot, fk) => l.map(([k, v]) => `<div style="margin:6px 0;cursor:pointer" data-go="${L(statY, `${fk}:${k}`)}"><div class="row"><span class="grow">${esc(k)}</span><b>${eur(v)}</b><span class="small muted" style="width:44px;text-align:right">${tot ? Math.round((v / tot) * 100) : 0}%</span></div><div class="bar" style="margin-top:3px"><i style="width:${tot ? Math.round((v / l[0][1]) * 100) : 0}%"></i></div></div>`).join('');
    return `<div class="top">${back('#/office')}<h1>Στατιστικά γραφείου</h1></div>
    <div class="row" style="margin-bottom:8px"><button class="btn sm ghost" data-y="-1">◀</button><div class="grow center mid">${statY}</div><button class="btn sm ghost" data-y="1" ${statY >= Number(t.slice(0, 4)) ? 'disabled' : ''}>▶</button></div>
    <div class="card" style="overflow-x:auto"><table class="t st"><tr><th>Μήνας</th><th class="r">Έσοδα</th><th class="r">🧾</th><th class="r">Καθαρά</th><th class="r">Έξοδα</th>${hasSal ? '<th class="r">Μισθός</th>' : ''}<th class="r">Μένουν</th></tr>
      ${rows.slice().reverse().map((r) => `<tr class="click"><td data-go="#/office/list/${r.m}">${MSHORT[Number(r.m.slice(5)) - 1]}</td><td class="r pos" data-go="${L(r.m, 'in')}">${k0(r.inc)}</td><td class="r muted" data-go="${L(r.m, 'rcpt')}">${k0(r.rcpt)}</td><td class="r" data-go="${L(r.m, 'in')}">${k0(r.net)}</td><td class="r" data-go="${L(r.m, 'ex')}">${k0(r.exp)}</td>${hasSal ? `<td class="r" data-go="${L(r.m, 'sal')}">${k0(r.sal)}</td>` : ''}<td class="r ${r.res < 0 ? 'neg' : 'pos'}" data-go="#/office/list/${r.m}">${k0(r.res)}</td></tr>`).join('')}
      <tr class="tot click"><td data-go="#/office/list/${statY}">Σύνολο</td><td class="r" data-go="${L(statY, 'in')}">${k0(Y.inc)}</td><td class="r" data-go="${L(statY, 'rcpt')}">${k0(Y.rcpt)}</td><td class="r">${k0(Y.net)}</td><td class="r" data-go="${L(statY, 'ex')}">${k0(Y.exp)}</td>${hasSal ? `<td class="r">${k0(Y.sal)}</td>` : ''}<td class="r">${k0(Y.res)}</td></tr>
      <tr><td>Μ.Ο.</td><td class="r">${k0(Y.inc / n)}</td><td class="r">${k0(Y.rcpt / n)}</td><td class="r">${k0(Y.net / n)}</td><td class="r">${k0(Y.exp / n)}</td>${hasSal ? `<td class="r">${k0(Y.sal / n)}</td>` : ''}<td class="r">${k0(Y.res / n)}</td></tr></table>
      <div class="small muted" style="margin-top:6px">🧾 = με απόδειξη · Μένουν = έσοδα − έξοδα − μισθός · Καθαρά = χωρίς τον ΦΠΑ των αποδείξεων (χωρίς απόδειξη = όλο) · ΦΠΑ χρονιάς ${eur(Y.vat)}${Y.disc ? ` · εκπτώσεις συνεργασιών ${eur(Y.disc)}` : ''} · πάτα όποιο νούμερο για τις κινήσεις του</div></div>
    ${Y.ninv || Y.vat ? (() => { const q = [1, 2, 3, 4].map((i) => { const ms3 = rows.filter((r) => Math.ceil(Number(r.m.slice(5)) / 3) === i); return { i, inv: ms3.reduce((s, r) => s + r.inv, 0), ivat: ms3.reduce((s, r) => s + r.ivat, 0), vat: ms3.reduce((s, r) => s + r.vat, 0), n: ms3.length }; }).filter((x) => x.n);
      return `<h2>ΦΠΑ: αποδείξεις & τιμολόγια</h2><div class="card" style="overflow-x:auto"><table class="t st"><tr><th></th><th class="r">ΦΠΑ εκρ.</th><th class="r">Τιμολ.</th><th class="r">ΦΠΑ εισρ.</th><th class="r">Διαφ.</th></tr>
      ${rows.slice().reverse().filter((r) => r.vat || r.ninv).map((r) => `<tr class="click" data-go="${L(r.m, 'inv')}"><td>${MSHORT[Number(r.m.slice(5)) - 1]}</td><td class="r">${k0(r.vat)}</td><td class="r">${k0(r.inv)}</td><td class="r">${k0(r.ivat)}</td><td class="r">${k0(r.vat - r.ivat)}</td></tr>`).join('')}
      ${q.map((x) => `<tr class="tot"><td>${x.i}ο τρίμ.</td><td class="r">${k0(x.vat)}</td><td class="r">${k0(x.inv)}</td><td class="r">${k0(x.ivat)}</td><td class="r">${k0(x.vat - x.ivat)}</td></tr>`).join('')}
      <tr class="tot click" data-go="${L(statY, 'inv')}"><td>${statY}</td><td class="r">${k0(Y.vat)}</td><td class="r">${k0(Y.inv)}</td><td class="r">${k0(Y.ivat)}</td><td class="r">${k0(Y.vat - Y.ivat)}</td></tr></table>
      <div class="small muted" style="margin-top:6px">ΦΠΑ εκρ. = ΦΠΑ των αποδείξεων, ό,τι χρέωσες στους πελάτες (εκροές). Τιμολ. = αγορές με τιμολόγιο. ΦΠΑ εισρ. = ο ΦΠΑ μέσα σε αυτά, ό,τι πλήρωσες σε αγορές με τιμολόγιο στο ΑΦΜ του γραφείου (εισροές), που συμψηφίζεται. Διαφορά ≈ ΦΠΑ προς απόδοση. Ενδεικτικά — τα τελικά τα βγάζει ο λογιστής.</div></div>`; })() : ''}
    ${(() => { const ys = [statY - 3, statY - 2, statY - 1, statY].filter((y) => O.incomes().some((r) => (r.md || r.d).startsWith(String(y))) || y === statY);
      const val = (x) => (cmpM === 'inc' ? x.inc : cmpM === 'exp' ? x.exp : x.inc - x.exp);
      const lastM = statY === Number(t.slice(0, 4)) ? t.slice(5, 7) : '12';
      const cell = (y, mm) => val(O.monthTotals(`${y}-${mm}`));
      const mms = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
      return `<h2>Σύγκριση με προηγούμενα χρόνια</h2><div class="chips" style="margin-bottom:6px">${[['inc', 'Έσοδα'], ['exp', 'Έξοδα'], ['res', 'Κέρδος']].map(([k, l]) => `<button class="chip ${cmpM === k ? 'on' : ''}" data-cmp="${k}">${l}</button>`).join('')}</div>
      <div class="card" style="overflow-x:auto"><table class="t st"><tr><th>Μήνας</th>${ys.map((y) => `<th class="r">${y}</th>`).join('')}</tr>
      ${mms.map((mm) => `<tr><td>${MSHORT[Number(mm) - 1]}</td>${ys.map((y) => `<td class="r ${y === statY ? '' : 'muted'}">${`${y}-${mm}` > t.slice(0, 7) ? '' : k0(cell(y, mm))}</td>`).join('')}</tr>`).join('')}
      <tr class="tot"><td>Ιαν–${MSHORT[Number(lastM) - 1]}</td>${ys.map((y) => `<td class="r">${k0(val(O.totals(`${y}-01-01`, `${y}-${lastM}-${statY === Number(t.slice(0, 4)) ? t.slice(8) : '31'}`)))}</td>`).join('')}</tr>
      <tr class="tot"><td>Όλη η χρονιά</td>${ys.map((y) => `<td class="r">${k0(val(O.totals(`${y}-01-01`, `${y}-12-31`)))}</td>`).join('')}</tr></table>
      <div class="small muted" style="margin-top:6px">«Ιαν–${MSHORT[Number(lastM) - 1]}» = το ίδιο διάστημα κάθε χρονιάς${statY === Number(t.slice(0, 4)) ? ' (ως σήμερα)' : ''}, για δίκαιη σύγκριση · Κέρδος = έσοδα − έξοδα (πριν τον μισθό)</div></div>`; })()}
    <h2>Ανά υπηρεσία</h2><div class="card">${bar(sv, Y.inc, 'svc') || '<span class="muted">—</span>'}</div>
    <h2>Έξοδα ανά κατηγορία</h2><div class="card">${bar(ct, Y.exp, 'cat') || '<span class="muted">—</span>'}</div>
    ${parts.length ? `<h2>Αμοιβές συνεργατών</h2><div class="card">${parts.map((x) => `<div class="row" style="margin:4px 0;cursor:pointer" data-go="${L(statY, 'part:' + x.p.id)}"><span class="grow">${esc(x.p.name)} <span class="small muted">${fmtPct(x.p.pct)}</span></span><b>${eur(x.v)}</b></div>`).join('')}</div>` : ''}
    <div class="row" style="margin:18px 2px 6px"><h2 class="grow" style="margin:0">Τρόπος πληρωμής</h2><button class="btn sm" data-pfee>💳 Προμήθειες ›</button></div><div class="card">${bar(pm, Y.inc, 'pay')}${Y.byCat.get(O.COMM_CAT) ? `<div class="small muted" style="margin-top:6px">Προμήθειες τραπεζών ${statY}: <b>${eur(Y.byCat.get(O.COMM_CAT))}</b> (${Object.entries(O.payFees()).map(([k, v]) => `${esc(k)} ${pctS(v.p) || 0}%${v.f ? ` + ${String(v.f).replace('.', ',')} €` : ''}`).join(' · ')})</div>` : ''}</div>
    ${(() => { const nw = O.clients().filter((c) => c.n && c.first && c.first.startsWith(String(statY))); const m = new Map(); let unk = 0;
      for (const c of nw) { const s = O.clientSource(c.name); if (!s) { unk++; continue; } const k = O.srcLabel(s); m.set(k, (m.get(k) || 0) + 1); }
      const l = [...m.entries()].sort((a, b) => b[1] - a[1]); if (!nw.length) return `<div class="row" style="margin:18px 2px 6px"><h2 class="grow" style="margin:0">Πηγές πελατών</h2><a class="btn sm" href="#/office/sources">📣 Αναλυτικά ›</a></div>`;
      return `<div class="row" style="margin:18px 2px 6px"><h2 class="grow" style="margin:0">Πώς σε βρήκαν οι νέοι πελάτες ${statY}</h2><a class="btn sm" href="#/office/sources">📣 Αναλυτικά ›</a></div><div class="card">${l.map(([k, v]) => `<div style="margin:6px 0"><div class="row"><span class="grow">${esc(k)}</span><b>${v}</b><span class="small muted" style="width:44px;text-align:right">${Math.round((v / nw.length) * 100)}%</span></div><div class="bar" style="margin-top:3px"><i style="width:${Math.round((v / l[0][1]) * 100)}%"></i></div></div>`).join('')}
        <div class="small muted" style="margin-top:6px">${nw.length} νέοι πελάτες${unk ? ` · ${unk} χωρίς «από πού σε έμαθε» (το βάζεις στα «Στοιχεία» του πελάτη)` : ''}</div></div>`; })()}
    <h2>Κορυφαίοι πελάτες ${statY}</h2><div class="list">${top.map((c) => `<div class="item" data-go="#/office/c/${encodeURIComponent(c.name)}"><div class="grow"><div class="t">${esc(c.name)}</div></div><div class="amt">${eur(c.y)}</div></div>`).join('')}</div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { statY += Number(b.dataset.y); ui.render(); }));
    root.querySelectorAll('[data-cmp]').forEach((b) => b.addEventListener('click', () => { cmpM = b.dataset.cmp; ui.render(); }));
  },
};

const fixedView = {
  html() {
    const fx = O.fixed(); const tot = fx.reduce((s, x) => s + (x.m || 0), 0); const t = today();
    let avg = 0; for (let i = 1; i <= 3; i++) { const m = addMonths(`${t.slice(0, 7)}-01`, -i).slice(0, 7); avg += O.monthTotals(m).inc; } avg /= 3;
    return `<div class="top">${back('#/office')}<h1>Πάγια γραφείου</h1><button class="btn sm primary" data-new>+ Πάγιο</button></div>
    <div class="grid2"><div class="card kpi"><div class="label">Χρειάζεσαι τον μήνα</div><div class="mid">${eur(tot)}</div><div class="small muted">${eur(tot * 12)} τον χρόνο</div></div>
      <div class="card kpi"><div class="label">Έσοδα (μ.ο. 3 μηνών)</div><div class="mid ${avg < tot ? 'neg' : 'pos'}">${eur(avg)}</div><div class="small muted">${avg >= tot ? `περισσεύουν ${eur(avg - tot)}` : `λείπουν ${eur(tot - avg)}`}</div></div></div>
    <div class="list">${fx.map((x) => `<div class="item" data-fx="${esc(x.id)}"><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.note || '')}</div></div><div class="right"><div class="amt">${eur(x.m || 0)}</div><div class="small muted">${eur((x.m || 0) * 12)}/έτος</div></div></div>`).join('') || '<div class="item muted">Κανένα</div>'}</div>
    <div class="note small" style="margin-top:12px">Ο προϋπολογισμός σου: τι πρέπει να βγάζει το γραφείο κάθε μήνα για να καλύπτει τα σταθερά του. Τα πραγματικά έξοδα τα γράφεις στο «− Έξοδο γραφείου» (ή ως επαναλαμβανόμενα).</div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    const ed = (x) => sheet(`<div class="mid">${x ? 'Πάγιο' : 'Νέο πάγιο'}</div>
      <label class="f" style="margin-top:10px"><span>Τι</span><input name="name" value="${esc(x?.name || '')}" placeholder="π.χ. Ενοίκιο"></label>
      <div class="grid2"><label class="f"><span>Ποσό τον μήνα (€)</span><input name="m" inputmode="decimal" value="${esc(x?.m != null ? String(Math.round(x.m * 100) / 100).replace('.', ',') : '')}" placeholder="π.χ. 500 ή 185,88/12"></label>
      <label class="f"><span>Σημείωση</span><input name="note" value="${esc(x?.note || '')}"></label></div>
      <button class="btn primary" data-ok>Αποθήκευση</button>${x ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.del(x._sp, x.id); close(); });
      el.querySelector('[data-ok]').onclick = async () => { const name = el.querySelector('[name=name]').value.trim(); if (!name) return; await store.put(x?._sp || O.OSP, x?.id || null, { type: 'ofix', name, m: parseAmount(el.querySelector('[name=m]').value) || 0, note: el.querySelector('[name=note]').value.trim() || null }); close(); };
    });
    root.querySelector('[data-new]').addEventListener('click', () => ed(null));
    root.querySelectorAll('[data-fx]').forEach((b) => b.addEventListener('click', () => ed(O.fixed().find((x) => x.id === b.dataset.fx))));
  },
};
const recView = {
  html() {
    const t = today();
    const defs = store.records('rec', [O.OSP]).filter((r) => r.biz || r.salary).sort((a, b) => (a.end && a.end < t ? 1 : 0) - (b.end && b.end < t ? 1 : 0) || (a.name || '').localeCompare(b.name || '', 'el'));
    return `<div class="top">${back('#/office')}<h1>Επαναλαμβανόμενα γραφείου</h1></div>
    <div class="list">${defs.map((r) => `<div class="item" data-go="#/rec/${esc(r._sp)}/${esc(r.id)}" style="${r.end && r.end < t ? 'opacity:.55' : ''}"><div class="dot">${r.salary ? '👩‍⚕️' : '↻'}</div>
      <div class="grow"><div class="t">${esc(r.name)}</div><div class="s">${esc(r.cat || '')} · από ${dFull(r.start)}${r.end ? ' έως ' + dFull(r.end) : ''}</div></div><div class="amt">${eur(r.a)}</div></div>`).join('') || '<div class="item muted">Κανένα — φτιάχνονται από «− Έξοδο γραφείου» με ↻ Επαναλαμβάνεται</div>'}</div>`;
  },
  mount(root, p, ui) { bindCommon(root, ui); },
};

const cashView = {
  html() {
    const bal = O.balance(); const pr = O.pref(); const sal = O.salaryDef(); const t = today();
    const odebts = O.officeDebts().filter((x) => x.owed > 0.004);
    const owed = O.partners().map((p) => ({ p, ...O.partnerStatus(p.id) })).filter((x) => Math.abs(x.owed) > 0.004);
    return `<div class="top">${back('#/office')}<h1>Ταμείο & μισθός</h1></div>
    <div class="card" data-goal style="cursor:pointer"><div class="row"><b class="grow">🏦 Ταμείο γραφείου</b><b class="${bal < 0 ? 'neg' : 'pos'}" style="font-size:20px">${eur(bal)}</b></div>
      <div class="small muted" style="margin-top:4px">Πόσα χρήματα έχει η επιχείρηση${pr.asOf ? ` σήμερα: όσα είχε ο λογαριασμός στις ${dFull(pr.asOf)} + έσοδα − έξοδα − μισθοί από τότε` : ': όλα τα έσοδα − όλα τα έξοδα − οι μισθοί σου από την αρχή'}. Τα έξοδα που πλήρωσε άλλος για το γραφείο αφαιρούνται όταν του τα επιστρέψεις.</div>
      ${pr.asOf ? '' : '<div class="small neg" style="margin-top:4px">⚠ Πάτα εδώ και γράψε πόσα έχει πραγματικά ο λογαριασμός του γραφείου σήμερα, για να είναι σωστό.</div>'}
      ${pr.goal ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.max(0, Math.min(100, Math.round((bal / pr.goal) * 100)))}%"></i></div><div class="small muted" style="margin-top:4px">Μαξιλάρι γραφείου: στόχος ${eur(pr.goal)} · ${bal >= pr.goal ? '✓ πέτυχε' : `λείπουν ${eur(pr.goal - bal)}`}</div>` : '<div class="small muted" style="margin-top:4px">Πάτα για στόχο «μαξιλάρι γραφείου»</div>'}</div>
    ${odebts.length || owed.length ? `<div class="card"><b>Τι χρωστάει το γραφείο</b>
      ${odebts.map((x) => `<div class="row small" style="margin-top:6px"><a class="grow" href="#/odebt/${encodeURIComponent(x.who)}" style="color:inherit">${x.who === 'Άλκης' ? 'Στον Άλκη' : 'Σε ' + esc(x.who)} <b class="neg">${eur(x.owed)}</b> (πλήρωσε έξοδα για το γραφείο) ›</a><button class="btn sm" data-orep="${esc(x.who)}">Τον πλήρωσα</button></div>`).join('')}
      ${owed.map((x) => `<div class="small" style="margin-top:6px"><a href="#/office/partners">Σε ${esc(x.p.name)} <b class="neg">${eur(x.owed)}</b> (αμοιβές συνεργασίας) ›</a></div>`).join('')}</div>` : ''}
    <div class="card" data-sal style="cursor:pointer"><div class="row"><span class="dot">👩‍⚕️</span><div class="grow"><div class="small muted">Μισθός σου (έξοδο του γραφείου → έσοδο στα προσωπικά σου)</div>
      <div class="mid">${sal ? `${eur(sal.a)} τον μήνα · από ${dFull(sal.start)}` : 'Όρισε μισθό'}</div></div><span class="muted">›</span></div></div>`;
  },
  mount(root, p, ui) {
    bindCommon(root, ui);
    root.querySelector('[data-sal]').addEventListener('click', () => salarySheet(ui));
    root.querySelector('[data-goal]').addEventListener('click', () => goalSheet(ui));
    root.querySelectorAll('[data-orep]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); repaySheet(b.dataset.orep); }));
  },
};
const PAGES = { p: partnerView, sources: sourcesView, cash: cashView, list, clients: clientsView, c: clientView, partners: partnersView, stats: statsView, fixed: fixedView, rec: recView, in: entryView('in'), ex: entryView('ex') };
const denied = { html: () => '<div class="card">Το γραφείο φαίνεται μόνο στη Χαρά.</div>' };
const pick = (p) => (!O.hasOffice() ? denied : p[0] === 'tasks' ? officeTasks : PAGES[p[0]] || home);
export default {
  get live() { return !/^#\/office\/(in|ex)\//.test(location.hash); },     // do not redraw a half-filled form
  html(p, ui) { return pick(p).html(p.slice(1), ui); },
  mount(root, p, ui) { pick(p).mount?.(root, p.slice(1), ui); },
};
