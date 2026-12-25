// #/rec — recurring items (πάγια): list, add, change from a date, stop
import { PA, PB, KID, AB, oN, tou } from '../who.js';
import { esc, eur, today, addDays, addMonths, dFull, dShort, parseAmount, nth, domOf } from '../util.js';
import * as store from '../store.js';
import { categories, recurringMovements, billType, isManual } from '../ledger.js';
import { norm } from '../util.js';
import { ecats } from '../office.js';
import { ICON } from './common.js';
import * as FQ from './freq.js';
import { readOth, rowsOth, forHtml, forPick, bindOth } from './othui.js';
import { chain, delAll, delFrom } from '../recops.js';
import { askScope } from './lessons/ui.js';

const FREQ = [['m1', 'Κάθε μήνα', 'm', 1], ['m2', 'Κάθε 2 μήνες', 'm', 2], ['m3', 'Κάθε 3 μήνες', 'm', 3], ['m6', 'Κάθε 6 μήνες', 'm', 6],
  ['m12', 'Κάθε χρόνο', 'm', 12], ['d7', 'Κάθε εβδομάδα', 'd', 7], ['d14', 'Κάθε 2 εβδομάδες', 'd', 14]];
const freqKey = (r) => `${r.unit || 'm'}${r.every || 1}`;
const freqLabel = (r) => { const l = FQ.label(r.unit || 'm', r.every || 1); return l[0].toUpperCase() + l.slice(1); };
const seg = (name, opts, val, cls = '') => `<div class="seg ${cls}" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-val="${esc(v)}" class="${v === val ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
const personalSpace = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1 && s.members.includes(store.state.user));
/** the last time it happened on or before a day */
function lastDate(r, upto = today()) {
  if (!r.start) return null; let last = null;
  for (let n = 0; n < 2000; n++) { const d = nth(r, n); if (d > upto || (r.end && d > r.end)) break; last = d; }
  return last;
}
const stepFrom = (d, fr) => (fr.unit === 'd' ? addDays(d, fr.every) : addMonths(d, fr.every));
function nextDate(r, from = today()) {
  if (!r.start) return null; const ev = r.every || 1;
  // κατευθείαν λίγο πριν από το «from», όχι μέρα μέρα από την αρχή
  const gap = r.unit === 'd' ? Math.floor((Date.parse(from) - Date.parse(r.start)) / 864e5) : (Number(from.slice(0, 4)) - Number(r.start.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(r.start.slice(5, 7));
  const n0 = Math.max(0, Math.floor(gap / ev) - 1) || 0;
  for (let n = n0; n < n0 + 2000; n++) {
    const d = nth(r, n);
    if (r.end && d > r.end) return null;
    if (d >= from) return d;
  }
  return null;
}
const monthly = (r) => (r.kind === 'Έσοδο' ? 0 : ((r.a || 0) - (r.oth || []).reduce((s, o) => s + (o.a != null ? o.a : (o.f || 0) * (r.a || 0)), 0)) * (r.unit === 'd' ? 30.44 / (r.every || 1) : 1 / (r.every || 1)));

/** bills one usually pays by hand (not charged automatically): proposed once as «🧾 Πληρώνω εγώ» */
const BILL = ['δεη', 'ρευμα', 'ευδαπ', 'νερο', 'σταθερο', 'τηλεφων', 'κοινοχρηστ', 'αεριο', 'θερμανσ', 'πετρελαιο', 'ενφια', 'εφκα', 'τελη', 'ασφαλιστρ', 'λογαριασμ', 'internet', 'ιντερνετ'];
const looksBill = (r) => { const t = norm(`${r.name} ${r.cat}`); return !!billType(r.name) || BILL.some((k) => t.includes(k)); };
function sugCard(act) {
  const l = act.filter((r) => r.kind === 'Έξοδο' && !r.biz && !r.pay && looksBill(r)); if (!l.length) return '';
  return `<div class="card" style="border-left:4px solid #e0a030"><b>🧾 Αυτά μάλλον τα πληρώνεις εσύ;</b>
    <div class="small muted" style="margin:2px 0 6px">Θα περιμένουν ✓ στην αρχική και θα μετράνε την ημέρα που πλήρωσες. Ξετσέκαρε όσα χρεώνονται αυτόματα.</div>
    ${l.map((r) => `<label class="row small" style="margin:4px 0"><input type="checkbox" data-sug="${esc(r.id)}" checked style="width:auto"> ${esc(r.name)} · ${eur(r.a)}</label>`).join('')}
    <div class="row" style="gap:6px;margin-top:6px"><button class="btn primary sm grow" data-sug-ok>✓ Εντάξει</button><button class="btn ghost sm" data-sug-no style="width:auto">Όλα αυτόματα</button></div></div>`;
}

/** νέα ημέρα του μήνα: ίδιος μήνας με την επόμενη φορά (αν έχει περάσει, ο επόμενος κύκλος) */
function domStart(nx, dom, every) {
  const at = (ym) => { const [y, m] = ym.split('-').map(Number); const dim = new Date(y, m, 0).getDate(); return `${ym}-${String(Math.min(dom, dim)).padStart(2, '0')}`; };
  let d = at(nx.slice(0, 7)); if (d < today()) d = at(addMonths(`${nx.slice(0, 7)}-01`, every).slice(0, 7)); return d;
}
/** «Τελειώνει μετά από N φορές»: μετράνε από την πρώτη φορά (και των παλιότερων κομματιών του ίδιου επαναλαμβανόμενου) */
const firstOf = (cur, f) => (cur ? chain(cur).reduce((m, p) => (p.start && p.start < m ? p.start : m), cur.start || f.start) : f.start) || today();
/** η κανονική μέρα του μήνα (31 και όταν η επόμενη φορά πέφτει 28/2) */
const dayOfRec = (cur) => (cur?.start ? domOf(cur) : 0);
function endOf(cur, f, n) {
  const fr = FQ.toRec({ fq: f.fq, cn: f.cn ?? f.fqn, cu: f.cu ?? f.fqu }) || { unit: 'm', every: 1 }; const { unit, every } = fr; const s = firstOf(cur, f);
  return nth({ start: s, unit, every, dom: dayOfRec(cur) || null }, n - 1);
}

const listView = {
  live: true,
  html() {
    const t = today();
    const all = store.records('rec').filter((r) => !(r.start && r.end && r.end < r.start)).sort((a, b) => (nextDate(a) || '9') < (nextDate(b) || '9') ? -1 : 1);
    const act = all.filter((r) => !r.start || nextDate(r)), old = all.filter((r) => r.start && !nextDate(r));
    const mine = act.filter((r) => r._sp !== 'shared' && !r.biz), shared = act.filter((r) => r._sp === 'shared');
    const row = (r) => {
      const nx = nextDate(r);
      return `<div class="item" data-go="#/rec/${esc(r._sp)}/${esc(r.id)}"><div class="dot">${ICON[r.cat] || '📄'}</div>
        <div class="grow"><div class="t">${r.kind === 'Έξοδο' ? (isManual(r) ? '🧾 ' : '🔁 ') : ''}${esc(r.name)}${r.biz ? ' <span class="space-tag">🏢 Γραφείο</span>' : ''}</div>
        <div class="s">${r.start && r.start > t && nx ? 'ξεκινά ' + dFull(r.start) + ' · ' : ''}${freqLabel(r)} · ${r.start ? (nx ? 'επόμενο ' + dShort(nx) : 'τελείωσε') : '<span class="neg">⚠ χωρίς ημερομηνία έναρξης</span>'}${r.for === 'Κοινό' ? ` · ${r.shf != null ? `${PA} ${Math.round(r.shf * 100)}%, ${PB} ${100 - Math.round(r.shf * 100)}%` : AB}` : ''}${r.oth ? ' · μοιράζεται' : ''}${r.end && r.end >= t ? ' · έως ' + dFull(r.end) : ''}</div></div>
        <div class="amt ${r.kind === 'Έσοδο' ? 'pos' : ''}">${eur(r.a)}</div></div>`;
    };
    const sum = (l) => l.filter((r) => !r.start || r.start <= addMonths(t, 1)).reduce((s, r) => s + monthly(r) * (r.for !== 'Κοινό' ? 1 : r.shf == null ? 0.5 : store.state.user === PB ? 1 - r.shf : r.shf), 0);
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span><a class="btn sm primary" href="#/rec/new">+ Νέο</a></div>
    <div class="card small muted">🔁 Αυτόματα: μπαίνουν μόνα τους την ημέρα τους. 🧾 Πληρώνω εγώ: περιμένουν ✓ στην αρχική και μπαίνουν την ημέρα που πλήρωσες.
      <div style="margin-top:6px">Περίπου <b>${eur(sum(act))}</b> τον μήνα (το δικό σου μερίδιο).</div></div>
    ${sugCard(act)}
    ${shared.length ? `<h2>Κοινά (τα βλέπει και ${oN(PB)})</h2><div class="list">${shared.map(row).join('')}</div>` : ''}
    ${mine.length ? `<h2>Προσωπικά</h2><div class="list">${mine.map(row).join('')}</div>` : ''}
    ${old.length ? `<details class="more" style="margin-top:10px"><summary>Σταματημένα (${old.length}) ▾</summary><div class="list">${old.map(row).join('')}</div></details>` : ''}`;
  },
  mount(root, p, ui) {
    root.querySelector('[data-back]').addEventListener('click', () => ui.go('#/settings'));
    root.querySelector('[data-sug-ok]')?.addEventListener('click', async () => {
      for (const el of root.querySelectorAll('[data-sug]')) { const r = store.records('rec').find((x) => x.id === el.dataset.sug); if (!r) continue;
        for (const p of chain(r)) await store.put(p._sp, p.id, el.checked ? { pay: 'manual', payFrom: today() } : { pay: 'auto' }); }
      ui.toast('Έγινε ✓'); ui.render();
    });
    root.querySelector('[data-sug-no]')?.addEventListener('click', async () => {
      for (const el of root.querySelectorAll('[data-sug]')) { const r = store.records('rec').find((x) => x.id === el.dataset.sug); if (r) for (const p of chain(r)) await store.put(p._sp, p.id, { pay: 'auto' }); }
      ui.render();
    });
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.go)));
  },
};

