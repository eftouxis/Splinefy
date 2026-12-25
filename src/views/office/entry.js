// #/office/in/<id|new> and #/office/ex/<id|new> — client payment / office expense
import { PB } from '../../who.js';
import { esc, eur, today, parseAmount, norm } from '../../util.js';
import * as store from '../../store.js';
import * as O from '../../office.js';
import { calcHtml, bindCalc } from '../calc.js';
import * as FQ from '../freq.js';

const st = { in: null, ex: null };
const chips = (name, list, val) => `<div class="chips" data-ch="${name}">${list.map(([v, l]) => `<button type="button" class="chip ${String(v) === String(val ?? '') ? 'on' : ''}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
const cm = (x) => (x == null || x === '' ? '' : String(x).replace('.', ','));
/** new payment from a client's page: service, price, partner and payment method as the last time (a first visit or a settlement is not repeated) */
function fromLast(cl) {
  const f = { cl, svc: '', a: '', pay: 'Μετρητά', part: '' }; const l = cl && O.clientPays(cl)[0]; const src = cl ? O.clientSource(cl) : null;
  const act = (id) => (id && O.partner(id) && O.partner(id).active !== false ? id : '');
  f.part = act(l?.part) || act(src?.part); if (!l) return f;
  if (O.PAYS.includes(l.pay)) f.pay = l.pay;
  if (!l.svc || /^(Πρώτη συνεδρία|Πακέτο \(προκαταβολή)/.test(O.svcGroup(l.svc))) return f;
  f.svc = l.svc; const p = O.priceFor(cl, l.svc)?.price ?? (l.list || l.a); if (p) { f.a = cm(p); f.aAuto = 1; }
  return f;
}
function blank(k) {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (k === 'in') return { id: null, d: today(), ...fromLast(q.get('cl') || ''), rcpt: false, note: '' };
  return { id: null, d: today(), desc: '', cat: q.get('part') ? 'Αμοιβή συνεργασίας' : '', a: q.get('a') || '', pay: '', part: q.get('part') || '', note: '', rep: false, repf: 'm1' };
}
/** the options of «Από πού σε έμαθε» (the partner choice also covers any business that recommended her) */
export const srcOptions = (cur) => O.SRCS.map((x) => `<option value="${esc(x)}" ${cur === x ? 'selected' : ''}>${esc(x === 'Συνεργαζόμενος χώρος' ? 'Συνεργαζόμενος χώρος / επιχείρηση' : x)}</option>`).join('');
/** the partner list with «＋ Νέος χώρος…» and the box to add one by name */
export function partPickHtml(nm, cur) {
  const ps = O.partners().filter((p) => p.active !== false || p.id === cur);
  return `<select name="${nm}"><option value=""></option>${ps.map((p) => `<option value="${esc(p.id)}" ${cur === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="__new">＋ Νέος χώρος / επιχείρηση…</option></select>
    <div data-newpart="${nm}" class="row" style="display:none;gap:6px;margin-top:6px"><input name="${nm}N" placeholder="Όνομα" style="flex:1;min-width:0"><button type="button" class="btn sm" data-addpart="${nm}" style="width:auto;flex:none">Προσθήκη</button></div>
    <div class="small muted" data-newparth="${nm}" style="display:none;margin-top:4px">Μπαίνει στους Συνεργάτες χωρίς αμοιβή και με έκπτωση πελάτη ${Math.round(O.NEW_PART_DISC * 100)}% (αλλάζει από εκεί).</div>`;
}
/** «＋ Νέος…» chosen but «Προσθήκη» not pressed: create it on save from the typed name */
export async function resolvePart(val, name) {
  if (val !== '__new') return val || null; name = (name || '').trim(); if (!name) return null;
  const ex = O.partners().find((p) => norm(p.name).trim() === norm(name).trim());
  return ex ? ex.id : store.put(O.OSP, null, { type: 'opart', name, pct: 0, disc: O.NEW_PART_DISC, active: true });
}
/** wire the partner list: «＋ Νέος…» shows the name box; «Προσθήκη» creates the partner and selects it */
export function bindPartPick(el, nm, onPick) {
  const sel = el.querySelector(`[name=${nm}]`); if (!sel) return;
  const box = el.querySelector(`[data-newpart="${nm}"]`), hint = el.querySelector(`[data-newparth="${nm}"]`);
  sel.addEventListener('change', () => { const on = sel.value === '__new'; box.style.display = on ? '' : 'none'; hint.style.display = on ? '' : 'none'; if (on) box.querySelector('input').focus(); else onPick?.(sel.value); });
  el.querySelector(`[data-addpart="${nm}"]`).addEventListener('click', async () => {
    const name = el.querySelector(`[name=${nm}N]`).value.trim(); if (!name) return;
    const ex = O.partners().find((p) => norm(p.name).trim() === norm(name).trim());
    const id = ex ? ex.id : await store.put(O.OSP, null, { type: 'opart', name, pct: 0, disc: O.NEW_PART_DISC, active: true });
    const pid = typeof id === 'string' ? id : O.partners().find((p) => p.name === name)?.id;
    if (!sel.querySelector(`option[value="${pid}"]`)) sel.insertAdjacentHTML('afterbegin', `<option value="${esc(pid)}">${esc(name)}</option>`);
    sel.value = pid; box.style.display = 'none'; hint.style.display = 'none'; onPick?.(pid);
  });
}
/** «ποιος / ποιο;» under «Από πού σε έμαθε» (free text with suggestions; hidden for no source and for partners, which have their own list) */
const whoLabel = (s) => { const t = O.SRC_WHO[s] || 'ποιος / ποιο'; return `${t[0].toUpperCase()}${t.slice(1)};`; };
export function srcWhoHtml(src, who, nm = 'srcWho') {
  const on = src && src !== 'Συνεργαζόμενος χώρος';
  return `<label class="f" data-srcwho style="${on ? '' : 'display:none'}"><span data-srcwhol>${esc(whoLabel(src))}</span><input name="${nm}" list="dl-${nm}" value="${esc(who || '')}" autocomplete="off"><datalist id="dl-${nm}">${(on ? O.srcWhos(src) : []).slice(0, 40).map((v) => `<option value="${esc(v)}">`).join('')}</datalist></label>`;
}
export function bindSrcWho(el, selName, nm = 'srcWho', extra) {
  const sel = el.querySelector(`[name=${selName}]`); if (!sel) return;
  sel.addEventListener('change', () => {
    const s = sel.value, on = s && s !== 'Συνεργαζόμενος χώρος'; const box = el.querySelector('[data-srcwho]'); if (!box) return;
    box.style.display = on ? '' : 'none'; box.querySelector('[data-srcwhol]').textContent = whoLabel(s);
    box.querySelector('datalist').innerHTML = (on ? O.srcWhos(s) : []).slice(0, 40).map((v) => `<option value="${esc(v)}">`).join('');
    box.querySelector('input').value = ''; extra?.(s);
  });
}
/** suggestions under a text field (most used first) */
function ac(root, input, listFn, onPick) {
  const box = input.parentElement.querySelector('[data-ac]'); if (!box) return;
  let cache = null;
  const show = () => {
    const q = norm(input.value).trim(); if (!q) { box.hidden = true; return; }
    if (!cache) cache = listFn().map((x) => ({ ...x, k: norm(x.v).trim() }));      // once per form, not on every key
    const st1 = [], inc = []; for (const x of cache) { if (x.k === q) continue; if (x.k.startsWith(q)) { st1.push(x); if (st1.length >= 7) break; } else if (inc.length < 7 && x.k.includes(q)) inc.push(x); }
    const hits = [...st1, ...inc].slice(0, 7); if (!hits.length) { box.hidden = true; return; }
    box.innerHTML = hits.map((x) => `<button type="button" data-acv="${esc(x.v)}"><b>${esc(x.v)}</b><span class="small muted">${esc(x.s || '')}</span></button>`).join(''); box.hidden = false;
  };
  let tm = 0; input.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(show, 150); }); input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
  box.addEventListener('pointerdown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-acv]'); if (!b) return; input.value = b.dataset.acv; box.hidden = true; onPick(b.dataset.acv); });
}
export function entryView(k) {
  const TYPE = k === 'in' ? 'oin' : 'oex';
  return {
    html([id0]) {
      const id = (id0 || 'new').split('?')[0];
      let f = st[k];
      if (!f || (id === 'new' ? f.id : f.id !== id) || location.hash.includes('?')) {
        if (id === 'new') f = blank(k);
        else { const r = store.state.data[O.OSP]?.recs.get(id); if (!r) return '<div class="top"><h1>Δεν βρέθηκε</h1></div>'; f = { ...blank(k), ...r, was: { a: r.a, list: r.list, disc: r.disc, fee: r.fee, part: r.part, rcpt: r.rcpt, vr: r.vr }, _r0: !!r.rcpt, a: cm(r.list && r.disc ? r.list : r.a), dsc: !!(r.list && r.disc), id, dueK: r.due > 0 ? 'owes' : r.due < 0 ? 'iowe' : '', dueA: r.due ? cm(Math.abs(r.due)) : '' }; }
        st[k] = f; if (location.hash.includes('?')) history.replaceState(null, '', `#/office/${k}/${id}`);
      }
      const parts = O.partners().filter((p) => p.active !== false || p.id === f.part);
      const top = `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>${f.id ? 'Επεξεργασία' : k === 'in' ? 'Έσοδο γραφείου' : 'Έξοδο γραφείου'}</h1></div>`;
      const amount = `<input class="amount" name="a" inputmode="decimal" placeholder="€" value="${esc(f.a)}" autocomplete="off">${calcHtml()}`;
      if (k === 'in') {
        const svcs = [...new Map([...O.priceList().map((x) => [O.svcGroup(x.name), { name: x.name }]), ...O.services().map((x) => [x.name, x])]).values()].slice(0, 9);
        const pf = O.priceFor(f.cl, f.svc), amt0 = parseAmount(f.a);
        const prevDue = f.cl ? (O.clientPays(f.cl).find((r) => r.id !== f.id && (!f.id || r.d <= f.d))?.due || 0) : 0;
        return `${top}<div class="card">
          <label class="f"><span>Πελάτης</span><span class="ac"><input name="cl" value="${esc(f.cl)}" autocomplete="off"><span class="ac-list" data-ac hidden></span></span></label>
          ${f.id ? '' : `<div class="note" data-newcl style="margin:-4px 0 12px;${!f.cl || O.clientCard(f.cl) || O.clientPays(f.cl).length ? 'display:none' : ''}"><div class="small" style="font-weight:700;margin-bottom:6px">🆕 Νέος πελάτης — στοιχεία (προαιρετικά)</div>
            <label class="f" style="margin:0 0 8px"><span>Από πού σε έμαθε</span><select name="clSrc"><option value=""></option>${srcOptions(f.clSrc)}</select></label>
            <label class="f" data-clpart style="margin:0 0 8px;${f.clSrc === 'Συνεργαζόμενος χώρος' ? '' : 'display:none'}"><span>Ποιος χώρος / επιχείρηση σε σύστησε</span>${partPickHtml('clSrcPart', f.clSrcPart || f.part)}</label>
            ${srcWhoHtml(f.clSrc, f.clSrcWho, 'clSrcWho')}
            <div class="grid2"><label class="f" style="margin:0"><span>Κινητό</span><input name="clPhone" inputmode="tel" value="${esc(f.clPhone || '')}"></label><label class="f" style="margin:0"><span>E-mail</span><input name="clEmail" inputmode="email" value="${esc(f.clEmail || '')}"></label></div></div>`}
          <label class="f"><span class="row"><span class="grow">Υπηρεσία</span><button type="button" class="btn sm ghost" data-prices style="padding:2px 8px;width:auto">💶 Τιμές</button></span>${chips('svc', svcs.map((s) => [s.name, s.name]), svcs.some((x) => x.name === f.svc) ? f.svc : '')}
            <input name="svc" value="${esc(f.svc)}" style="margin-top:6px"></label>
          ${amount}
          ${f.svc && pf ? `<div class="small muted" style="margin:4px 2px 0">${pf.src === 'client' ? `📌 Ειδική τιμή για ${esc(f.cl.trim())}: ${eur(pf.price)}${pf.list != null ? ` · τιμοκατάλογος ${eur(pf.list)}` : ''}` : pf.src === 'list' ? `Τιμή από τον τιμοκατάλογο: ${eur(pf.price)}` : `Συνηθισμένη τιμή: ${eur(pf.price)}`}</div>` : ''}
          ${f.svc && f.cl.trim() && amt0 && (pf?.src === 'client' || (pf && Math.abs(amt0 - pf.price) > 0.004)) ? `<label class="row small" style="margin:6px 2px 0;gap:8px"><input type="checkbox" data-cpk style="width:auto" ${(f.cpk ?? pf?.src === 'client') ? 'checked' : ''}> 📌 Ειδική τιμή ${eur(amt0)} για ${esc(f.cl.trim())} σε «${esc(O.svcGroup(f.svc))}» (να προτείνεται κάθε φορά)</label>` : ''}
          <label class="f" style="margin-top:10px"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(f.d)}"></label>
          <label class="f"><span>Τρόπος πληρωμής</span>${chips('pay', O.PAYS.map((p) => [p, p]), f.pay)}</label>
          <label class="row" style="margin:0 2px 6px"><input type="checkbox" name="rcpt" style="width:auto" ${f.rcpt ? 'checked' : ''}> 🧾 Με απόδειξη</label>
          <div class="small muted" style="margin:-2px 2px 6px">${f.id && f._r0 && !f.rpend ? '✓ Η απόδειξη έχει κοπεί' : 'Μένει στην αρχική στις «Αποδείξεις για έκδοση» μέχρι να πατήσεις OK'}</div>
          <div class="note small" data-vat style="margin-bottom:12px"></div>
          ${parts.length ? `<label class="f"><span>Ήρθε μέσω συνεργάτη</span>${chips('part', [['', 'Κανένας'], ...parts.map((p) => [p.id, p.name])], f.part)}</label>
            ${f.part ? `<div class="small muted" data-fee style="margin:-4px 2px 10px"></div>` : ''}
            ${f.part && O.partner(f.part)?.disc ? `<div class="note small" style="margin:-4px 0 12px"><label class="row" style="margin:0;gap:8px"><input type="checkbox" name="dsc" style="width:auto" ${f.dsc !== false ? 'checked' : ''}> <b>🏷 Έκπτωση −${String(Math.round(O.partner(f.part).disc * 1000) / 10).replace('.', ',')}%</b> <span class="muted">(πελάτης από ${esc(O.partner(f.part).name)})</span></label>
              <div data-discv style="margin-top:4px"></div></div>` : ''}` : ''}
          <label class="f"><span>Μετά από αυτή την πληρωμή</span>${chips('dueK', [['', 'Εντάξει'], ['owes', 'Μου χρωστάει'], ['iowe', 'Του/της χρωστάω']], f.dueK)}
            ${f.dueK ? `<input name="dueA" inputmode="decimal" value="${esc(f.dueA || '')}" placeholder="€" style="margin-top:6px">` : ''}
            ${prevDue ? `<div class="small ${prevDue > 0 ? 'pos' : 'neg'}" style="margin-top:4px">Από την προηγούμενη φορά: ${prevDue > 0 ? 'σου χρωστούσε' : 'του/της χρωστούσες'} ${eur(Math.abs(prevDue))}</div>` : ''}</label>
          <label class="f"><span>Σημείωση</span><input name="note" value="${esc(f.note || '')}"></label>
        </div>
        <button class="btn primary" style="width:100%" data-save>${f.id ? 'Αποθήκευση' : 'Καταχώριση'}</button>
        ${f.id ? '<button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-del>Διαγραφή</button>' : '<button class="btn" style="width:100%;margin-top:8px" data-saveadd>Καταχώριση και νέα</button>'}
        ${f.id ? '' : '<div class="center small" style="margin-top:12px"><a href="#/add/inc?personal=1">Προσωπικό έσοδο (όχι από πελάτη) ›</a></div>'}`;
      }
      return `${top}<div class="card">
        ${amount}
        <div class="grid2" style="margin-top:10px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(f.d)}"></label>
          <label class="f"><span>Τρόπος πληρωμής</span><input name="pay" value="${esc(f.pay || '')}"></label></div>
        <label class="f"><span>Περιγραφή</span><span class="ac"><input name="desc" value="${esc(f.desc)}" autocomplete="off"><span class="ac-list" data-ac hidden></span></span></label>
        <label class="f"><span class="row"><span class="grow">Κατηγορία</span><button type="button" class="btn sm ghost" data-ecats style="padding:2px 8px">✎ Κατηγορίες</button></span>${chips('cat', [...new Set([...O.ecats(), ...(f.cat ? [f.cat] : [])])].map((c) => [c, c]), f.cat)}</label>
        ${/marketing|διαφήμ|προώθ/i.test(f.cat || '') || f.asrc ? `<label class="f"><span>Διαφήμιση για <span class="small muted">(για να βγαίνει πόσο κόστισε κάθε νέος πελάτης)</span></span>${chips('asrc', [['', 'Γενικά'], ...O.SRCS.filter((x) => x !== 'Συνεργαζόμενος χώρος' && x !== 'Σύσταση από πελάτη' && x !== 'Φίλοι / γνωστοί').map((x) => [x, x])], f.asrc || '')}</label>` : ''}
        ${O.isPartCat(f.cat) && parts.length ? `<label class="f"><span>Σε ποιον συνεργάτη</span>${chips('part', parts.map((p) => [p.id, p.name]), f.part)}</label>` : ''}
        <label class="row small" style="margin:0 2px 10px"><input type="checkbox" name="inv" style="width:auto" ${f.inv ? 'checked' : ''}> 📑 Με τιμολόγιο (στο ΑΦΜ του γραφείου)</label>
        ${f.inv ? `<label class="f" style="margin-top:-4px"><span>Ο ΦΠΑ που γράφει το τιμολόγιο, σε €</span><input name="ivat" inputmode="decimal" value="${esc(f.ivat ?? '')}"></label>
          <div class="small muted" style="margin:-6px 2px 10px">Αν το αφήσεις κενό, μετράει ΦΠΑ ${Math.round(O.vatRate() * 100)}% μέσα στο ποσό${parseAmount(f.a) ? ` (= ${cm(Math.round(((parseAmount(f.a) || 0) - (parseAmount(f.a) || 0) / (1 + O.vatRate())) * 100) / 100)} € για ${cm(parseAmount(f.a))} €)` : ''}. Γράψε ποσό μόνο αν το τιμολόγιο έχει άλλο ΦΠΑ (π.χ. 6% ή 13%).</div>` : ''}
        <label class="f"><span>Σημείωση</span><input name="note" value="${esc(f.note || '')}"></label>
        ${f.id ? '' : `<label class="row small" style="margin:0 2px 4px;flex-wrap:wrap"><input type="checkbox" name="rep" style="width:auto" ${f.rep ? 'checked' : ''}> ↻ Επαναλαμβάνεται ${FQ.freqHtml('repf', { fq: f.repf || 'm1', cn: f.repfn, cu: f.repfu }, 'width:auto;padding:6px 8px;font-size:14px;margin-left:6px')}</label>
          ${f.rep ? `<label class="row small" style="margin:0 2px 8px 26px"><select name="rpay" style="width:auto;padding:6px 8px;font-size:14px"><option value="manual" ${f.rpay !== 'auto' ? 'selected' : ''}>🧾 Πληρώνω εγώ (περιμένει ✓)</option><option value="auto" ${f.rpay === 'auto' ? 'selected' : ''}>🔁 Χρεώνεται αυτόματα</option></select></label>` : ''}`}
      </div>
      <button class="btn primary" style="width:100%" data-save>${f.id ? 'Αποθήκευση' : 'Καταχώριση'}</button>
      ${f.id ? '<button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-del>Διαγραφή</button>' : '<button class="btn" style="width:100%;margin-top:8px" data-saveadd>Καταχώριση και νέα</button>'}`;
    },
    mount(root, p, ui) {
      const f = st[k]; if (!f) return;
      const read = () => root.querySelectorAll('input[name],select[name]').forEach((el) => { f[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      // η τιμή μπαίνει μόνη της από την υπηρεσία (ή την ειδική του πελάτη) — αν δεν έχεις γράψει εσύ άλλο ποσό
      const autoPrice = () => { const p = O.priceFor(f.cl, f.svc); if (p && (!parseAmount(f.a) || f.aAuto)) { f.a = cm(p.price); f.aAuto = 1; } f.cpk = undefined; };
      root.querySelector('[data-back]').addEventListener('click', () => { st[k] = null; ui.back(); });
      root.querySelectorAll('[data-ch]').forEach((c) => c.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]'); if (!b) return; read(); const n = c.dataset.ch;
        f[n] = f[n] === b.dataset.v && n !== 'cat' && n !== 'pay' && n !== 'dueK' ? '' : b.dataset.v;
        if (n === 'svc') autoPrice();
        ui.render();
      }));
      const aI = root.querySelector('[name=a]'); bindCalc(root, aI, () => {});
      aI.addEventListener('input', () => { f.aAuto = 0; });
      root.querySelector('[name=svc]')?.addEventListener('change', () => { read(); autoPrice(); ui.render(); });
      root.querySelector('[data-prices]')?.addEventListener('click', () => { read(); pricesSheet(ui); });
      root.querySelector('[data-cpk]')?.addEventListener('change', (e) => { f.cpk = e.target.checked; });
      const fee = root.querySelector('[data-fee]');
      // the amount typed is the normal price; with the partner discount ticked the client pays less (that is what is saved)
      const pD = O.partner(f.part)?.disc || 0, dC = root.querySelector('[name=dsc]');
      const calc = () => O.payCalc({ typed: parseAmount(aI.value) || 0, part: f.part, dsc: dC ? dC.checked : undefined, svc: root.querySelector('[name=svc]')?.value || f.svc, rcpt: !!root.querySelector('[name=rcpt]')?.checked, was: f.was });
      const fin = () => calc().a;
      const upFee = () => { if (!fee) return; const pp = O.partner(f.part); const c = calc(), v = c.fee ?? c.a * (pp?.pct || 0); fee.textContent = pp && v ? `Αμοιβή ${pp.name}: ${eur(v)} (θα τη χρωστάς)` : ''; };
      upFee(); aI.addEventListener('input', upFee);
      // VAT breakdown for the receipt
      const vatBox = root.querySelector('[data-vat]'), rc = root.querySelector('[name=rcpt]');
      const upVat = () => { if (!vatBox) return; const a = fin(); const r = calc().vr ?? O.vatRate(); const pc = Math.round(r * 1000) / 10;
        if (!a) { vatBox.innerHTML = rc.checked ? `Με απόδειξη: το ποσό περιλαμβάνει ΦΠΑ ${String(pc).replace('.', ',')}%` : 'Χωρίς απόδειξη: όλο το ποσό είναι καθαρό'; return; }
        const sp = O.split(a, rc.checked, r);
        vatBox.innerHTML = rc.checked ? `🧾 Χωρίς ΦΠΑ <b>${eur(sp.net)}</b> · ΦΠΑ ${String(pc).replace('.', ',')}% <b>${eur(sp.vat)}</b> · Σύνολο <b>${eur(a)}</b>` : `Χωρίς απόδειξη: καθαρό <b>${eur(a)}</b>`; };
      if (vatBox) { upVat(); aI.addEventListener('input', upVat); rc.addEventListener('change', () => { f.rcpt = rc.checked; upVat(); }); }
      // partner discount
      const dv = root.querySelector('[data-discv]');
      const upD = () => { if (!dv) return; const a = parseAmount(aI.value) || 0; dv.innerHTML = !a ? '<span class="muted">Γράψε πάνω την κανονική τιμή</span>' : dC.checked ? `Κανονική τιμή ${eur(a)} → πληρώνει <b>${eur(fin())}</b> (έκπτωση ${eur(a - fin())})` : `Χωρίς έκπτωση: πληρώνει <b>${eur(a)}</b>`; };
      if (dC) { upD(); aI.addEventListener('input', upD); dC.addEventListener('change', () => { f.dsc = dC.checked; upD(); upFee(); upVat(); }); }
      if (k === 'in') {
        const clI = root.querySelector('[name=cl]');
        ac(root, clI, () => O.clients().sort((a, b) => (a.last < b.last ? 1 : -1)).map((c) => ({ v: c.name, s: `${c.n}× · ${c.lastSvc || ''}` })), (v) => {
          read(); const c = O.clients().find((x) => x.name === v);
          if (c && !f.svc) f.svc = c.lastSvc; if (f.svc) autoPrice(); if (c && !parseAmount(f.a)) f.a = cm(O.clientPays(v)[0]?.list || c.lastA);
          const lastP = O.clientPays(v)[0], src = O.clientSource(v); if (!f.part) f.part = lastP?.part || (src?.src === 'Συνεργαζόμενος χώρος' ? src.part : '') || '';
          ui.render();
        });
        if (!f.id && !f.cl) setTimeout(() => clI.focus(), 50);
        const nb = root.querySelector('[data-newcl]');
        bindSrcWho(root, 'clSrc', 'clSrcWho', (s) => { const b = root.querySelector('[data-clpart]'); if (b) b.style.display = s === 'Συνεργαζόμενος χώρος' ? '' : 'none'; });
        // the partner the client came from is also the payment's partner (discount, fee) unless another one is already chosen
        bindPartPick(root, 'clSrcPart', (id) => { read(); f.clSrcPart = id; if (id && (!f.part || f.part === f._autoPart)) { f.part = id; f._autoPart = id; } ui.render(); });
        if (nb) clI.addEventListener('input', () => { const v = clI.value.trim(); nb.style.display = v.length > 2 && !O.clientCard(v) && !O.clientPays(v).length ? '' : 'none'; });
      } else {
        const dI = root.querySelector('[name=desc]');
        ac(root, dI, () => { const m = new Map(); for (const r of O.expenses(true)) { if (!r.desc || r.sal) continue; const x = m.get(norm(r.desc)) || { v: r.desc, s: r.cat, n: 0, a: r.a, cat: r.cat, pay: r.pay }; x.n++; m.set(norm(r.desc), x); } return [...m.values()].sort((a, b) => b.n - a.n); }, (v) => {
          read(); const last = O.expenses(true).find((r) => norm(r.desc || '') === norm(v)); if (last) { if (!f.cat) f.cat = last.cat; if (!f.pay && last.pay) f.pay = last.pay; if (!parseAmount(f.a)) f.a = cm(last.a); }
          ui.render();
        });
        root.querySelector('[data-freq]')?.addEventListener('change', () => { read(); f.rep = true; ui.render(); });
        root.querySelector('[name=rep]')?.addEventListener('change', () => { read(); ui.render(); });
        root.querySelector('[name=inv]')?.addEventListener('change', () => { read(); ui.render(); });
        root.querySelector('[data-ecats]')?.addEventListener('click', () => { read(); ecatsSheet(ui); });
        if (!f.id && !f.a) setTimeout(() => aI.focus(), 50);
      }
      const save = async (again) => {
        read(); let a = parseAmount(f.a); if (!a) { ui.toast('Γράψε ποσό'); return; }
        let rec;
        if (k === 'in') {
          if (!f.cl.trim()) { ui.toast('Γράψε πελάτη'); return; }
          const pp = O.partner(f.part); const m = O.payCalc({ typed: a, part: f.part, dsc: pp?.disc ? f.dsc !== false : undefined, svc: f.svc, rcpt: !!f.rcpt, was: f.was }); a = m.a;
          const dv = parseAmount(f.dueA) || 0; const due = f.dueK === 'owes' ? dv : f.dueK === 'iowe' ? -dv : 0;
          if (f.dueK && !dv) { ui.toast('Γράψε πόσα χρωστάει / χρωστάς'); return; }
          rec = { type: TYPE, d: f.d || today(), cl: f.cl.trim(), svc: f.svc.trim() || null, a, pay: f.pay || null, rcpt: !!f.rcpt, part: f.part || null, fee: m.fee, due: due || null,
            list: m.list, disc: m.disc, rpend: f.rcpt ? (f.id && f._r0 ? f.rpend || null : 1) : null, vr: m.vr, note: f.note?.trim() || null };
        } else {
          if (!f.cat) { ui.toast('Διάλεξε κατηγορία'); return; }
          if (O.isPartCat(f.cat) && !f.part && !f.id && O.partners().some((p) => p.active !== false)) { ui.toast('Διάλεξε συνεργάτη'); return; }
          rec = { type: TYPE, d: f.d || today(), desc: f.desc.trim() || f.cat, cat: f.cat, a, pay: f.pay?.trim() || null, part: O.isPartCat(f.cat) ? f.part || null : null, note: f.note?.trim() || null, asrc: f.asrc || null, inv: f.inv ? 1 : null, ivat: f.inv ? parseAmount(String(f.ivat ?? '')) : null };
          if (!f.id && f.rep) {
            const fr = FQ.toRec({ fq: f.repf || 'm1', cn: f.repfn, cu: f.repfu }) || { unit: 'm', every: 1 };
            await store.put(O.OSP, null, { type: 'rec', biz: 1, name: rec.desc, a, cat: rec.cat, kind: 'Έξοδο', payer: PB, for: PB, asrc: rec.asrc, inv: rec.inv, ivat: rec.ivat, part: rec.part, how: rec.pay, note: rec.note, unit: fr.unit, every: fr.every, start: rec.d, pay: f.rpay === 'auto' ? 'auto' : 'manual' });
            st[k] = null; ui.toast('Μπήκε στα επαναλαμβανόμενα του γραφείου ✓'); ui.go('#/office'); return;
          }
        }
        await store.put(O.OSP, f.id || null, rec);
        if (k === 'in' && rec.svc && f.cpk !== undefined) {           // 📌 ειδική τιμή πελάτη: κρατιέται (ή σβήνεται) μόνο όταν άλλαξες το κουτάκι
          const had = O.clientPrice(rec.cl, rec.svc); const want = f.cpk ? (rec.list || rec.a) : null;
          if (want !== had) await store.put(O.OSP, 'office', { type: 'opref', ...O.cpUpdate(rec.cl, rec.svc, want) });
        }
        if (k === 'in' && !f.id && (f.clPhone?.trim() || f.clEmail?.trim() || f.clSrc) && !O.clientCard(rec.cl)) await store.put(O.OSP, null, { type: 'ocl', name: rec.cl, phone: f.clPhone?.trim() || null, email: f.clEmail?.trim() || null, src: f.clSrc || null, srcWho: f.clSrc && f.clSrc !== 'Συνεργαζόμενος χώρος' ? f.clSrcWho?.trim() || null : null, srcPart: f.clSrc === 'Συνεργαζόμενος χώρος' ? (await resolvePart(f.clSrcPart, f.clSrcPartN)) || f.part || null : null });
        ui.toast('Καταχωρίστηκε ✓');
        if (again) { const d = f.d; st[k] = { ...blank(k), d, ...(k === 'in' ? { pay: f.pay } : {}) }; ui.render(); } else { st[k] = null; ui.go('#/office'); }
      };
      root.querySelector('[data-save]').addEventListener('click', () => save(false));
      root.querySelector('[data-saveadd]')?.addEventListener('click', () => save(true));
      root.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await ui.confirm('Διαγραφή;', 'Διαγραφή'))) return; await store.del(O.OSP, f.id); st[k] = null; ui.back(); });
    },
  };
}

