// #/lessons… — router of the lessons screens (only Α)
import { PA, ston } from '../../who.js';
import { esc, eur, today, addDays, addMonths, dShort, dNear, MONTHS, MONTHS_GEN, readLink } from '../../util.js';
import * as L from '../../lessons.js';
import { syncBadge } from '../../main.js';
import { sheet, lessonSheet, addLessonSheet, paySheet, fmtH, hoursTxt, notesCard, bindNotes, gcalCard, bindGcal, confirmCard, bindConfirm, confirmPay, confirmOther, messagesCard, bindMessages, planCard, bindPlan } from './ui.js';
import studentView from './student.js';
import { editView, schedView, salView, statsView, holView, allView, helpView } from './more.js';

let weekOff = 0, monOff = 0;
let UNP = new Map(), MON = null;     // απλήρωτο μέρος ανά μάθημα (stu|d) και τα μαθήματα του μήνα — για τις λίστες όταν πατάς ένα ποσό
/** λίστα πίσω από κάθε ποσό της κάρτας μήνα */
function monthList(ui, k) {
  if (!MON) return;
  const { m, mon } = MON; const mn = `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
  const unp = (l) => UNP.get(`${l.stu}|${l.d}`) || 0;
  let rows = [], title = '';
  const L2 = mon.map((l) => ({ ...l, u: unp(l), started: L.started(l) }));
  if (k === 'all') { title = `Όλα τα μαθήματα · ${mn}`; rows = L2; }
  else if (k === 'done') { title = `Έγιναν ως σήμερα · ${mn}`; rows = L2.filter((l) => l.started); }
  else if (k === 'paid') { title = `Πήρες · ${mn}`; rows = L2.filter((l) => l.started && l.v - l.u > 0.004).map((l) => ({ ...l, show: l.v - l.u })); }
  else if (k === 'owe') { title = `Χρωστάνε · ${mn}`; rows = L2.filter((l) => l.u > 0.004).map((l) => ({ ...l, show: l.u })); }
  else if (k === 'come') { title = `Έρχονται · ${mn}`; rows = L2.filter((l) => !l.started); }
  else if (k === 'left') { title = `Μένουν να πάρεις · ${mn}`; rows = L2.filter((l) => l.u > 0.004 || !l.started).map((l) => ({ ...l, show: l.started ? l.u : l.v })); }
  else if (k === 'owed') {
    title = 'Μου χρωστάνε';
    rows = [...UNP.entries()].map(([key, u]) => { const [stu, d] = key.split('|'); const l = L.lessons({ stu, from: d, to: d, all: true })[0]; return { ...(l || { stu, d, h: 0 }), u, show: u }; }).sort((a, b) => (a.d < b.d ? 1 : -1));
  }
  const tot = rows.reduce((a, l) => a + (l.show ?? l.v), 0);
  let mode = (() => { try { return localStorage.getItem('ml-mode') || 'day'; } catch (_) { return 'day'; } })();
  const amt = (l) => `${eur(l.show ?? l.v)}${l.show != null && Math.abs(l.show - l.v) > 0.004 ? ` <span class="muted">(από ${eur(l.v)})</span>` : ''}`;
  const tm = (l) => (l.time ? esc(String(l.time).slice(0, 5)) : '');
  const body = () => {
    if (!rows.length) return '<div class="small muted" style="margin-top:8px">Τίποτα</div>';
    if (mode === 'day') {
      const by = new Map(); for (const l of rows) { if (!by.has(l.d)) by.set(l.d, []); by.get(l.d).push(l); }
      return [...by.entries()].sort((a, b) => (a[0] < b[0] ? (k === 'owed' ? 1 : -1) : (k === 'owed' ? -1 : 1))).map(([d, ls]) => `<div style="margin-top:12px"><div class="row"><b class="grow">${dShort(d)}</b>${ls.length > 1 ? `<b>${eur(ls.reduce((a, l) => a + (l.show ?? l.v), 0))}</b>` : ''}</div>
        ${ls.sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))).map((l) => `<div class="row small click" data-stu="${esc(l.stu)}" style="padding:3px 0 3px 8px;border-bottom:1px solid var(--line)"><span class="grow">${tm(l)}${tm(l) ? ' · ' : ''}<b>${esc(L.student(l.stu) ? L.label(L.student(l.stu)) : '—')}</b> · ${hoursTxt(l.h)}</span><span>${amt(l)}</span></div>`).join('')}</div>`).join('');
    }
    const by = new Map(); for (const l of rows) { if (!by.has(l.stu)) by.set(l.stu, []); by.get(l.stu).push(l); }
    return [...by.entries()].map(([stu, ls]) => ({ st: L.student(stu), ls: ls.sort((a, b) => (a.d < b.d ? -1 : 1)), sum: ls.reduce((a, l) => a + (l.show ?? l.v), 0) })).sort((a, b) => b.sum - a.sum)
      .map((g) => `<div style="margin-top:12px"><div class="row click" data-stu="${esc(g.st?.id || '')}"><b class="grow">${esc(g.st ? L.label(g.st) : '—')} ›</b><b>${eur(g.sum)}</b></div>
      ${g.ls.map((l) => `<div class="row small" style="padding:3px 0 3px 8px;border-bottom:1px solid var(--line)"><span class="grow">${dShort(l.d)}${tm(l) ? ' · ' + tm(l) : ''} · ${hoursTxt(l.h)}</span><span>${amt(l)}</span></div>`).join('')}</div>`).join('');
  };
  sheet(`<div class="row"><b class="grow">${esc(title)}</b><b>${eur(tot)}</b></div>
    <div class="chips" style="margin-top:8px"><button class="chip" data-mode="day">📅 Ανά ημερομηνία</button><button class="chip" data-mode="stu">👤 Ανά μαθητή</button></div>
    <div data-body></div>
    ${k === 'paid' ? (() => { const ps = L.payments().filter((p) => (p.md || p.d).startsWith(m)); return ps.length ? `<div class="small muted" style="margin-top:12px">Πληρωμές του μήνα: ${ps.map((p) => `${esc((p.stu && L.student(p.stu) ? L.label(L.student(p.stu)) : p.desc) || '')} ${eur(p.a)} (${dShort(p.d)})`).join(' · ')}<br>Οι πληρωμές ξοφλούν πρώτα τα παλιότερα μαθήματα.</div>` : ''; })() : ''}
    <button class="btn ghost" data-no style="width:100%;margin-top:10px">Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    const draw = () => {
      el.querySelector('[data-body]').innerHTML = body();
      el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
      el.querySelectorAll('[data-stu]').forEach((x) => x.addEventListener('click', () => { if (!x.dataset.stu) return; close(); ui.go(`#/lessons/s/${x.dataset.stu}`); }));
    };
    el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; try { localStorage.setItem('ml-mode', mode); } catch (_) { /* */ } draw(); }));
    draw();
  });
}
const home = {
  html() {
    const t = today();
    const act = L.students().filter((s) => L.isActive(s) || L.balance(s.id) > 0.005);
    if (!L.students().length) {
    return `${syncBadge()}${confirmCard()}
      <div class="card center"><div class="mid" style="margin-bottom:8px">Δεν υπάρχουν ακόμα μαθητές</div>
      <div class="small muted" style="margin-bottom:12px">Πρόσθεσε μαθητή ή φέρε τα δεδομένα από το Excel (Ρυθμίσεις → Εισαγωγή).</div>
      <a class="btn primary" href="#/lessons/edit/new">+ Νέος μαθητής</a></div>`;
    }
    const sums = act.map((s) => ({ s, ...L.summary(s.id) }));
    const owed = sums.reduce((a, x) => a + (x.bal > 0.005 ? x.bal : 0), 0);
    const m = addMonths(`${t.slice(0, 7)}-01`, monOff).slice(0, 7);
    const mon = L.lessons({ from: `${m}-01`, to: `${m}-31` });
    const done = mon.filter((l) => L.started(l)).reduce((a, l) => a + l.v, 0), plan = mon.reduce((a, l) => a + l.v, 0);
    const paidM = L.payments().filter((p) => (p.md || p.d).startsWith(m)).reduce((a, p) => a + (p.a || 0), 0);   // πληρωμές μαθημάτων μέσα στον μήνα
    // χρωστάνε για ΑΥΤΟΝ τον μήνα: οι πληρωμές ξοφλούν πρώτα τα παλιότερα, άρα απλήρωτα είναι τα πιο πρόσφατα μαθήματα, ως το χρέος του καθενός
    let owe = 0; UNP = new Map(); MON = { m, mon };
    for (const x of sums) {
      let rest = x.bal; if (rest <= 0.005) continue;
      const ls = L.lessons({ stu: x.s.id, from: '2000-01-01', to: t }).filter((l) => L.started(l)).sort((a, b) => (a.d < b.d ? 1 : -1));
      for (const l of ls) { if (rest <= 0.005) break; const v = Math.min(l.v, rest); rest -= v; UNP.set(`${l.stu}|${l.d}`, v); if (l.d.startsWith(m)) owe += v; }
    }
    owe = Math.round(owe * 100) / 100;
    const paid = Math.max(0, done - owe), come = Math.max(0, plan - done), left = owe + come, other = Math.round((owed - owe) * 100) / 100;
    const past = m < t.slice(0, 7);
    // week
    const ws = addDays(L.isoWeekStart(t), weekOff * 7), we = addDays(ws, 6);
    const wl = [...L.lessons({ from: ws, to: we, all: true }), ...L.cancelledIn(ws, we)].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : String(a.time || '').localeCompare(String(b.time || ''))));
    const lrow = (l) => {
        const st = L.student(l.stu); const past = L.started(l);
        const status = !l.h ? (l.mvTo ? `<span class="muted small" style="text-align:right;display:block">μεταφέρθηκε<br>→ ${dShort(l.mvTo)}</span>` : `<span class="neg">${l.d >= t ? '✖ ακυρώθηκε' : 'δεν έγινε'}</span>`) : past ? (() => { const u = UNP.get(`${l.stu}|${l.d}`) || 0; return u > 0.004 ? `<span style="color:#f08a3c">απλήρωτο${Math.abs(u - l.v) > 0.004 ? ' ' + eur(u) : ''}</span>` : '<span class="pos">πληρώθηκε</span>'; })() : '';   // δεξιά, κάτω από το ποσό: μόνο η πληρωμή
        const b = l.h ? L.balance(l.stu) : 0; const after = !past && l.h ? L.balance(l.stu, l.d, true) : null;
        return `<div class="item" data-lesson="${esc(l.stu)}|${l.d}" style="${l.h ? '' : 'opacity:.6'}">
          <div class="dot" style="font-size:12px;font-weight:700;${l.h && past ? 'height:auto;min-height:34px;padding:4px 0;line-height:1.15;gap:1px' : ''}">${esc((l.time || '').split(/[–-]/)[0] || '•')}${l.h && past ? '<span class="pos" style="font-size:13px" title="έγινε">✓</span>' : ''}</div>
          <div class="grow"><div class="t" style="${l.h ? '' : 'text-decoration:line-through'}">${esc(L.label(st))}${L.openNotes(l.stu).length && l.d >= t ? ' 📌' : ''}</div>
          <div class="s">${l.h ? hoursTxt(l.h) : hoursTxt(l.sched)}${l.h && l.sched && Math.abs(l.h - l.sched) > 1 / 60 - 1e-6 && hoursTxt(l.h) !== hoursTxt(l.sched) ? ` <span class="muted">(αντί ${hoursTxt(l.sched)})</span>` : ''}${l.mv && l.h ? ` · μεταφορά από ${dShort(l.mv)}` : !l.h && l.mvTo ? '' : !l.sched ? ' · έκτακτο' : ''}${l.h && L.online(l.stu, l.d) ? ' · 💻 διαδικτυακό' : ''}${b > 0.005 ? ` · <b class="neg">χρωστάει ${eur(b)}</b>` : b < -0.005 ? ` · <span class="pos">προπλήρωσε ${eur(-b)}${(() => { const pp = L.prepaid(l.stu); return pp?.n ? ` (${pp.n} μαθ.)` : ''; })()}</span>` : ''}${after != null && Math.abs(b) > 0.005 && after > 0.005 ? ` · μετά ${eur(after)}` : ''}</div></div>
          <div class="right"><div class="amt">${l.h ? eur(l.v) : ''}</div><div class="small">${status}</div></div></div>`;
    };
    // πρώτα πρώτα, σε ένα πλαίσιο χωρίς τίτλο: «Σήμερα, Δευ 28/12 · κανένα μάθημα» (ή τα μαθήματα) και η επόμενη μέρα με μάθημα σε μία γραμμή. Πάτημα = το Πρόγραμμα, σε εκείνη τη μέρα
    const byTime = (a, b) => String(a.time || '').localeCompare(String(b.time || ''));
    const tl = [...L.lessons({ from: t, to: t }), ...L.cancelledIn(t, t)].sort(byTime), ahead = L.lessons({ from: addDays(t, 1), to: addDays(t, 60) });
    const nd = ahead.reduce((m, l) => (!m || l.d < m ? l.d : m), ''), nl = ahead.filter((l) => l.d === nd).sort(byTime);
    const near = nd && dNear(nd), nextTxt = near && (near === dShort(nd) ? `Επόμενο, ${near}` : near[0].toUpperCase() + near.slice(1));
    const todayC = `<div class="list" style="margin-bottom:12px"><div class="item click" data-go="#/lessons/sched/${t}"><div class="grow"><b>Σήμερα, ${dShort(t)}</b>${tl.length ? '' : ' <span class="muted">· κανένα μάθημα</span>'}</div></div>${tl.map(lrow).join('').replace(/data-lesson="([^"|]*)\|[^"]*"/g, `data-hold="$1" data-go="#/lessons/sched/${t}"`)}
      ${nl.length ? `<div class="item click" data-go="#/lessons/sched/${nd}"><div class="grow"><b>${nextTxt}</b> ${nl.map((l) => `· <span style="display:inline-block" data-hold="${esc(l.stu)}">${l.time ? esc(String(l.time).split(/[–-]/)[0]) + ' ' : ''}${esc(L.label(L.student(l.stu)))}</span>`).join(' ')}</div></div>` : ''}</div>`;
    // αμέσως μετά το «Σήμερα»: ποιοι χρωστάνε και πόσα· από κάτω, αχνά, όσοι έχουν προπληρώσει
    const who = (l, c) => l.map((x) => `<span data-nav="#/lessons/s/${esc(x.s.id)}" style="padding:2px 0">${esc(L.label(x.s))} <b class="${c}">${eur(Math.abs(x.bal))}</b></span>`).join(' · ');
    const debt = sums.filter((x) => x.bal > 0.005).sort((a, b) => b.bal - a.bal), pre = sums.filter((x) => x.bal < -0.005).sort((a, b) => a.bal - b.bal);
    const owedC = debt.length || pre.length ? `<div class="card row${debt.length ? ' click' : ''}"${debt.length ? ' data-ml="owed"' : ''}><div class="dot">📚</div><div class="grow">
      <div class="mid">${debt.length ? `Μου χρωστάνε ${eur(owed)}` : 'Δεν χρωστάει κανείς'}</div>
      ${debt.length ? `<div class="small">${who(debt, 'neg')}</div>` : ''}${pre.length ? `<div class="small muted">Προπληρωμένα: ${who(pre, '')}</div>` : ''}</div>${debt.length ? '<div class="muted">›</div>' : ''}</div>` : '';
    let days = '';
    for (let d = ws; d <= we; d = addDays(d, 1)) {
      const ls = wl.filter((l) => l.d === d); const hol = L.holidayOn(d);
      if (!ls.length && !hol && d !== t) continue;             // η σημερινή φαίνεται πάντα, και χωρίς μάθημα
      const gone = !weekOff && d < t;                          // αυτή την εβδομάδα, όσες μέρες πέρασαν: πιο αχνές
      days += `<div class="day ${d === t ? 'today' : gone ? 'gone' : ''}">${dShort(d)}${d === t ? ' · σήμερα' : ''}${hol ? ` · <span class="hol-${hol.kind === 'αργία' ? 'a' : 'g'}">${esc(hol.name)}</span>` : ''}</div>`;
      days += ls.map(lrow).join('').replaceAll('<div class="item" data-lesson', `<div class="item${gone ? ' gone' : ''}" data-lesson`) || (d === t ? '<div class="item muted small">Κανένα μάθημα</div>' : '');
    }
    const order = sums.sort(L.byDebt);
    return `${syncBadge()}${todayC}${owedC}${planCard()}${confirmCard()}
    ${messagesCard()}
    ${(() => {

      const pc = (x) => (plan > 0 ? (x / plan) * 100 : 0);
      return `<div class="card"><div class="row"><button class="btn sm ghost" data-mon="-1">‹</button><b class="grow center">${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</b><button class="btn sm ghost" data-mon="1" ${monOff >= 1 ? 'disabled' : ''}>›</button></div>
        <div style="margin:6px 0 2px"><span class="big click" data-ml="all" style="font-size:26px;font-weight:700">${eur(plan)}</span> ${past ? '' : '<span class="small muted">αν γίνουν όλα</span>'}</div>
        ${done < plan - 0.004 ? `<div class="small muted click" data-ml="done">ως σήμερα: <b>${eur(done)}</b> ›</div>` : ''}
        ${plan > 0 ? `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--chip);margin:10px 0 8px">
          <i style="width:${pc(paid)}%;background:var(--green)"></i><i style="width:${pc(owe)}%;background:#f08a3c"></i><i style="width:${pc(come)}%;background:repeating-linear-gradient(45deg,var(--chip),var(--chip) 4px,var(--line) 4px,var(--line) 8px)"></i></div>` : ''}
        <div class="small" style="line-height:1.9">
          <div class="row click" data-ml="paid"><span style="width:10px;height:10px;border-radius:50%;background:var(--green);display:inline-block;margin-right:8px"></span><span class="grow">Πήρες</span><b class="pos">${eur(paid)}</b></div>
          ${owe > 0.004 ? `<div class="row click" data-ml="owe"><span style="width:10px;height:10px;border-radius:50%;background:#f08a3c;display:inline-block;margin-right:8px"></span><span class="grow">Χρωστάνε <span class="muted">· από μαθήματα που έγιναν</span></span><b style="color:#f08a3c">${eur(owe)}</b></div>` : ''}
          ${come > 0.004 ? `<div class="row click" data-ml="come"><span style="width:10px;height:10px;border-radius:50%;background:var(--muted);opacity:.6;display:inline-block;margin-right:8px"></span><span class="grow">Έρχονται <span class="muted">· μαθήματα που δεν έγιναν ακόμα</span></span><b>${eur(come)}</b></div>` : ''}
          ${left > 0.004 ? `<div class="row click" data-ml="left" style="border-top:1px solid var(--line);margin-top:4px;padding-top:4px"><b class="grow">Μένουν να πάρεις</b><b>${eur(left)}</b></div>` : ''}
        </div></div>`;
    })()}
    ${notesCard()}${gcalCard()}
    <div class="grid3 quick" style="margin-bottom:12px">
      <button class="btn green" data-pay>+ Πληρωμή</button><button class="btn blue" data-addlesson>+ Μάθημα</button><a class="btn" href="#/lessons/edit/new">+ Μαθητής</a>
    </div>
    <div class="row" style="margin:14px 2px 6px"><h2 class="grow" style="margin:0">${weekOff === 0 ? 'Αυτή την εβδομάδα' : weekOff === 1 ? 'Επόμενη εβδομάδα' : weekOff === -1 ? 'Προηγούμενη εβδομάδα' : `${dShort(ws)} – ${dShort(we)}`}</h2>
      <button class="btn sm ghost" data-w="-1">◀</button>${weekOff ? '<button class="btn sm ghost" data-w="0">σήμερα</button>' : ''}<button class="btn sm ghost" data-w="1">▶</button></div>
    <div class="list">${days || '<div class="item muted">Κανένα μάθημα</div>'}</div>

    <h2>Μαθητές</h2>
    <div class="list">${order.map(({ s, bal, unpaidH, next }) => `<div class="item" data-go="#/lessons/s/${esc(s.id)}">
      <div class="dot">${esc(L.label(s).slice(0, 1))}</div>
      <div class="grow"><div class="t">${esc(L.label(s))}</div><div class="s">${next ? 'επόμενο ' + dNear(next.d) + (next.time ? ' ' + esc(next.time.split(/[–-]/)[0]) : '') : L.isActive(s) ? 'χωρίς πρόγραμμα' : 'σταμάτησε'}</div></div>
      <div class="right"><div class="amt ${bal > 0.005 ? 'neg' : bal < -0.005 ? 'pos' : 'muted'}">${Math.abs(bal) < 0.005 ? '✓' : eur(Math.abs(bal))}</div>
      <div class="small muted">${bal > 0.005 ? `χρωστάει · ${fmtH(unpaidH)} ώρ.` : bal < -0.005 ? 'προπληρωμένα' : 'εξοφλημένος'}</div></div></div>`).join('')}</div>`;
  },
  mount(root, p, ui) {
    bindNotes(root, ui); bindGcal(root, ui); bindConfirm(root, ui); bindMessages(root, ui); bindPlan(root, ui);
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { schedView.jump = /\/sched\//.test(b.dataset.go); ui.go(b.dataset.go); }));
    root.querySelectorAll('[data-ml]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); monthList(ui, b.dataset.ml); }));
    root.querySelectorAll('[data-mon]').forEach((b) => b.addEventListener('click', () => { monOff += Number(b.dataset.mon); ui.render(); }));
    root.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { weekOff = b.dataset.w === '0' ? 0 : weekOff + Number(b.dataset.w); ui.render(); }));
    root.querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => { const [s, d] = b.dataset.lesson.split('|'); lessonSheet(s, d, ui); }));
    root.querySelector('[data-pay]')?.addEventListener('click', () => paySheet(ui));
    root.querySelector('[data-addlesson]')?.addEventListener('click', () => addLessonSheet(ui));
  },
};

