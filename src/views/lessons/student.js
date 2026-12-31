// #/lessons/s/<id> — the student's card (like the Excel sheet of each student)
import { esc, eur, today, addDays, dShort, dFull, MONTHS, MSHORT, pad, parseISO } from '../../util.js';
import * as L from '../../lessons.js';
import { isApp } from '../../native.js';
import { about } from '../../namedays.js';
import { lessonSheet, addLessonSheet, paySheet, slotSheet, fmtH, hoursTxt, DSHORT, noteSheet, msgSheet, debtLessons } from './ui.js';

let month = null, cur = null;
// σύρσιμο ← → : ο επόμενος / προηγούμενος μαθητής. Η σειρά μένει ίδια όσο κοιτάς τις καρτέλες, ακόμα κι αν μια πληρωμή αλλάξει τα υπόλοιπα
let row = [], swiped = 0;
function slideIn(root, dir) {
  if (!root.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const de = document.documentElement; de.style.overflowX = 'hidden';            // να μη φαρδύνει η σελίδα όσο μπαίνει από το πλάι
  root.animate([{ transform: `translateX(${dir * 35}%)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'ease-out' }).finished.catch(() => {}).then(() => { de.style.overflowX = ''; });
}
/** ο μαθητής στη σειρά, για την καρτέλα και την επεξεργασία του */
export function seat(id) {
  const st = L.student(id);
  row = row.filter((i) => L.student(i)); if (!row.includes(id) || (cur !== id && !swiped)) row = L.peers(id);
  if (cur !== id && swiped && month) cur = id;                                   // με σύρσιμο μένει ο ίδιος μήνας, για έλεγχο του ενός μετά τον άλλο
  if (cur !== id) { cur = id; month = st.archived && st.end ? st.end.slice(0, 7) : today().slice(0, 7); }
  if (row.length < 2) return { tag: '', arrows: '' };
  const arrow = (dir, i, l) => `<button class="btn sm ghost" data-step="${dir}" aria-label="${l}" style="width:36px;min-height:40px;padding:0">${i}</button>`;
  return { tag: ` <span class="small muted" style="white-space:nowrap;font-weight:400">${row.indexOf(id) + 1}/${row.length}</span>`, arrows: `<span style="display:flex;flex:none">${arrow(-1, '◀', 'Προηγούμενος μαθητής')}${arrow(1, '▶', 'Επόμενος μαθητής')}</span>` };
}
export function arrive(root) { if (swiped) { slideIn(root, swiped); swiped = 0; } }
/** πάει στον επόμενο (1) / προηγούμενο (-1), κυκλικά (μετά τον τελευταίο ο πρώτος), στην ίδια σελίδα (path). before() = αποθήκευση πριν φύγει· false = μένει εδώ */
export async function step(dir, ui, path = '#/lessons/s/', before = null) {
  const id = cur, i = row.indexOf(id), nx = row[(i + dir + row.length) % row.length]; if (i < 0 || row.length < 2) return;
  if (before) { const h = location.hash; if (!(await before()) || location.hash !== h) return; }
  swiped = dir; ui.replace(`${path}${nx}`);                                       // όχι νέα σελίδα στο ιστορικό: το «πίσω» γυρνάει στη λίστα
}
function archHead(id, st) {
  const ls = L.lessons({ stu: id }); const v = ls.reduce((a, x) => a + x.v, 0), h = ls.reduce((a, x) => a + x.h, 0), p = L.payments(id).reduce((a, x) => a + (x.a || 0), 0);
  return `<div class="grid3"><div class="card kpi"><div class="label">Ώρες</div><div class="mid">${fmtH(h)}</div></div><div class="card kpi"><div class="label">Αξία</div><div class="mid">${eur(v)}</div></div>
    <div class="card kpi"><div class="label">Πληρωμές</div><div class="mid">${eur(p)}</div></div></div>
    <div class="note small" style="margin-bottom:12px">Παλιά χρονιά (${esc(st.note || '')}) από τα Excel σου — για να τη βλέπεις· δεν μετράει στα «Μου χρωστάνε».</div>`;
}
const GL = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
const greeklish = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/./g, (c) => GL[c] ?? c).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
// «Σύσταση από»: who sent this student (a student → link to their card) · and whom this student/parent sent
const nk = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const byName = (v) => L.students().find((x) => nk(x.full || x.name) === nk(v));
/** 📍 street (opens the map) and floor */
const addrHtml = (st) => { if (!st.addr && !st.floor) return ''; const q = encodeURIComponent(st.addr || '');
  return `<div class="small muted" style="margin:-6px 4px 10px">📍 ${st.addr ? `<a href="${isApp ? `geo:0,0?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`}" ${isApp ? '' : 'target="_blank" rel="noopener"'} style="color:var(--brand);text-decoration:none;font-weight:600">${esc(st.addr)}</a>` : ''}${st.addr && st.floor ? ' · ' : ''}${st.floor ? `${esc(st.floor)}${/^\d+ος$/.test(st.floor) ? ' όροφος' : ''}` : ''}</div>`; };
function refHtml(st) {
  const by = st.ref ? byName(st.ref) : null; const mine = [nk(st.full), nk(st.name)].filter(Boolean);
  const sent = L.students().filter((x) => x.id !== st.id && x.ref && mine.includes(nk(x.ref)));
  if (!st.ref && !sent.length) return '';
  const link = (x) => `<a href="#/lessons/s/${esc(x.id)}" style="color:var(--brand);text-decoration:none;font-weight:600">${esc(x.full || L.label(x))}</a>`;
  return `<div class="small muted" style="margin:-6px 4px 10px">${st.ref ? `🤝 Σύσταση: ${by ? link(by) : esc(st.ref)}` : ''}${st.ref && sent.length ? ' · ' : ''}${sent.length ? `Έφερε: ${sent.map(link).join(', ')}` : ''}</div>`;
}
/** γενέθλια και γιορτές του μαθητή και των γονιών του, από εδώ και πέρα */
function daysHtml(st) {
  const a = about(st), dm = (d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`, ds = (l) => l.map(dm).join(' ή ');
  const l = [a.bday && `🎂 ${esc(a.bday.txt)}${a.bday.age ? ` (${a.bday.on === today() ? 'σήμερα' : 'θα γίνει'} ${a.bday.age})` : ''}`, a.days.length && `🎉 Γιορτάζει ${ds(a.days)}`, ...a.par.map((x) => `🎉 ${esc(x.name)}: ${ds(x.days)}`)].filter(Boolean);
  return l.length ? `<div class="small muted" style="margin:-6px 4px 10px">${l.join(' · ')}</div>` : '';
}
export default {
  html([id]) {
    const st = L.student(id);
    if (!st) return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>Δεν βρέθηκε</h1></div>`;
    const t = today();
    const { tag, arrows } = seat(id);
    const x = L.summary(id); const pr = L.priceAt(st);
    const bal = x.bal;
    // calendar
    const [y, m] = month.split('-').map(Number);
    const first = `${month}-01`, last = `${month}-${pad(new Date(y, m, 0).getDate())}`;
    const ls = new Map(L.lessons({ stu: id, from: first, to: last, all: true }).map((l) => [l.d, l]));
    let cells = ''; const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    let mh = 0, mv = 0; const ppd = new Set((L.prepaid(id)?.next || []).map((l) => l.d));
    for (let d = first; d <= last; d = addDays(d, 1)) {
      const l = ls.get(d); const hol = L.holidayOn(d); const we = [0, 6].includes(parseISO(d).getDay());
      if (l?.h) { mh += l.h; mv += l.v; }
      const cls = ['cal-d', d === t ? 'today' : '', hol ? (hol.kind === 'αργία' ? 'hol' : 'fest') : '', we ? 'we' : '',
        l ? (l.h ? (d <= t ? 'done' : 'plan') : 'off') : '', st.start && d < st.start ? 'out' : '', st.end && d > st.end ? 'out' : ''].join(' ');
      cells += `<button class="${cls}" data-day="${d}" title="${esc(hol?.name || '')}"><span>${Number(d.slice(8))}</span><b>${l ? (l.h ? fmtH(l.h) : '✗') : ''}${l?.h && L.online(id, d) ? '<i style="display:block;font-style:normal;font-size:10px">💻</i>' : ''}${ppd.has(d) ? '<i style="display:block;font-style:normal;font-size:10px;color:var(--green,#2a9d8f)">€✓</i>' : ''}</b></button>`;
    }
    const mp = L.payments(id).filter((p) => (p.md || p.d).startsWith(month)).reduce((s, p) => s + p.a, 0);
    // school-year table
    const Y = st.archived ? Number(st.archived) : L.yearOf(t);
    const rows = L.yMonths(Y).map((mk, i) => {
      const from = i === 0 ? L.yStart(Y) : `${mk}-01`, to = i === 12 ? L.yEnd(Y) : `${mk}-31`;
      const ll = L.lessons({ stu: id, from, to });
      const h = ll.reduce((s, l) => s + l.h, 0), v = ll.reduce((s, l) => s + l.v, 0);
      const p = L.payments(id).filter((q) => (q.md || q.d) >= from && (q.md || q.d) <= to).reduce((s, q) => s + q.a, 0);
      if (!h && !p) return '';
      return `<tr style="${from > t ? 'opacity:.55;font-style:italic' : ''}"><td>${MSHORT[Number(mk.slice(5)) - 1]} ${mk.slice(2, 4)}</td><td class="r">${fmtH(h)}</td><td class="r">${eur(v)}</td><td class="r">${p ? eur(p) : ''}</td></tr>`;
    }).join('');
    const pays = L.payments(id);
    const sl = L.slots(id).sort((a, b) => (a.to || '9') < (b.to || '9') ? 1 : -1);
    const activeSl = sl.filter((s) => !s.to || s.to >= t), oldSl = sl.filter((s) => s.to && s.to < t);
    const slotRow = (s) => `<div class="item" data-slot="${esc(s.id)}"><div class="dot" style="font-size:13px;font-weight:700">${DSHORT[s.wd - 1]}</div>
      <div class="grow"><div class="t">${L.DAYNAMES[s.wd - 1]} · ${hoursTxt(s.h)}${s.time ? ' · ' + esc(s.time) : ''}${s.nw ? ' · ' + L.everyTxt(s) : ''}</div>
      <div class="s">${dFull(s.from)} → ${s.to ? dFull(s.to) : 'χωρίς τέλος'}</div></div><div class="muted">›</div></div>`;
    const payRow = (p) => `<div class="item" ${p.type === 'tx' ? `data-paytx="${esc(p.id)}"` : ''}><div class="dot">💶</div>
      <div class="grow"><div class="t">${dFull(p.d)}</div><div class="s">${p.md && p.md.slice(0, 7) !== p.d.slice(0, 7) ? `για ${MONTHS[Number(p.md.slice(5, 7)) - 1]}${p.note ? ' · ' : ''}` : ''}${esc(p.note || '')}</div></div><div class="amt pos">+${eur(p.a)}</div></div>`;
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="swp" data-hold="${esc(id)}" style="min-width:0;overflow-wrap:anywhere">${esc(st.full || L.label(st))}${tag}</h1>${arrows}<a class="btn sm" href="#/lessons/edit/${esc(id)}" aria-label="Επεξεργασία" title="Επεξεργασία" style="min-width:40px;min-height:40px;font-size:17px;flex:none">✎</a></div>
    ${st.note ? `<div class="small muted" style="margin:-6px 4px 10px">${esc(st.note)}</div>` : ''}${addrHtml(st)}${refHtml(st)}${st.archived ? '' : daysHtml(st)}
    ${st.archived ? archHead(id, st) : `    <div class="grid2">
      <div class="card kpi"><div class="label">${Math.abs(bal) < 0.005 ? 'Εξοφλημένος' : bal > 0 ? 'Χρωστάει' : 'Προπληρωμένα'}</div>
        <div class="big ${bal > 0.005 ? 'neg' : bal < -0.005 ? 'pos' : ''}">${Math.abs(bal) < 0.005 ? '✓' : eur(Math.abs(bal))}</div>
        <div class="small muted">${bal > 0.005 ? `${fmtH(x.unpaidH)} ώρες απλήρωτες` : x.lastPay ? 'τελευταία πληρωμή ' + dFull(x.lastPay.d) : ''}</div>
        ${(() => { const pp = L.prepaid(id); return pp ? `<div class="small pos" style="margin-top:4px"><b>= ${pp.n} ${pp.n === 1 ? 'μάθημα' : 'μαθήματα'}</b> (${hoursTxt(pp.hours)})${pp.until ? ` · ως ${dShort(pp.until)}` : ''}${pp.rest > 0.005 ? ` · περισσεύουν ${eur(pp.rest)}` : ''}</div>` : ''; })()}</div>
      <div class="card kpi"><div class="label">Τιμή</div><div class="mid" style="margin-top:4px">${eur(pr.price)} / ${hoursTxt(pr.dur)}</div>
        <div class="small muted">${eur(x.rate)} την ώρα${st.end && st.end < t ? ' · σταμάτησε ' + dFull(st.end) : ''}</div></div>
    </div>
    <div class="grid2 quick" style="margin-bottom:${st.ph || st.php || st.php2 ? '8px' : '12px'}"><button class="btn green" data-pay>+ Πληρωμή</button><button class="btn blue" data-addlesson>+ Μάθημα</button></div>
    ${st.ph || st.php || st.php2 ? '<button class="btn" data-msg style="width:100%;margin-bottom:12px">💬 Μήνυμα</button>' : ''}
    `}
<div class="card">
      <div class="row"><button class="btn sm ghost" data-m="-1">◀</button><div class="grow center mid">${MONTHS[m - 1]} ${y}</div><button class="btn sm ghost" data-m="1">▶</button></div>
      <div class="cal">${DSHORT.map((d) => `<div class="cal-h">${d}</div>`).join('')}${cells}</div>
      <div class="row small muted" style="margin-top:8px"><span class="grow">${hoursTxt(mh)} · ${eur(mv)}</span><span>πληρωμές μήνα: ${eur(mp)}</span></div>
      ${(() => {             // η λίστα του μήνα: πότε, πόση ώρα, πόσο, και αν πληρώθηκε (οι πληρωμές ξοφλούν πρώτα τα παλιότερα)
        const unp = new Map(); for (const l of debtLessons(id).ls) unp.set(l.d, l.v); const dl = debtLessons(id); if (dl.ls.length) { const over = dl.ls.reduce((a, l) => a + l.v, 0) - dl.bal; if (over > 0.004) unp.set(dl.ls[0].d, dl.ls[0].v - over); }
        const rows = [...ls.values()].sort((a, b) => (a.d < b.d ? -1 : 1)).map((l) => {
          const started = l.h && L.started(l); const u = unp.get(l.d) || 0;
          const stt = !l.h ? (l.mvTo ? `<span class="muted">μεταφέρθηκε → ${dShort(l.mvTo)}</span>` : '<span class="muted">✗ δεν έγινε</span>')
            : !started ? (ppd.has(l.d) ? '<span class="pos">€✓ προπληρωμένο</span>' : '<span class="muted">έρχεται</span>')
            : u > 0.004 ? `<span class="neg">χρωστάει${Math.abs(u - l.v) > 0.004 ? ' ' + eur(u) : ''}</span>` : '<span class="pos">✓ πληρώθηκε</span>';
          return `<div class="row small click" data-day="${l.d}" style="padding:5px 0;border-bottom:1px solid var(--line);gap:8px;${l.h ? '' : 'opacity:.6'}"><span style="min-width:74px">${dShort(l.d)}</span><span class="grow muted">${l.time ? esc(String(l.time).slice(0, 5)) + ' · ' : ''}${hoursTxt(l.h || l.sched || 0)}</span><span style="min-width:62px;text-align:right">${l.h ? eur(l.v) : ''}</span><span style="min-width:96px;text-align:right">${stt}</span></div>`;
        }).join('');
        return rows ? `<div style="margin-top:10px">${rows}</div>` : '';
      })()}
    </div>
    <div class="row" style="margin:16px 2px 6px"><h2 class="grow" style="margin:0">Σημειώσεις</h2><button class="btn sm" data-newnote>+ Σημείωση</button></div>
    <div class="list">${L.notes(id).slice(0, 30).map((n) => `<div class="item" data-note="${esc(n.id)}"><div class="dot">${n.imp ? (n.done ? '✓' : '📌') : '📝'}</div><div class="grow"><div class="t" style="${n.done ? 'opacity:.6' : ''}">${esc(n.text)}</div><div class="s">${dFull(n.d)}${n.imp && !n.done ? ' · θα σου το θυμίσει' : ''}</div></div></div>`).join('') || '<div class="item muted">Καμία ακόμα — γράφεις και από κάθε μάθημα</div>'}</div>
    <h2>Πρόγραμμα κάθε εβδομάδα</h2>
    <div class="list">${activeSl.map(slotRow).join('') || '<div class="item muted">Χωρίς πρόγραμμα</div>'}
      <div class="item" data-newslot><div class="dot">+</div><div class="grow t" style="color:var(--teal)">Προσθήκη ημέρας</div></div></div>
    ${oldSl.length ? `<details class="more" style="margin-top:6px"><summary>Παλιό πρόγραμμα (${oldSl.length}) ▾</summary><div class="list">${oldSl.map(slotRow).join('')}</div></details>` : ''}
    <div class="row" style="margin:16px 2px 6px"><h2 class="grow" style="margin:0">Πληρωμές</h2><button class="btn sm ghost" data-xl>⬇ Excel</button></div>
    <div class="list">${pays.slice(0, 5).map(payRow).join('') || '<div class="item muted">Καμία ακόμα</div>'}</div>
    ${pays.length > 5 ? `<details class="more" style="margin-top:6px"><summary>Παλαιότερες (${pays.length - 5}) ▾</summary><div class="list">${pays.slice(5, 60).map(payRow).join('')}</div></details>` : ''}
    <h2>Χρονιά ${L.yLabel(Y)}</h2>
    <div class="card"><table class="t"><tr><th>Μήνας</th><th class="r">Ώρες</th><th class="r">Αξία</th><th class="r">Πληρωμές</th></tr>${rows || '<tr><td colspan="4" class="muted">—</td></tr>'}</table>
      ${st.open ? `<div class="small muted" style="margin-top:6px">Από πριν: ${eur(st.open)}</div>` : ''}</div>`;
  },
  /** βγήκες από τις καρτέλες: την επόμενη φορά η σειρά ξαναβγαίνει */
  leave() { row = []; swiped = 0; },
  swipe(dir, ui) { step(dir, ui); return true; },
  mount(root, [id], ui) {
    arrive(root);
    root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step), ui)));
    root.querySelector('[data-back]')?.addEventListener('click', () => ui.go('#/lessons'));
    root.querySelector('[data-xl]')?.addEventListener('click', async () => { const EX = await import('../../export.js'); const st = L.student(id);
      const n = await EX.excel({ stu: id, parts: new Set(['stu', 'les', 'pay']), name: `Mathitis_${greeklish(st.full || st.name || 'x')}_${today()}.xlsx` }); ui.toast(n < 0 ? 'Τίποτα για εξαγωγή' : 'Excel μαθητή ✓'); });
    root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 1 + Number(b.dataset.m), 1);
      month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; ui.render();
    }));
    root.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
      const d = b.dataset.day; const l = L.lessons({ stu: id, from: d, to: d, all: true })[0];
      if (l) lessonSheet(id, d, ui); else addLessonSheet(ui, id, d);
    }));
    root.querySelector('[data-pay]')?.addEventListener('click', () => paySheet(ui, id));
    root.querySelector('[data-msg]')?.addEventListener('click', () => msgSheet(ui, id, L.balance(id) > 0.005 && !L.nextLessonFrom(id, today()) ? 'debt' : 'remind'));
    root.querySelector('[data-addlesson]')?.addEventListener('click', () => addLessonSheet(ui, id));
    root.querySelector('[data-newslot]')?.addEventListener('click', () => slotSheet(ui, id));
    root.querySelector('[data-newnote]')?.addEventListener('click', () => noteSheet(ui, id));
    root.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => noteSheet(ui, id, L.notes(id).find((n) => n.id === b.dataset.note))));
    root.querySelectorAll('[data-slot]').forEach((b) => b.addEventListener('click', () => slotSheet(ui, id, L.slots(id).find((s) => s.id === b.dataset.slot))));
    root.querySelectorAll('[data-paytx]').forEach((b) => b.addEventListener('click', () => paySheet(ui, id, L.payments(id).find((p) => p.id === b.dataset.paytx))));
  },
};
export { dShort };