/** 💶 τιμοκατάλογος: υπηρεσία → τιμή (η τιμή μπαίνει μόνη της όταν διαλέγεις την υπηρεσία· αλλάζει χειροκίνητα όποτε θες) */
function pricesSheet(ui) {
  let list = O.priceList().map((x) => ({ ...x }));
  if (!list.length) list = O.services().slice(0, 8).map((x) => ({ name: x.name, price: x.price || null }));      // πρώτη φορά: από όσα έχεις ήδη γράψει
  import('../lessons/ui.js').then(({ sheet: sh }) => sh(`<div class="mid">💶 Τιμές υπηρεσιών</div><div class="small muted">Μπαίνουν μόνες τους όταν διαλέγεις υπηρεσία. Για κάποιον πελάτη με άλλη τιμή, γράψε το ποσό του και τσέκαρε «📌 Ειδική τιμή». Η 2η τιμή είναι αυτή που πληρώνει ο πελάτης με την έκπτωση 15% (άδειο = ακριβώς −15%).</div>
    <div data-pl style="margin:10px 0"></div>
    <button class="btn sm" data-add style="width:auto">+ Υπηρεσία</button>
    <button class="btn primary" data-ok style="margin-top:10px">Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const grab = () => el.querySelectorAll('[data-row]').forEach((r) => { const i = Number(r.dataset.row); list[i].name = r.querySelector('[name=pn]').value.trim(); list[i].price = parseAmount(r.querySelector('[name=pp]').value); const dv = parseAmount(r.querySelector('[name=pd]').value); list[i].dp = dv != null && dv !== O.disc15Default(list[i].price) ? dv : null; });
    const draw = () => {
      el.querySelector('[data-pl]').innerHTML = list.map((x, i) => `<div class="row" data-row="${i}" style="gap:6px;margin:5px 0"><input name="pn" value="${esc(x.name || '')}" placeholder="Υπηρεσία" style="flex:1;min-width:0"><input name="pp" inputmode="decimal" value="${x.price != null ? cm(x.price) : ''}" placeholder="€" style="width:70px;flex:none"><input name="pd" inputmode="decimal" data-nocalc value="${x.dp != null ? cm(x.dp) : O.disc15Default(x.price) != null ? cm(O.disc15Default(x.price)) : ''}" placeholder="−15%" title="Τιμή με έκπτωση 15%" style="width:70px;flex:none"><button class="btn sm ghost" data-rm="${i}" style="width:auto;flex:none">✕</button></div>`).join('');
      el.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { grab(); list.splice(Number(b.dataset.rm), 1); draw(); }; });
    };
    draw();
    el.querySelector('[data-add]').onclick = () => { grab(); list.push({ name: '', price: null }); draw(); el.querySelector('[data-row]:last-child [name=pn]')?.focus(); };
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { grab(); await store.put(O.OSP, 'office', { type: 'opref', prices: list.filter((x) => x.name) }); close(); ui.toast('Οι τιμές αποθηκεύτηκαν ✓'); ui.render(); };
  }));
}
/** add / remove office expense categories (old expenses keep theirs) */
function ecatsSheet(ui) {
  let list = [...O.ecats()];
  import('../lessons/ui.js').then(({ sheet: sh }) => sh(`<div class="mid">Κατηγορίες εξόδων γραφείου</div><div class="small muted">Οι παλιές κινήσεις κρατάνε την κατηγορία τους, ακόμα κι αν τη σβήσεις από εδώ.</div>
    <div data-cl style="margin:10px 0"></div>
    <div class="row" style="gap:6px"><input name="nc" placeholder="Νέα κατηγορία" style="flex:1;min-width:0"><button class="btn sm" data-add style="width:auto;flex:none">Προσθήκη</button></div>
    <button class="btn primary" data-ok style="margin-top:10px">Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const draw = () => { el.querySelector('[data-cl]').innerHTML = list.map((c, i) => `<div class="row" style="margin:4px 0"><span class="grow">${esc(c)}</span><button class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'} style="width:auto">▲</button><button class="btn sm ghost" data-rm="${i}" style="width:auto;color:var(--red)">✕</button></div>`).join('');
      el.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { list.splice(Number(b.dataset.rm), 1); draw(); });
      el.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const i = Number(b.dataset.up); [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); }); };
    draw();
    el.querySelector('[data-add]').onclick = () => { const v = el.querySelector('[name=nc]').value.trim(); if (v && !list.includes(v)) { list.push(v); el.querySelector('[name=nc]').value = ''; draw(); } };
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { await store.put(O.OSP, 'office', { type: 'opref', ecats: list }); close(); ui.render(); };
  }));
}