/** από την ειδοποίηση «Πλήρωσε;»: #/lessons/pq/yes|mon|other/<k> (mon = μόνο ως τον προηγούμενο μήνα) → καταχωρεί ή ανοίγει «Άλλο ποσό», και πάει στα Μαθήματα */
const payQ = {
  html: () => '<div class="card center small muted">…</div>',
  mount(root, [s = ''], ui) {
    const act = s.split('/')[0], { k, ok } = readLink(s.slice(act.length + 1));
    const x = L.toConfirm(new Date(Date.now() + L.PAY_EARLY + 60000), 14).find((y) => y.ks.includes(k));     // η ειδοποίηση έρχεται 15΄ πριν τελειώσει
    ui.go('#/lessons');
    if (!x) { setTimeout(() => ui.toast('Δεν χρωστάει κάτι για αυτό το μάθημα (ή έχει ήδη απαντηθεί)', 4000), 300); return; }
    setTimeout(async () => { const a = act === 'yes' ? x.a : act === 'mon' && x.opts?.length > 1 ? x.opts.at(-2).a : 0;
      if (a && !ok && !(await ui.confirm(`${esc(L.label(x.st))}: πλήρωσε ${eur(a)};`, 'Ναι, πλήρωσε', false))) return; if (a) confirmPay(ui, x, a, x.d); else confirmOther(ui, x); }, 300);
  },
};
const PAGES = { pq: payQ, s: studentView, edit: editView, sched: schedView, sal: salView, stats: statsView, hol: holView, all: allView, help: helpView };
const pick = (p) => (!L.hasLessons() ? denied : PAGES[p[0]] || home);
const denied = { html: () => `<div class="card">Τα μαθήματα φαίνονται μόνο ${ston(PA)}.</div>` };
export default {
  get live() { return !/^#\/lessons\/edit\//.test(location.hash); },       // φόρμα μαθητή: δεν ξανασχεδιάζεται από κάτω ό,τι γράφεις
  html(p, ui) { if (p[0] !== 's' && p[0] !== 'edit') studentView.leave(); return pick(p).html(p.slice(1), ui); },
  swipe: (dir, ui) => { const p = location.hash.match(/^#\/lessons\/(s|edit)\//)?.[1]; return !!p && PAGES[p].swipe(dir, ui); },
  mount(root, p, ui) { pick(p).mount?.(root, p.slice(1), ui); },
};
export { MONTHS_GEN, sheet };