let f = null;
const formView = {
  html([sp, id]) {
    const me = store.state.user; const t = today();
    const cur = id ? store.state.data[sp]?.recs.get(id) : null;
    const key = id ? `${sp}/${id}` : 'new';
    if (!f || f.key !== key) {
      f = cur ? { ...cur, withOth: cur.oth && cur.oth.length ? 1 : 0, key, sp, a: String(cur.a ?? '').replace('.', ','), share: cur.shf != null && cur.a ? String(Math.round(cur.a * (me === PB ? 1 - cur.shf : cur.shf) * 100) / 100).replace('.', ',') : '', ...FQ.fromRec(cur.unit, cur.every), from: t }
        : { key, kind: 'Έξοδο', name: '', a: '', cat: 'Πάγια έξοδα', payer: me, for: 'Κοινό', fq: 'm1', start: t, end: '' };
      f.endMode = cur?.end ? (cur.endN ? 'n' : 'd') : 'never'; f.endN = cur?.endN ? String(cur.endN) : '';
    }
    if (id && !cur) return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>Δεν βρέθηκε</h1></div>`;
    const past = cur && cur.start && cur.start < t;
    const upcoming = cur ? recurringMovements(addMonths(t, 13), 'all').filter((m) => m.rec === cur.id && m.d >= t).slice(0, 4) : [];
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>${cur ? esc(cur.name) : 'Νέο επαναλαμβανόμενο'}</h1></div>
    ${cur ? '' : seg('kind', [['Έξοδο', 'Έξοδο'], ['Έσοδο', 'Έσοδο']], f.kind)}
    <div class="card" style="margin-top:${cur ? 0 : 10}px">
      <label class="f"><span>Όνομα</span><input name="name" value="${esc(f.name)}"></label>
      <div class="grid2"><label class="f"><span>Ποσό</span><input name="a" inputmode="decimal" value="${esc(f.a)}"></label>
      <label class="f"><span>Κατηγορία</span><select name="cat">${[...new Set([...(cur?.biz ? ecats() : categories(f.kind)), ...(f.cat ? [f.cat] : [])])].map((c) => `<option ${c === f.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
      ${(() => { const mon = cur && (FQ.toRec({ fq: f.fq, cn: f.cn ?? f.fqn, cu: f.cu ?? f.fqu }) || {}).unit === 'm'; const nx = cur ? nextDate(cur) : null;
        if (!mon || !nx) return `<label class="f"><span>Κάθε πότε</span>${FQ.freqHtml('fq', f)}</label>`;
        const dom = Number(f.dom || dayOfRec(cur));
        return `<div class="grid2"><label class="f"><span>Κάθε πότε</span>${FQ.freqHtml('fq', f)}</label>
          <label class="f"><span>Ημέρα του μήνα</span><select name="dom">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === dom ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label></div>
          ${dom !== dayOfRec(cur) ? `<div class="small muted" style="margin:-6px 2px 10px">Από την επόμενη φορά: <b>${dFull(domStart(nx, dom, cur.every || 1))}</b> και μετά κάθε ${dom} του μήνα (οι προηγούμενες μένουν ίδιες).</div>` : ''}`; })()}
      <label class="f"><span>Τελειώνει</span>${seg('endMode', [['never', 'Ποτέ'], ['n', 'Μετά από … φορές'], ['d', 'Σε ημερομηνία']], f.endMode || 'never', 'fit')}</label>
      ${f.endMode === 'n' ? `<div class="row" style="gap:8px;margin:-4px 0 10px"><input name="endN" inputmode="numeric" value="${esc(f.endN || '')}" style="width:90px"><span class="small muted grow">${(() => { const n = parseInt(f.endN, 10); const e = n > 0 ? endOf(cur, f, n) : null; return e ? `φορές συνολικά (από ${dFull(firstOf(cur, f))}) · τελευταία <b>${dFull(e)}</b>${e < t ? ' — έχει ήδη τελειώσει' : ''}` : 'φορές συνολικά, μαζί με όσες έγιναν'; })()}</span></div>`
        : f.endMode === 'd' ? `<label class="f" style="margin-top:-4px"><span>Τελευταία φορά έως</span><input type="date" name="end" value="${esc(f.end || '')}"></label>` : ''}
      <label class="f"><span>${f.kind === 'Έσοδο' ? 'Τα παίρνει' : 'Πληρώνει'}</span>${seg('payer', [[PA, PA], [PB, PB], ...(cur?.payer === 'Και οι 2' ? [['Και οι 2', 'Και οι 2']] : [])], f.payer)}</label>
      ${f.kind === 'Έξοδο' ? forHtml(f, seg) + (f.for === 'Κοινό' ? `<label class="f"><span>Όχι μισό-μισό: πόσα είναι ${tou(store.state.user)}</span><input name="share" inputmode="decimal" value="${esc(f.share ?? '')}"></label>` : '')
        : `<label class="f"><span>Για ποιον</span>${seg('for', [['', f.payer || PA], ['Κοινό', AB], [KID, KID]], f.for || '', 'fit')}</label>`}
      ${f.kind === 'Έξοδο' ? `<label class="f"><span>Πληρωμή</span>${seg('pay', [['auto', '🔁 Αυτόματα'], ['manual', '🧾 Πληρώνω εγώ']], f.pay || (f.biz ? 'manual' : 'auto'), 'fit')}</label>
        <div class="small muted" style="margin:-6px 2px 10px">${(f.pay || (f.biz ? 'manual' : 'auto')) === 'manual' ? 'Περιμένει ✓ στην αρχική και μετράει την ημέρα που πλήρωσες.' : 'Χρεώνεται μόνο του και μετράει την ημέρα του.'}</div>` : ''}
      ${cur?.biz ? `<label class="row small" style="margin:-4px 2px 10px"><input type="checkbox" name="inv" style="width:auto" ${f.inv ? 'checked' : ''}> 📑 Με τιμολόγιο (στο ΑΦΜ του γραφείου)</label>
        ${f.inv ? `<label class="f"><span>ΦΠΑ τιμολογίου (€)</span><input name="ivat" inputmode="decimal" value="${esc(String(f.ivat ?? '').replace('.', ','))}"></label>` : ''}` : ''}
      ${f.kind === 'Έξοδο' && f.for === PB && !f.withOth ? `<label class="row small" style="margin:-4px 2px 10px"><input type="checkbox" name="ofc" style="width:auto" ${f.ofc && f.ofc !== 'false' ? 'checked' : ''}> 🏢 Έξοδο του γραφείου ${tou(PB)}</label>
        ${f.payer && f.payer !== PB && f.payer !== 'Και οι 2' ? `<label class="row small" style="margin:-6px 2px 10px 26px"><input type="checkbox" name="ooff" style="width:auto" ${f.ooff && f.ooff !== 'false' ? 'checked' : ''}> …και το χρωστάει το γραφείο (όχι ${oN(PB)})</label>` : ''}` : ''}
      ${f.kind === 'Έσοδο' ? `<label class="f"><span>Φόρος στην εκκαθάριση (%)</span><input name="taxS" inputmode="decimal" value="${esc(f.taxS ?? (f.tax ? String(Math.round(f.tax * 10000) / 100).replace('.', ',') : ''))}"></label>
        <div class="small muted" style="margin:-6px 2px 10px">Με φόρο: στα έσοδα μπαίνει μόνο το καθαρό· ο φόρος μαζεύεται στις Οφειλές → «Εφορία» μέχρι να πληρωθεί στην εκκαθάριση.</div>` : ''}
      ${cur ? '' : `<label class="f"><span>Ημερομηνία (πρώτη φορά)</span><input type="date" name="start" value="${esc(f.start || '')}"></label>`}

      ${upcoming.length ? `<div class="small muted" style="margin-top:8px">Επόμενες — πάτα μία για να αλλάξεις μέρα ή ποσό:</div>
        <div class="chips" style="margin-top:6px">${upcoming.filter((m) => !m.skipped).map((m) => `<a class="chip" href="#/edit/${esc(m._sp)}/${esc(m.id)}">${dShort(m.d)}${m.a !== cur.a ? ' · ' + eur(m.a) : ''}</a>`).join('')}</div>` : ''}
    </div>
    <button class="btn primary" style="width:100%" data-save>${cur ? 'Αποθήκευση' : 'Προσθήκη'}</button>
    ${cur ? `<button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-del>Διαγραφή</button>` : ''}
    <button class="btn ghost" style="width:100%;margin-top:4px" data-cancel>Άκυρο</button>`;
  },
  mount(root, [sp, id], ui) {
    const read = () => {
      root.querySelectorAll('input[name],select[name]').forEach((el) => { if (el.name !== 'othp' && el.name !== 'otha') f[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      if (root.querySelector('[data-othrow]')) f.oth = rowsOth(root);
    };
    bindOth(root, f, read, () => ui.render());
    root.querySelector('[data-back]').addEventListener('click', () => { f = null; ui.go('#/rec'); });
    root.querySelectorAll('[data-seg]').forEach((sg) => sg.addEventListener('click', (e) => {
      const v = e.target.dataset.val; if (v === undefined) return; read();
      if (sg.dataset.seg === 'forx') forPick(f, v, store.state.user); else f[sg.dataset.seg] = v;
      if (sg.dataset.seg === 'kind') { f.cat = categories(v)[0] || ''; f.for = v === 'Έσοδο' ? '' : 'Κοινό'; }
      ui.render();
    }));
    root.querySelector('[name=inv]')?.addEventListener('change', () => { read(); ui.render(); });
    root.querySelector('[name=dom]')?.addEventListener('change', () => { read(); ui.render(); });
    root.querySelector('[name=endN]')?.addEventListener('change', () => { read(); ui.render(); });
    root.querySelector('[data-freq]')?.addEventListener('change', () => { read(); f.cn = f.fqn; f.cu = f.fqu; ui.render(); });
    root.querySelector('[name=fqn]')?.addEventListener('input', (e) => { f.cn = e.target.value; });
    root.querySelector('[name=fqn]')?.addEventListener('change', () => { read(); f.cn = f.fqn; ui.render(); });
    root.querySelector('[name=fqu]')?.addEventListener('change', (e) => { read(); f.cu = e.target.value; ui.render(); });
    if (!id) setTimeout(() => root.querySelector('[name=name]')?.focus(), 50);
    const cur = id ? store.state.data[sp].recs.get(id) : null;
    root.querySelector('[data-cancel]')?.addEventListener('click', () => ui.back());
    root.querySelector('[data-save]')?.addEventListener('click', async () => {
      read();
      const a = parseAmount(f.a); if (!f.name.trim() || a == null) { ui.toast('Όνομα και ποσό'); return; }
      const fr = FQ.toRec({ fq: f.fq, cn: f.fqn, cu: f.fqu }); if (!fr) { ui.toast('Γράψε κάθε πόσο'); return; }
      const { unit, every } = fr;
      const rec = { type: 'rec', name: f.name.trim(), a, cat: f.cat, kind: f.kind, payer: f.payer, for: f.kind === 'Έσοδο' ? f.for || '' : f.for, unit, every, start: f.start || cur?.start || null, end: f.end || null, oth: f.kind === 'Έξοδο' && f.withOth ? readOth(root) : null, biz: cur?.biz || null, salary: cur?.salary || null, ofc: f.kind === 'Έξοδο' && f.for === PB && f.ofc && f.ofc !== 'false' ? 1 : null };
      if (cur?.biz) Object.assign(rec, { inv: f.inv ? 1 : null, ivat: f.inv ? parseAmount(String(f.ivat ?? '')) : null, part: cur.part || null, how: cur.how || null, note: cur.note || null, asrc: cur.asrc || null });
      { const n = parseInt(f.endN, 10);
        if (f.endMode === 'n') { if (!(n > 0)) { ui.toast('Γράψε πόσες φορές'); return; } rec.end = endOf(cur, { ...f, fq: f.fq, cn: f.fqn, cu: f.fqu, start: rec.start }, n); rec.endN = n; }
        else { rec.endN = null; if (f.endMode !== 'd') rec.end = null; } }
      { const sv = f.kind === 'Έξοδο' && f.for === 'Κοινό' ? parseAmount(f.share) : null;       // γράφεται ως μέρος του ποσού, για να ακολουθεί κάθε αλλαγή του
        if (sv != null && (sv < 0 || sv > a)) { ui.toast('Το μέρος δεν μπορεί να είναι μεγαλύτερο από το ποσό'); return; }
        const same = sv != null && cur?.shf != null && Math.abs(sv - Math.round(cur.a * (store.state.user === PB ? 1 - cur.shf : cur.shf) * 100) / 100) < 0.005;
        rec.shf = same ? cur.shf : sv == null || !a ? null : (store.state.user === PB ? a - sv : sv) / a; rec.bof = f.payer === 'Και οι 2' ? cur?.bof ?? null : null; }
      { const tv = parseAmount(String(f.taxS ?? (f.tax ? f.tax * 100 : '')).replace('%', ''), true); rec.tax = f.kind === 'Έσοδο' && tv ? tv / 100 : null; }
      if (rec.tax && !store.records('person').some((p) => p.tax)) await store.put('shared', null, { type: 'person', name: 'Εφορία (φόρος ενοικίων)', tax: 1, note: 'ο φόρος που μαζεύεται για την εκκαθάριση' });
      { const pv = f.kind === 'Έξοδο' ? f.pay || (cur?.biz ? 'manual' : 'auto') : null; rec.pay = pv;
        // switched to «Πληρώνω εγώ» now: the earlier times stay as they were (already counted)
        rec.payFrom = pv === 'manual' ? (cur ? (isManual(cur) ? cur.payFrom || null : today()) : null) : null; }
      rec.ooff = rec.ofc && f.payer !== PB && f.payer !== 'Και οι 2' && f.ooff && f.ooff !== 'false' ? 1 : null;
      const personal = personalSpace();
      const target = personal && f.payer === store.state.user && (rec.for === store.state.user || (f.kind === 'Έσοδο' && !rec.for)) ? personal.id : 'shared';
      if (!cur) { await store.put(target, null, rec); f = null; ui.toast('Προστέθηκε ✓'); ui.go('#/rec'); return; }
      const money = ['a', 'payer', 'for', 'shf', 'unit', 'every', 'kind', 'ofc', 'ooff', 'tax', ...(cur.biz ? ['inv', 'ivat'] : [])].some((k) => String(cur[k] ?? '') !== String(rec[k] ?? '')) || JSON.stringify(cur.oth || null) !== JSON.stringify(rec.oth || null);
      const freqCh = unit !== (cur.unit || 'm') || Number(every) !== Number(cur.every || 1);
      const nx = nextDate(cur, today());
      // άλλαξε η ημέρα του μήνα: από την επόμενη φορά και μετά, οι προηγούμενες μένουν (όλες οι άλλες αλλαγές μαζί)
      if (nx && unit === 'm' && f.dom && Number(f.dom) !== dayOfRec(cur)) {
        rec.dom = Number(f.dom);
        const ns = domStart(nx, Number(f.dom), every);
        if (rec.endN && rec.end) { const [y, m] = rec.end.split('-').map(Number); rec.end = `${rec.end.slice(0, 7)}-${String(Math.min(Number(f.dom), new Date(y, m, 0).getDate())).padStart(2, '0')}`; }   // η Ν-οστή φορά στη νέα ημέρα
        if (cur.start < nx) { await store.put(sp, cur.id, { end: addDays(nx, -1) }); await store.put(target, null, { ...rec, start: ns, end: rec.end && rec.end >= ns ? rec.end : null }); }
        else if (target !== sp) await store.move(sp, target, { ...cur, ...rec, start: ns }); else await store.put(sp, cur.id, { ...rec, start: ns });
        if (cur.cat !== rec.cat || cur.name !== rec.name || (cur.pay || null) !== rec.pay) for (const p of chain(cur)) if (p.id !== cur.id) await store.put(p._sp, p.id, { cat: rec.cat, name: rec.name, pay: rec.pay, payFrom: rec.payFrom });
        f = null; ui.toast(`Από ${dShort(ns)} κάθε ${rec.dom} του μήνα ✓`); ui.go('#/rec'); return;
      }
      // the same question as everywhere: «this time» = the next time
      const ans = !money ? 'all' : !nx ? 'all' : await askScope('Αποθήκευση αλλαγής', esc(cur.name), { one: '', fwd: `Από την επόμενη (${dShort(nx)}) και πέρα` });
      if (!ans) return;
      if (ans === 'fwd' && cur.start < nx) {          // the earlier times stay: the old part ends the day before, the new one starts at the next time
        await store.put(sp, cur.id, { end: addDays(nx, -1) });
        await store.put(target, null, { ...rec, start: nx, dom: unit === 'm' && dayOfRec(cur) > Number(nx.slice(8)) ? dayOfRec(cur) : null, end: rec.end && rec.end >= nx ? rec.end : null });
      } else {                                            // all (also the past), or nothing happened yet
        if (target !== sp) await store.move(sp, target, { ...cur, ...rec }); else await store.put(sp, cur.id, rec);
        if (ans === 'all') for (const p of chain(cur)) if (p.id !== cur.id) await store.put(p._sp, p.id, { a: rec.a, payer: rec.payer, for: rec.for, oth: rec.oth, ofc: rec.ofc, ooff: rec.ooff, tax: rec.tax, shf: rec.shf, bof: rec.bof, unit, every, ...(cur.biz ? { inv: rec.inv, ivat: rec.ivat } : {}) });
      }
      // name / category are labels: give them to the earlier and later parts of the same item too (parts made by «from a date» changes)
      if (cur.cat !== rec.cat || cur.name !== rec.name || (cur.pay || null) !== rec.pay) {
        for (const p of chain(cur)) if (p.id !== cur.id) await store.put(p._sp, p.id, { cat: rec.cat, name: rec.name, pay: rec.pay, payFrom: rec.payFrom });
      }
      f = null; ui.toast('Αποθηκεύτηκε ✓'); ui.go('#/rec');
    });
    root.querySelector('[data-del]')?.addEventListener('click', async () => {
      const nx = nextDate(cur, today());
      const ans = await askScope('Διαγραφή', esc(cur.name), { one: '', fwd: nx ? `Από την επόμενη (${dShort(nx)}) και πέρα` : '', del: true });
      if (!ans) return;
      if (ans === 'fwd') await delFrom(cur, nx); else await delAll(cur);
      f = null; ui.toast(ans === 'fwd' ? 'Σταμάτησε ✓ — οι παλιές φορές μένουν' : 'Διαγράφηκε'); ui.go('#/rec');
    });
  },
};
export default {
  live: true,
  html(p, ui) { return (p[0] ? formView : listView).html(p[0] === 'new' ? [] : p, ui); },
  mount(root, p, ui) { (p[0] ? formView : listView).mount(root, p[0] === 'new' ? [] : p, ui); },
};
