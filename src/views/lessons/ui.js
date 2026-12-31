// Shared pieces of the lessons screens: bottom sheets, lesson / payment / slot editors.
import { PA } from '../../who.js';
import { esc, eur, today, dShort, dFull, parseAmount, addDays, pad, MONTHS, MONTHS_GEN, norm } from '../../util.js';
import * as store from '../../store.js';
import * as L from '../../lessons.js';
import { html as cashHtml, pop as cashPop } from '../../cash.js';

export const fmtH = (h) => {
  if (!h) return '0';
  if (Math.abs(h * 2 - Math.round(h * 2)) < 1e-6) return String(Math.round(h * 2) / 2).replace('.', ',');
  const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${pad(m % 60)}`;
};
export const hoursTxt = (h) => {
  if (h && Math.abs(h * 2 - Math.round(h * 2)) > 1e-6) { const m = Math.round(h * 60), H = Math.floor(m / 60); return `${H ? H + (H === 1 ? ' ώρα ' : ' ώρες ') : ''}${m % 60}΄`; }
  return `${fmtH(h)} ${h === 1 ? 'ώρα' : 'ώρες'}`;
};
export const DSHORT = ['Δε', 'Τρ', 'Τε', 'Πε', 'Πα', 'Σα', 'Κυ'];

/** bottom sheet with its own form; mount(el, close) wires it up */
let pend = null;      // ένα «πίσω» για το φύλλο που μόλις έκλεισε είναι σε εξέλιξη: οι μεταβάσεις περιμένουν να τελειώσει
export const backPending = () => !!pend;
// «πίσω» του κινητού: κλείνει το ανοιχτό φύλλο, δεν φεύγει από τη σελίδα (βλ. popstate στο main.js)
export function sheetHistory(bg) {
  bg._back = true;
  if (pend) { pend.then(() => { if (bg.isConnected) sheetHistory(bg); }); return; }     // ένα «πίσω» από το προηγούμενο φύλλο είναι σε εξέλιξη
  try { if (history.state && history.state.sheet) history.replaceState({ sheet: 1 }, ''); else history.pushState({ sheet: 1 }, ''); } catch (_) { /* */ }
}

export function afterSheet(fn) { if (pend) pend.then(fn); else fn(); }
export function sheetClosed() {
  try {
    if (!(history.state && history.state.sheet) || document.querySelector('.sheet-bg')) return;
    pend = new Promise((r) => { let done = false; const h = () => { if (done) return; done = true; window.removeEventListener('popstate', h); pend = null; r(); }; window.addEventListener('popstate', h); setTimeout(h, 500); });
    history.back();
  } catch (_) { /* */ }
}
export function sheet(html, mount) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet">${html}</div>`;
  const close = () => { if (!bg.isConnected) return; bg.remove(); sheetClosed(); };
  bg._close = close; sheetHistory(bg);
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.body.appendChild(bg);
  mount?.(bg.querySelector('.sheet'), close);
  return close;
}
/** Monefy-like question for a recurring item: resolves 'one' | 'fwd' | 'all' | null (do not save) */
export function askScope(title, sub, { one = 'Μόνο αυτή τη φορά', fwd = 'Αυτή και οι επόμενες', all = 'Όλες (και οι παλιές)', del = false } = {}) {
  return new Promise((res) => sheet(`<div class="mid">${esc(title)}</div><div class="small muted" style="margin-bottom:10px">${sub || ''}</div>
    ${one ? `<button class="btn primary" data-s="one">${esc(one)}</button>` : ''}
    ${fwd ? `<button class="btn ${one ? '' : 'primary'}" data-s="fwd">${esc(fwd)}</button>` : ''}
    ${all ? `<button class="btn" data-s="all"${del ? ' style="color:var(--red)"' : ''}>${esc(all)}</button>` : ''}
    <button class="btn ghost" data-s="">${del ? 'Άκυρο' : 'Μην αποθηκεύσεις'}</button>`, (el, close) => {
    el.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { close(); res(b.dataset.s || null); }; });
  }));
}
const segBtns = (name, opts, val) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-val="${esc(v)}" class="${String(v) === String(val) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
function bindSeg(el, onPick) {
  el.querySelectorAll('[data-seg]').forEach((sg) => sg.addEventListener('click', (e) => {
    const v = e.target.dataset.val; if (v === undefined) return;
    sg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.target));
    onPick(sg.dataset.seg, v);
  }));
}
/** label of a student: the short name, or the full name when two have the same short name */
export const label = (s) => L.label(s);
export function studentChips(list, sel, name = 'stu') {
  return `<div class="chips" data-chips="${name}">${list.map((s) => `<button type="button" class="chip ${s.id === sel ? 'on' : ''}" data-id="${esc(s.id)}">${esc(label(s))}</button>`).join('')}</div>`;
}
/** «+ άλλοι»: όσοι δεν φαίνονται στην πρώτη λίστα */
const moreChips = (rest) => (rest.length ? `<div class="chips" style="margin-top:6px"><button type="button" class="chip" data-more>+ άλλοι</button></div><template data-rest>${rest.map((s) => `<button type="button" class="chip" data-id="${esc(s.id)}">${esc(label(s))}</button>`).join('')}</template>` : '');
function bindChips(el, name, onPick) {
  const box = el.querySelector(`[data-chips="${name}"]`); if (!box) return;
  el.querySelector('[data-more]')?.addEventListener('click', (e) => { box.append(el.querySelector('[data-rest]').content.cloneNode(true)); e.target.parentElement.remove(); });
  box.addEventListener('click', (e) => {
    const id = e.target.dataset.id; if (!id) return;
    box.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === e.target)); onPick(id);
  });
}

/** αλλαγή σε μαθήματα που την έκανες εσύ: γράφεται και στο Google Calendar, λίγο μετά (stu = null: όποιου μαθητή άλλαξε κάτι) */
export async function tr(stu, fn) { const { r, n } = await GC.track(stu, fn); if (n) gcalPush(); return r; }

/** one lesson (student + day): hours, cancel, back to schedule */
/** μαθήματα του προγράμματος του ίδιου μαθητή, ως 7 μέρες πριν/μετά, που θα μπορούσαν να «μεταφέρθηκαν» σε αυτή τη μέρα */
function moveCands(stu, d) {
  return L.lessons({ stu, from: addDays(d, -7), to: addDays(d, 7) }).filter((x) => x.sched > 0 && x.d !== d && !x.mv)
    .sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(d)) - Math.abs(Date.parse(b.d) - Date.parse(d)) || (a.d > d ? -1 : 1));     // το πιο κοντινό πρώτο
}
/** το μάθημα της od μεταφέρεται στη nd (ακυρώνεται εκεί, μετράει στη νέα μέρα ως «μεταφορά», όχι έκτακτο) */
async function doMove(stu, od, nd, h, time) {
  const ex = L.lessons({ stu, from: nd, to: nd, all: true })[0];
  await tr(stu, () => store.batch(async () => {
    await store.put(L.LSP, `lx:${stu}:${od}`, { type: 'lx', stu, d: od, h: 0, time: null, mvTo: nd });
    if (ex && ex.h > 0 && !ex.sched) await store.put(L.LSP, `lx:${stu}:${nd}`, { type: 'lx', stu, d: nd, mv: od });
    else await store.put(L.LSP, `lx:${stu}:${nd}`, { type: 'lx', stu, d: nd, h: Math.round(((ex && ex.h > 0 ? ex.h : 0) + h) * 1e6) / 1e6, time: (ex && ex.h > 0 ? L.joinTimes(ex.time, time) : time) || null, mv: od });
  }, `Μεταφορά μαθήματος ${dShort(od)} → ${dShort(nd)}`));
}
/** «είναι μεταφορά του μαθήματος…;» για έκτακτο μάθημα */
export function moveAsk(ui, stu, d, h) {
  const c = moveCands(stu, d); if (!c.length) return false;
  sheet(`<div class="mid">Είναι μεταφορά;</div><div class="small muted" style="margin:4px 0 10px">Αν το μάθημα της ${dShort(d)} έγινε αντί για κάποιο του προγράμματος, διάλεξέ το — εκείνο ακυρώνεται και αυτό δεν μετράει σαν έκτακτο.</div>
    ${c.map((x) => `<button class="btn" data-od="${x.d}">↔ Αντί για ${dShort(x.d)}${x.time ? ' · ' + esc(String(x.time).slice(0, 5)) : ''}</button>`).join('')}
    <button class="btn ghost" data-no>Όχι, είναι έκτακτο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelectorAll('[data-od]').forEach((b) => b.addEventListener('click', async () => { await doMove(stu, b.dataset.od, d, h); close(); ui.toast('Μεταφέρθηκε ✓'); }));
  });
  return true;
}
export function lessonSheet(stu, d, ui) {
  const st = L.student(stu);
  const l = L.lessons({ stu, from: d, to: d, all: true })[0];
  const sched = l?.sched || 0, cur = l ? l.h : 0;
  const slot = l?.slot ? L.slots(stu).find((x) => x.id === l.slot && Math.abs((x.h || st.dur || 1) - sched) < 1e-9) : null;   // one weekly slot behind this day
  const hol = L.holidayOn(d);
  let h = l ? cur : (st.dur || 1), time = l?.time || '';
  const opts = [...new Set([1, 1.5, 2, st.dur || 1].map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  sheet(`<div class="row"><div class="grow"><div class="mid">${esc(L.label(st))}</div><div class="small muted">${dShort(d)} ${d.slice(0, 4)}${hol ? ' · ' + esc(hol.name) : ''}</div></div>
      <div class="small muted right">${sched ? 'Πρόγραμμα: ' + hoursTxt(sched) : 'Εκτός προγράμματος'}<br>${(() => { const b = L.balance(stu); return Math.abs(b) < 0.005 ? 'εξοφλημένος' : b > 0 ? `<b class="neg">χρωστάει ${eur(b)}</b>` : `<span class="pos">προπλήρωσε ${eur(-b)}${(() => { const pp = L.prepaid(stu); return pp?.n ? ` · ${pp.n} μαθ. ως ${dShort(pp.until || d)}` : ''; })()}</span>`; })()}</div></div>
    <label class="f" style="margin-top:12px"><span>Ώρες</span>${segBtns('h', opts.map((x) => [x, x ? fmtH(x) : 'Δεν έγινε']), h)}</label>
    <div class="grid2"><label class="f"><span>Άλλη διάρκεια</span><input name="hx" inputmode="decimal" placeholder="${fmtH(h)}"></label>
      <label class="f"><span>Ώρα έναρξης</span><input type="time" name="t0" value="${esc(startHM(time))}"></label></div>
    <div class="small muted" data-valtxt></div>
    <label class="row small" style="gap:8px;margin:10px 2px"><input type="checkbox" name="onl" style="width:auto" ${L.online(stu, d) ? 'checked' : ''}> 💻 Διαδικτυακό</label>
    ${(() => { const on = L.notes(stu).filter((n) => n.d === d || (n.imp && !n.done && n.d < d)); return on.length ? `<div class="note small" style="margin:8px 0">${on.map((n) => `<div class="row" style="margin:3px 0"><span class="grow">${n.imp ? (n.done ? '✓ ' : '📌 ') : '📝 '}${esc(n.text)}${n.d !== d ? ` <span class="muted">(${dShort(n.d)})</span>` : ''}</span>${n.imp && !n.done ? `<button type="button" class="btn sm" data-ndone="${esc(n.id)}" style="width:auto">✓</button>` : ''}</div>`).join('')}</div>` : ''; })()}
    ${(() => { const p = L.notes(stu).filter((n) => !n.imp && n.d < d); return p.length ? `<div class="note small" style="margin:8px 0">${p.filter((n) => n.d === p[0].d).map((n) => `<div style="margin:3px 0">📝 <span class="muted">${dShort(n.d)}:</span> ${esc(n.text)}</div>`).join('')}</div>` : ''; })()}
    <label class="f"><span>📌 Για την επόμενη φορά</span><input name="nimp"></label>
    <label class="f"><span>📝 Σημείωση μαθήματος</span><input name="nnote"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>
    ${l?.ov && sched ? '<button class="btn" data-reset>Όπως το πρόγραμμα</button>' : ''}
    ${l?.h > 0 && sched ? '<button class="btn" data-move>↔ Μεταφορά σε άλλη μέρα (μόνο αυτό)</button>' : ''}
    ${l?.h > 0 && !sched && !l.mv && moveCands(stu, d).length ? '<button class="btn" data-isMove>↔ Έγινε αντί για μάθημα του προγράμματος</button>' : ''}
    ${slot ? '<button class="btn" data-slotfrom>↻ Άλλη μέρα / ώρα από εδώ και πέρα</button><button class="btn" data-sdel style="color:var(--red)">🗑 Διαγραφή</button>' : ''}
    ${l?.ov && !sched ? '<button class="btn" data-dellesson style="color:var(--red)">🗑 Διαγραφή μαθήματος</button>' : ''}
    ${location.hash.startsWith('#/lessons/s/') ? '' : `<button class="btn" data-card>Καρτέλα ${esc(L.label(st))} ›</button>`}
    <button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-card]')?.addEventListener('click', () => { close(); ui.go(`#/lessons/s/${stu}`); });
    const val = () => { el.querySelector("[data-valtxt]").textContent = h ? `Αξία: ${eur(L.valueOf(st, d, h))}` : 'Δεν χρεώνεται'; };
    val();
    bindSeg(el, (n, v) => { h = Number(v); el.querySelector('[name=hx]').value = ''; val(); });
    el.querySelector('[name=hx]').addEventListener('input', (e) => { const x = parseAmount(e.target.value.replace(/(\d+):(\d+)/, '$1+$2/60'), true); if (x != null) { h = x; el.querySelectorAll('[data-seg] button').forEach((b) => b.classList.remove('on')); val(); } });
    el.querySelector('[data-no]').onclick = close;
    el.querySelectorAll('[data-ndone]').forEach((b) => b.addEventListener('click', async () => { await store.put(L.LSP, b.dataset.ndone, { done: 1 }); b.closest('.row').firstElementChild.textContent = '✓ ' + b.closest('.row').firstElementChild.textContent.replace(/^📌 /, ''); b.remove(); }));
    const saveNotes = async () => {
      const imp = el.querySelector('[name=nimp]').value.trim(), nt = el.querySelector('[name=nnote]').value.trim();
      if (imp) await store.put(L.LSP, null, { type: 'lnote', stu, d, text: imp, imp: 1, done: null });
      if (nt) await store.put(L.LSP, null, { type: 'lnote', stu, d, text: nt, imp: null });
    };
    el.querySelector('[data-dellesson]')?.addEventListener('click', async () => { await tr(stu, () => store.del(L.LSP, l.ov)); close(); ui.toast('Το μάθημα σβήστηκε ✓'); });
    el.querySelector('[data-reset]')?.addEventListener('click', async () => { await tr(stu, () => store.del(L.LSP, l.ov, { quiet: true })); close(); ui.toast('Όπως το πρόγραμμα ✓'); });
    el.querySelector('[data-slotfrom]')?.addEventListener('click', () => { close(); slotSheet(ui, stu, slot, d); });
    el.querySelector('[data-ismove]')?.addEventListener('click', () => { close(); setTimeout(() => moveAsk(ui, stu, d, l.h), 0); });
    el.querySelector('[data-move]')?.addEventListener('click', () => { close(); setTimeout(() => {
      sheet(`<div class="mid">Μεταφορά μαθήματος</div><div class="small muted" style="margin:4px 0 10px">${esc(L.label(st))} · από ${dShort(d)} — τα επόμενα μένουν όπως είναι</div>
        <div class="grid2"><label class="f"><span>Νέα μέρα</span><input type="date" name="nd" value="${today()}"></label><label class="f"><span>Ώρα έναρξης</span><input type="time" name="nt" value="${esc(startHM(l.time))}"></label></div>
        <button class="btn primary" data-ok>Μεταφορά</button><button class="btn ghost" data-no>Άκυρο</button>`, (e2, c2) => {
        e2.querySelector('[data-no]').onclick = c2;
        e2.querySelector('[data-ok]').onclick = async () => { const nd = e2.querySelector('[name=nd]').value; if (!nd || nd === d) { ui.toast('Διάλεξε άλλη μέρα'); return; } await doMove(stu, d, nd, l.h, spanOf(e2.querySelector('[name=nt]').value, l.h) || ''); c2(); ui.toast(`Μεταφέρθηκε στις ${dShort(nd)} ✓`); };
      });
    }, 0); });
    el.querySelector('[data-sdel]')?.addEventListener('click', async () => {
      const ans = await askScope('Διαγραφή', `${esc(L.label(st))} · ${dShort(d)} ${d.slice(0, 4)}`, { del: true });
      if (!ans) return;
      await tr(stu, () => store.batch(async () => {
        if (ans === 'one') await store.put(L.LSP, `lx:${stu}:${d}`, { type: 'lx', stu, d, h: 0, time: null });
        else { if (l?.ov) await store.del(L.LSP, l.ov); if (ans === 'fwd') await slotFrom(slot, d, null); else await slotAll(slot, null); }
      }, `Μάθημα ${L.label(st)} · ${dShort(d)}${ans === 'one' ? '' : ans === 'fwd' ? ' και τα επόμενα' : ' (όλα)'}`));
      close(); ui.toast(ans === 'one' ? 'Διαγράφηκε ✓' : ans === 'fwd' ? 'Διαγράφηκε από εδώ και πέρα ✓' : 'Διαγράφηκε ✓');
    });
    el.querySelector('[data-ok]').onclick = async () => {
      await saveNotes();
      const onl = el.querySelector('[name=onl]').checked;
      if (onl !== L.online(stu, d)) { if (onl) await store.put(L.LSP, `lo:${stu}:${d}`, { type: 'lonl', stu, d, on: 1 }); else await store.del(L.LSP, `lo:${stu}:${d}`, { quiet: true }); }
      const t0 = el.querySelector('[name=t0]').value;
      time = !t0 ? '' : t0 === startHM(l?.time) && Math.abs(h - cur) < 1e-9 ? (l?.time || '') : spanOf(t0, h) || '';     // ίδια έναρξη και ώρες → όπως ήταν· αλλιώς το τέλος ακολουθεί
      const id = `lx:${stu}:${d}`;
      const same = Math.abs(h - sched) < 1e-9 && (time === (l?.time || '') || !l?.ov);
      const onlyThis = async () => {
        if (same && sched) { if (l?.ov) await tr(stu, () => store.del(L.LSP, l.ov, { quiet: true })); }
        else if (!sched && !h) { if (l?.ov) await tr(stu, () => store.del(L.LSP, l.ov)); close(); ui.toast('Το μάθημα σβήστηκε ✓'); return; }   // extra lesson that did not happen → gone
        else await tr(stu, () => store.put(L.LSP, id, { type: 'lx', stu, d, h: Math.round(h * 1e6) / 1e6, time: time || null }));
        close(); ui.toast(h ? 'Αποθηκεύτηκε ✓' : 'Σημειώθηκε ότι δεν έγινε');
      };
      const timeCh = time !== (l?.time || '');
      if (!slot || (same && !timeCh) || (Math.abs(h - sched) < 1e-9 && !timeCh)) return onlyThis();
      // a lesson of the weekly schedule changed: like Monefy — only this, this and the next ones, all
      const ans = await askScope('Αποθήκευση αλλαγής', `${esc(L.label(st))} · ${dShort(d)} ${d.slice(0, 4)}`);
      if (!ans) return;
      if (ans === 'one') return onlyThis();
      const set = h ? { h: Math.round(h * 1e6) / 1e6, time: spanOf(time || slot.time, h) } : null;
      await tr(stu, async () => { if (l?.ov) await store.del(L.LSP, l.ov, { quiet: true }); if (ans === 'fwd') await slotFrom(slot, d, set); else await slotAll(slot, set); });
      close(); ui.toast(!h ? 'Σταμάτησε ✓ — τα προηγούμενα μένουν' : ans === 'fwd' ? 'Άλλαξε από εδώ και πέρα ✓' : 'Άλλαξε σε όλα ✓');
    };
  });
}

/** add a lesson outside the schedule */
export function addLessonSheet(ui, stu0 = null, d0 = today()) {
  const list = L.students().filter((s) => L.isActive(s, d0)), rest = L.students().filter((s) => !list.includes(s));      // περιστασιακοί που έχουν καιρό να κάνουν μάθημα: στο «+ άλλοι»
  let stu = stu0 || list[0]?.id || rest[0]?.id, d = d0;
  if (!stu) { ui.toast('Πρόσθεσε πρώτα μαθητή'); return; }
  sheet(`<div class="mid">Νέο μάθημα${stu0 ? ' · ' + esc(L.label(L.student(stu0))) : ''}</div><div class="small muted" style="margin-bottom:10px">έκτακτο ή μεταφορά (τα κανονικά μπαίνουν μόνα τους από το πρόγραμμα)</div>
    ${stu0 ? '' : studentChips(list.length ? list : rest, stu) + moreChips(list.length ? rest : [])}
    <div class="grid2" style="margin-top:12px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${d}"></label>
    <label class="f"><span>Ώρες</span><input name="h" inputmode="decimal" value="${fmtH(L.student(stu)?.dur || 1)}"></label></div>
    <label class="f"><span>Ώρα έναρξης</span><input type="time" name="t0"></label>
    <button class="btn primary" data-ok>Προσθήκη</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    bindChips(el, 'stu', (id) => { stu = id; el.querySelector('[name=h]').value = fmtH(L.student(id).dur || 1); });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      d = el.querySelector('[name=d]').value; const h = parseAmount(el.querySelector('[name=h]').value.replace(/(\d+):(\d+)/, '$1+$2/60'), true);
      if (!d || !h) { ui.toast('Ημερομηνία και ώρες'); return; }
      const t0 = el.querySelector('[name=t0]').value; if (!t0) { ui.toast('Βάλε και ώρα έναρξης'); return; }
      const ex = L.lessons({ stu, from: d, to: d, all: true })[0];
      const more = ex && ex.h > 0, nt = spanOf(t0, h);
      await tr(stu, () => store.put(L.LSP, `lx:${stu}:${d}`, { type: 'lx', stu, d, h: Math.round(((more ? ex.h : 0) + h) * 1e6) / 1e6, time: more ? L.joinTimes(ex.time, nt) : nt }));
      close(); ui.toast('Προστέθηκε ✓');
      if (!(ex && ex.sched)) setTimeout(() => moveAsk(ui, stu, d, h), 300);
    };
  });
}

/** payment of a student = income «Ιδιαίτερα» in the personal ledger */
const addMonthsU = (s, n) => { const [y, m] = s.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
/** the month a payment concerns → stored date (last day of an earlier month / first day of a later one), null when it is the payment month */
const mdOf = (mm, d) => { if (!mm || mm === d.slice(0, 7)) return null; if (mm < d.slice(0, 7)) { const [y, m] = mm.split('-').map(Number); return `${mm}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; } return `${mm}-01`; };
export function paySheet(ui, stu0 = null, tx = null) {
  const list = L.students().filter((s) => L.isActive(s) || L.balance(s.id) > 0.005 || s.id === stu0 || s.id === tx?.stu);      // και όποιος σταμάτησε αλλά χρωστάει
  let stu = stu0 || tx?.stu || list[0]?.id;
  if (!stu) { ui.toast('Πρόσθεσε πρώτα μαθητή'); return; }
  const suggest = (id) => { const b = L.balance(id); return b > 0.005 ? b : L.priceAt(L.student(id)).price || ''; };
  sheet(`<div class="mid">${tx ? 'Πληρωμή' : 'Νέα πληρωμή'}</div>
    <div style="margin:10px 0">${studentChips(list, stu)}</div>
    <input class="amount" name="a" inputmode="decimal" value="${esc(tx ? tx.a : String(suggest(stu)).replace('.', ','))}">
    <div class="small muted center" data-bal style="margin:6px 0 10px"></div>
    <div class="grid2"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${tx ? tx.d : today()}"></label>
    <label class="f"><span>Σημείωση</span><input name="note" value="${esc(tx?.note || '')}"></label></div>
    <label class="f"><span>Αφορά μήνα</span><select name="mm"></select></label>
    <label class="f"><span>📌 Για την επόμενη φορά</span><input name="nimp"></label>
    <label class="f"><span>📝 Σημείωση μαθητή</span><input name="nnote"></label>
    <button class="btn primary" data-ok>${tx ? 'Αποθήκευση' : 'Καταχώριση'}</button>
    ${tx ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const inp = el.querySelector('[name=a]');
    const showBal = () => {
      const a = parseAmount(inp.value) || 0; const b = L.balance(stu) + (tx && tx.stu === stu ? tx.a : 0) - a;
      el.querySelector('[data-bal]').textContent = `Υπόλοιπο μετά: ${Math.abs(b) < 0.005 ? 'εξοφλημένος ✓' : b > 0 ? 'χρωστάει ' + eur(b) : 'προπληρωμένα ' + eur(-b)}`;
    };
    showBal(); inp.addEventListener('input', showBal);
    const D = el.querySelector('[name=d]'), MM = el.querySelector('[name=mm]'); let mmTouched = !!tx?.md;
    const fillMM = () => { const base = D.value || today(); const cur = MM.value || (tx?.md || base).slice(0, 7);
      const opts = [-3, -2, -1, 0, 1].map((n) => addMonthsU(`${base.slice(0, 7)}-01`, n).slice(0, 7)); if (!opts.includes(cur)) opts.unshift(cur);
      const sel = mmTouched ? cur : base.slice(0, 7);
      MM.innerHTML = opts.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</option>`).join(''); };
    fillMM(); D.addEventListener('change', fillMM); MM.addEventListener('change', () => { mmTouched = true; });
    const STEMS = ['ιανουαρ', 'φεβρουαρ', 'μαρτ', 'απριλ', 'μαι', 'ιουν', 'ιουλ', 'αυγουστ', 'σεπτεμβρ', 'οκτωβρ', 'νοεμβρ', 'δεκεμβρ'];
    el.querySelector('[name=note]').addEventListener('input', (e) => {      // «εξόφληση Οκτωβρίου» → Οκτώβριος
      const t = norm(e.target.value); const i = STEMS.findIndex((x) => new RegExp(`(^|[^a-zα-ω])${x}`).test(t)); if (i < 0) return;
      const base = D.value || today(); let y = Number(base.slice(0, 4)); let m = `${y}-${String(i + 1).padStart(2, '0')}`; if (m > addMonthsU(`${base.slice(0, 7)}-01`, 1).slice(0, 7)) m = `${y - 1}${m.slice(4)}`;
      mmTouched = true; if (![...MM.options].some((o) => o.value === m)) MM.insertAdjacentHTML('afterbegin', `<option value="${m}">${MONTHS[i]} ${m.slice(0, 4)}</option>`); MM.value = m;
    });
    bindChips(el, 'stu', (id) => { stu = id; if (!tx) inp.value = String(suggest(id)).replace('.', ','); showBal(); });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await ui.confirm('Διαγραφή της πληρωμής;', 'Διαγραφή'))) return; await store.del(L.LSP, tx.id); close(); ui.toast('Διαγράφηκε'); });
    el.querySelector('[data-ok]').onclick = async () => {
      const a = parseAmount(inp.value); if (!a) { ui.toast('Γράψε ποσό'); return; }
      const st = L.student(stu); const dd0 = el.querySelector('[name=d]').value || today();
      const ex = L.samePay(stu, a, dd0, tx?.id);
      if (ex && !(await ui.confirm(`Υπάρχει ήδη πληρωμή ${eur(a)} από ${esc(L.label(st))} στις ${dShort(dd0)}. Να μπει και δεύτερη;`, 'Ναι, και δεύτερη', false))) return;
      if (ex) await store.put(ex._sp || L.LSP, ex.id, { dupok: 1 });
      await store.put(L.LSP, tx?.id || null, { type: 'tx', kind: 'Έσοδο', cat: 'Ιδιαίτερα', payer: PA, for: '', a, d: el.querySelector('[name=d]').value || today(),
        desc: st.full || st.name, stu, dupok: ex ? 1 : (tx?.dupok || null), note: el.querySelector('[name=note]').value.trim() || null, md: mdOf(MM.value, el.querySelector('[name=d]').value || today()) });
      const dd = el.querySelector('[name=d]').value || today(); const imp = el.querySelector('[name=nimp]').value.trim(), nt = el.querySelector('[name=nnote]').value.trim();
      if (imp) await store.put(L.LSP, null, { type: 'lnote', stu, d: dd, text: imp, imp: 1, done: null });
      if (nt) await store.put(L.LSP, null, { type: 'lnote', stu, d: dd, text: nt, imp: null });
      close(); ui.toast('Πληρωμή καταχωρίστηκε ✓');
    };
  });
}

/** «17:00» or «17:00–18:00» with new hours → «17:00–18:30» (anything else is kept as written) */
/** «16:30–17:30» → «16:30» (για το ρολόι) */
export const startHM = (t) => { const m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
export function spanOf(time, h) {
  const m = String(time || '').match(/^\s*(\d{1,2})[:.](\d{2})/); if (!m || !h) return time || null;
  const a = Number(m[1]) * 60 + Number(m[2]), b = a + Math.round(h * 60);
  return `${pad(Math.floor(a / 60))}:${m[2]}–${pad(Math.floor(b / 60) % 24)}:${pad(b % 60)}`;
}
/** change a weekly slot from day d on (set = new fields) or stop it from d (set = null); the lessons before d stay as they were */
export async function slotFrom(slot, d, set) {
  const base = { type: 'sched', stu: slot.stu, wd: slot.wd, h: slot.h, time: slot.time || null, nw: slot.nw || null, to: slot.to || null };
  const ops = slotChain(slot).filter((p) => p.id !== slot.id && p.from > d).map((p) => (set ? { id: p.id, set } : { id: p.id, del: true }));   // the later parts follow
  if (slot.from >= d) ops.push(set ? { id: slot.id, set } : { id: slot.id, del: true });
  else { ops.push({ id: slot.id, set: { to: addDays(d, -1) } }); if (set) ops.push({ id: null, set: { ...base, from: d, ...set } }); }
  return store.putMany(L.LSP, ops);
}
/** the parts of one weekly lesson (each change «from a day on» makes a new part that starts the day after the previous one ends) */
export function slotChain(slot) {
  const all = L.slots(slot.stu); const out = [slot]; let a = slot, b = slot;
  for (let i = 0; i < 50; i++) { const p = all.find((x) => !out.includes(x) && x.to && addDays(x.to, 1) === a.from); if (!p) break; out.push(p); a = p; }
  for (let i = 0; i < 50; i++) { if (!b.to) break; const n = all.find((x) => !out.includes(x) && x.from === addDays(b.to, 1)); if (!n) break; out.push(n); b = n; }
  return out;
}
/** all the times of one weekly lesson, also the past (set = null deletes them) */
export async function slotAll(slot, set) { return store.putMany(L.LSP, slotChain(slot).map((p) => (set ? { id: p.id, set } : { id: p.id, del: true }))); }
/** weekly slot of a student: a new one, or a change asked like Monefy (from the next lesson on / all); a finished one is corrected as it is */
export function slotSheet(ui, stu, slot = null, from0 = null) {
  const st = L.student(stu); const t = today();
  const Y = L.yearOf(t);
  let wd = slot?.wd || 1;
  const ended = slot && slot.to && slot.to < t && !from0;
  const started = slot && !ended && slot.from < (from0 || t);
  const next = started ? (from0 || L.lessons({ stu, from: t, to: addDays(t, 120), all: true }).find((x) => x.slot === slot.id && !L.started(x))?.d || addDays(t, 1)) : null;
  sheet(`<div class="mid">${slot ? (ended ? 'Διόρθωση προγράμματος' : 'Αλλαγή προγράμματος') : 'Νέα ημέρα στο πρόγραμμα'} · ${esc(L.label(st))}</div>
    <label class="f" style="margin-top:10px"><span>Ημέρα</span>${segBtns('wd', DSHORT.map((n, i) => [i + 1, n]), wd)}</label>
    <div class="grid2"><label class="f"><span>Ώρες</span><input name="h" inputmode="decimal" value="${fmtH(slot?.h || st.dur || 1)}"></label>
    <label class="f"><span>Ώρα έναρξης</span><input type="time" name="time" value="${esc(startHM(slot?.time))}"></label></div>
    <div class="small muted" data-tend style="margin:-6px 2px 8px"></div>
    ${started ? '' : `<div class="grid2"><label class="f"><span>Πρώτο μάθημα</span><input type="date" name="from" value="${slot?.from || (t < L.winter(Y) ? L.winter(Y) : t)}"></label>
      ${ended ? `<label class="f"><span>Τελευταίο μάθημα</span><input type="date" name="to" value="${slot.to}"></label>` : '<div></div>'}</div>`}
    <div class="small muted" style="margin:-4px 2px 10px">Τα μαθήματα μπαίνουν ως το τέλος της χρονιάς (${dFull(L.yEnd(Y))}) ή ως το «Τελευταίο μάθημα» του μαθητή.</div>
    <button class="btn primary" data-ok>Αποθήκευση</button>
    ${slot ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}
    <button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    bindSeg(el, (n, v) => { wd = Number(v); });
    el.querySelector('[data-no]').onclick = close;
    const q = (n) => el.querySelector(`[name=${n}]`);
    const sub = esc(L.label(st)); const prog = { one: '', fwd: `Από το επόμενο (${next ? dShort(next) : ''}) και πέρα` };
    const hOf = () => parseAmount(q('h').value.replace(/(\d+):(\d+)/, '$1+$2/60'), true);
    const vals = () => ({ wd, h: hOf(), time: q('time').value ? spanOf(q('time').value, hOf()) : null });
    const tend = () => { const x = q('time').value && spanOf(q('time').value, hOf()); el.querySelector('[data-tend]').textContent = x ? `Μάθημα ${x}` : ''; };
    q('time').addEventListener('input', tend); q('h').addEventListener('input', tend); tend();
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      const ans = started ? await askScope('Διαγραφή', sub, { ...prog, del: true })
        : (await ui.confirm('Θα σβηστούν και τα μαθήματα αυτής της γραμμής. Διαγραφή;', 'Διαγραφή')) && 'all';
      if (!ans) return;
      await tr(stu, () => store.batch(async () => { if (ans === 'fwd') await slotFrom(slot, next, null); else if (started) await slotAll(slot, null); else await store.del(L.LSP, slot.id); },
        `Πρόγραμμα ${L.label(st)}${ans === 'fwd' && next ? ` · από ${dShort(next)}` : ''}`));
      close(); ui.toast('Αποθηκεύτηκε ✓');
    });
    el.querySelector('[data-ok]').onclick = async () => {
      const v = vals(); if (!v.h) { ui.toast('Γράψε ώρες'); return; }
      if (slot && (v.time || '') === (slot.time || '') && Math.abs(v.h - slot.h) > 1e-9) v.time = spanOf(v.time, v.h);    // other hours, same start → the end follows
      if (!slot) { const from = q('from').value || t; await tr(stu, () => store.put(L.LSP, null, { type: 'sched', stu, ...v, from, to: L.yEnd(L.yearOf(from)) })); }
      else if (started) {
        const ch = v.wd !== slot.wd || Math.abs(v.h - slot.h) > 1e-9 || (v.time || '') !== (slot.time || '');
        if (!ch) { close(); return; }
        const ans = await askScope('Αποθήκευση αλλαγής', sub, prog);
        if (!ans) return;
        await tr(stu, () => (ans === 'fwd' ? slotFrom(slot, next, v) : slotAll(slot, v)));
      } else {
        const to = ended ? q('to').value || slot.to : slot.to;
        const from = q('from').value || slot.from; if (to && to < from) { ui.toast('Το «τελευταίο» είναι πριν από το «πρώτο»'); return; }
        await tr(stu, () => store.put(L.LSP, slot.id, { ...v, from, to }));
      }
      close(); ui.toast('Το πρόγραμμα αποθηκεύτηκε ✓');
    };
  });
}
export { dFull };

/** open «για την επόμενη φορά» notes, soonest lesson first (home and lessons home) */
export function notesCard() {
  const t = today(); const l = L.openNotes().filter((n) => L.noteShow(n) <= t);     // shown from the day before the next lesson (or the day set)
  if (!l.length) return '';
  const rows = l.map((n) => { const nx = L.nextLessonFrom(n.stu, n.d < t ? t : addDays(n.d, 1)); return { n, nx: nx?.d || '9999' }; }).sort((a, b) => (a.nx < b.nx ? -1 : 1));
  return `<div class="card" style="border-left:4px solid #e0a030"><b>📌 Για τα μαθήματα</b>
    ${rows.map(({ n, nx }) => `<div class="row small" style="margin-top:6px"><span class="grow" data-go="#/lessons/s/${esc(n.stu)}" style="cursor:pointer"><b>${esc(L.label(L.student(n.stu)))}</b>${nx === t ? ' <span class="neg">· σήμερα</span>' : nx !== '9999' ? ` · ${dShort(nx)}` : ''}: ${esc(n.text)}</span><button class="btn sm" data-ndone="${esc(n.id)}" style="width:auto">✓</button></div>`).join('')}</div>`;
}
export function bindNotes(root, ui) {
  root.querySelectorAll('[data-ndone]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); await store.put(L.LSP, b.dataset.ndone, { done: 1 }); ui.render(); }));
}
/** add / edit a note on the student's card */
export function noteSheet(ui, stu, n = null) {
  sheet(`<div class="mid">${n ? 'Σημείωση' : 'Νέα σημείωση'} · ${esc(L.label(L.student(stu)))}</div>
    <label class="f" style="margin-top:10px"><span>Κείμενο</span><input name="text" value="${esc(n?.text || '')}"></label>
    <div class="grid2"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(n?.d || today())}"></label>
    <label class="row small" style="margin-top:22px"><input type="checkbox" name="imp" style="width:auto" ${n?.imp || !n ? 'checked' : ''}> <span>📌 Θύμισέ το την επόμενη φορά</span></label></div>
    <label class="f" data-showf><span>Να εμφανιστεί στην αρχική από</span><input type="date" name="show" value="${esc(n?.show || '')}"></label>
    <div class="small muted" style="margin:-6px 2px 10px" data-showhint></div>
    <button class="btn primary" data-ok>Αποθήκευση</button>${n ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    const hint = () => {                                   // empty = the day before the next lesson
      const imp = el.querySelector('[name=imp]').checked; el.querySelector('[data-showf]').hidden = !imp; el.querySelector('[data-showhint]').hidden = !imp;
      const def = L.noteShow({ stu, d: el.querySelector('[name=d]').value || today() });
      el.querySelector('[data-showhint]').textContent = el.querySelector('[name=show]').value ? '' : `Κενό = την προηγούμενη μέρα του επόμενου μαθήματος (${dFull(def)}).`;
    };
    ['imp', 'd', 'show'].forEach((k) => el.querySelector(`[name=${k}]`).addEventListener('change', hint)); hint();
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.del(n._sp, n.id); close(); });
    el.querySelector('[data-ok]').onclick = async () => {
      const text = el.querySelector('[name=text]').value.trim(); if (!text) return;
      const imp = el.querySelector('[name=imp]').checked;
      await store.put(L.LSP, n?.id || null, { type: 'lnote', stu, d: el.querySelector('[name=d]').value || today(), text, imp: imp ? 1 : null, done: imp && n?.done ? n.done : null, show: imp ? el.querySelector('[name=show]').value || null : null }); close();
    };
  });
}

// ---- Google Calendar suggestions (Μαθήματα home)
import * as GC from '../../gcal.js';
import * as NV from '../../native.js';
/** εικονίδιο ημερολογίου με τη σημερινή ημερομηνία */
export const calIcon = () => { const d = new Date(); return `<span style="display:inline-flex;flex-direction:column;width:22px;flex:none;border-radius:4px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.15)"><i style="background:#e05a4f;color:#fff;font:700 6px/8px system-ui;font-style:normal;text-align:center;letter-spacing:.3px">${['ΙΑΝ', 'ΦΕΒ', 'ΜΑΡ', 'ΑΠΡ', 'ΜΑΪ', 'ΙΟΥΝ', 'ΙΟΥΛ', 'ΑΥΓ', 'ΣΕΠ', 'ΟΚΤ', 'ΝΟΕ', 'ΔΕΚ'][d.getMonth()]}</i><i style="color:#222;font:700 12px/14px system-ui;font-style:normal;text-align:center">${d.getDate()}</i></span>`; };
let gcRes = null, gcAt = 0, gcErr = '', gcBusy = false, gcAuto = [];     // gcAuto: όσα πέρασαν μόνα τους (ώρα, ημέρα, διάρκεια)
/** τι έγινε το νέο μάθημα: του προγράμματος (σε διακοπές), μεταφορά ή έκτακτο */
const gcKind = (x) => { const l = L.lessons({ stu: x.stu, from: x.d, to: x.d })[0]; return !l ? 'έκτακτο' : l.mv ? `μεταφορά από ${dShort(l.mv)}` : l.sched ? 'κανονικό (πρόγραμμα)' : 'έκτακτο'; };
const undoable = () => gcAuto.filter((x) => (x.kind === 'gone' || x.kind === 'add') && !x.undone);
const KIND_TXT = { time: 'άλλη ώρα / διάρκεια', add: 'μάθημα που δεν υπάρχει στην εφαρμογή', gone: 'δεν είναι στο ημερολόγιο', move: 'μεταφορά' };
export function gcalCard() {
  if (!GC.connected()) return '';
  const nearC = GC.near.length ? `<div class="card" style="border-left:4px solid #e0a030"><b>📅 Λάθος όνομα στο ημερολόγιο;</b>${GC.near.map((x, i) => `<div class="row small" style="margin-top:6px;gap:6px"><span class="grow">«${esc(x.t)}» · ${dShort(x.d)} ${esc(x.time)}${x.n > 1 ? ` (και άλλα ${x.n - 1})` : ''}<br><span class="muted">μοιάζει με ${esc(L.label(L.student(x.stu)))}, δεν μετράει για μάθημα</span></span><button class="btn sm ghost" data-gnear="${i}" style="width:auto" title="Δεν είναι μαθητής">✕</button></div>`).join('')}</div>` : '';
  return nearC + gcalCard0();
}
/** «Όνομα · 🗓 Τρίτη 17:15–18:45 κάθε εβδομάδα» */
const planLine = (x) => `<div class="muted" style="padding:2px 0 2px 8px">🗓 ${esc(L.label(L.student(x.stu)))} · πρόγραμμα ${L.DAYNAMES[x.wd - 1]} ${x.kind === 'stop' ? `${esc(x.was.time)} → ως ${dShort(x.c)}` : `<b>${esc(x.time)}</b>${x.nw ? ` ${L.everyTxt(x)},` : ''} από ${dShort(x.c)}${x.was?.time && x.was.time !== x.time ? ` (ήταν ${esc(x.was.time)})` : ''}`}</div>`;
function gcalCard0() {
  if (GC.viaScript() && !gcErr && !(gcRes && gcRes.length) && !undoable().length && !gcAuto.some((x) => x.plan)) return '';      // μόνος του σε κάθε άνοιγμα: η κάρτα όταν κάτι ρωτάει ή μπήκε/ακυρώθηκε μόνο του (για ↶)
  if (NV.isApp && !GC.viaScript()) return `<a class="card" href="#/settings" style="display:block;text-decoration:none;color:inherit"><div class="row" style="gap:8px">${calIcon()}<b class="grow">Συγχρονισμός από ημερολόγιο</b><span class="muted">›</span></div>
    <div class="small muted" style="margin-top:6px">Στην εφαρμογή Android ο έλεγχος γίνεται μέσω του script: βάλε το «Κλειδί» στις Ρυθμίσεις → Υπενθυμίσεις με email.</div></a>`;
  const head = `<div class="row" style="flex-wrap:nowrap"><b class="grow" style="display:flex;align-items:center;gap:8px;min-width:0">${calIcon()}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Συγχρονισμός από ημερολόγιο</span></b><button class="btn sm ghost" data-gcheck title="Έλεγχος" style="flex:none;width:auto;font-size:18px;padding:4px 10px" ${gcBusy ? 'disabled' : ''}><span style="display:inline-block;${gcBusy ? 'animation:spin 1s linear infinite' : ''}">🔄</span></button></div>`;
  if (gcErr) return `<div class="card">${head}<div class="small neg" style="margin-top:6px">${esc(gcErr)}</div></div>`;
  const autoTxt = gcAuto.length ? `<details class="small" style="margin-top:6px" ${gcAuto.some((x) => x.plan || (x.kind === 'gone' && !x.undone)) ? 'open' : ''}><summary class="pos" style="cursor:pointer">✓ ${gcAuto.length} ${gcAuto.length === 1 ? 'αλλαγή πέρασε' : 'αλλαγές πέρασαν'} από το ημερολόγιο</summary>
    ${gcAuto.map((x, i) => x.plan ? planLine(x) : x.kind === 'add' ? `<div class="muted row" style="padding:2px 0 2px 8px;gap:6px"><span class="grow">${esc(L.label(L.student(x.stu)))} · ${dShort(x.d)} ${esc(x.time)} → ${x.lbl ||= gcKind(x)}</span>${x.undone ? '<span>↶ ✓</span>' : `<button class="btn sm ghost" data-gundo="${i}" style="width:auto;padding:2px 8px">↶</button>`}</div>` : x.kind === 'gone' ? `<div class="muted row" style="padding:2px 0 2px 8px;gap:6px"><span class="grow">${esc(L.label(L.student(x.stu)))} · ${dShort(x.d)}${x.was.time ? ' ' + esc(x.was.time) : ''} → ${x.d >= today() ? 'ακυρώθηκε' : 'δεν έγινε'}</span>${x.undone ? '<span>↶ ✓</span>' : `<button class="btn sm ghost" data-gundo="${i}" style="width:auto;padding:2px 8px">↶</button>`}</div>` : `<div class="muted" style="padding:2px 0 2px 8px">${esc(L.label(L.student(x.stu)))} · ${x.kind === 'move' ? `μεταφορά ${dShort(x.from)} → ${dShort(x.d)} ${esc(x.time)}` : `${dShort(x.d)} · ${x.was && Math.abs(x.was.h - x.h) > 0.01 ? `${hoursTxt(x.was.h)} → <b>${hoursTxt(x.h)}</b> · ` : ''}${esc(x.time)}`}</div>`).join('')}${undoable().length > 2 ? '<button class="btn sm ghost" data-gundoall style="width:auto;margin-top:6px">↶ Όλα</button>' : ''}</details>` : '';
  if (!gcRes) return `<div class="card">${head}${autoTxt}</div>`;
  if (!gcRes.length) return `<div class="card">${head}${autoTxt || '<div class="small pos" style="margin-top:4px">✓ Όλα ίδια με το ημερολόγιο</div>'}</div>`;
  return `<div class="card" style="border-left:4px solid #4285f4">${head}
    ${gcRes.map((x, i) => `<div class="row small" style="margin-top:8px;gap:6px"><span class="grow"><b>${esc(L.label(L.student(x.stu)))}</b>${x.kind === 'move' ? '' : ' · ' + dShort(x.d)}<br><span class="muted">${KIND_TXT[x.kind]}:</span> ${x.kind === 'move' ? `↔ από ${dShort(x.from)} → <b>${dShort(x.d)} ${esc(x.time)}</b>` : x.kind === 'gone' ? `ήταν ${hoursTxt(x.was.h)}${x.was.time ? ' ' + esc(x.was.time) : ''} → ${x.d >= today() ? 'ακυρώνεται' : 'δεν έγινε'}` : `${x.was ? `${hoursTxt(x.was.h)}${x.was.time ? ' ' + esc(x.was.time) : ''} → ` : ''}<b>${hoursTxt(x.h)} ${esc(x.time)}</b>`}</span>
      <button class="btn sm primary" data-gok="${i}" style="width:auto">✓</button><button class="btn sm ghost" data-gno="${i}" style="width:auto">✕</button></div>`).join('')}
    ${gcRes.length > 1 ? '<button class="btn sm" data-gall style="margin-top:10px">✓ Όλα</button>' : ''}${autoTxt}
</div>`;
}
/** έλεγχος ημερολογίου: ώρα/ημέρα/διάρκεια, νέο και χαμένο/ακυρωμένο μάθημα περνάνε όλα μόνα τους (νέο/ακυρωμένο με ↶, πολλά μαζί «↶ Όλα») */
export async function gcalRun(ui, interactive = false) {
  if (gcBusy) return null; let res = null; gcBusy = true; gcErr = ''; gcAt = Date.now(); ui.refresh?.();     // gcAt από την αρχή: ένα λάθος δεν ξαναρωτάει αμέσως σε κάθε render
  try {
    if (NV.isApp && !GC.viaScript()) throw new Error('βάλε το «Κλειδί» του script στις Ρυθμίσεις → Υπενθυμίσεις με email');
    if (!GC.viaScript() && !GC.hasToken()) { if (!interactive) throw new Error('Πάτα «Έλεγχος» για σύνδεση με Google'); await GC.signIn(); }
    let werr = null; try { await GC.push(); } catch (e) { werr = e; }        // πρώτα οι δικές σου αλλαγές προς το ημερολόγιο, μετά ό,τι άλλαξε εκεί
    let all = await GC.check(), plans = [], perr = null;
    // πρώτα το πρόγραμμα (όταν κάτι άλλαξε στο ημερολόγιο, αλλιώς κάθε 6 ώρες), μετά ό,τι διαφέρει σε μία μόνο μέρα
    if (all.length || interactive || GC.planDue()) { try { plans = await GC.syncPlan(); } catch (e) { perr = e; } if (plans.length) all = await GC.check(); }
    // όλα περνάνε μόνα τους (3.037: και τα νέα μαθήματα), με ↶ για νέο και ακυρωμένο — αν το σβήσει ή το κάνει «❌» στο ημερολόγιο, ακυρώνεται μόνο του
    // «ας τα κάνει όλα μόνο του, το ημερολόγιο είναι απόλυτα ενημερωμένο» — καμία ερώτηση· για πολλά μαζί υπάρχει «↶ Όλα»
    const auto = [];
    for (const x of all) if (await GC.apply(x) !== false) auto.push(x);
    if (auto.length) { const ks = new Set(auto.map((x) => `${x.stu}|${x.d}`)); gcAuto = [...auto, ...gcAuto.filter((x) => !ks.has(`${x.stu}|${x.d}`))].slice(0, 20); }   // ένα μάθημα μία φορά: η νεότερη αλλαγή του
    if (plans.length) { const ks = new Set(plans.map((x) => `${x.stu}|${x.wd}`)); gcAuto = [...plans.map(({ ops, clean, ...x }) => ({ ...x, plan: 1, d: `p${x.wd}` })), ...gcAuto.filter((x) => !(x.plan && ks.has(`${x.stu}|${x.wd}`)))].slice(0, 30); }
    gcRes = []; if (werr) gcErr = notWritten(werr); else if (perr) gcErr = `Το πρόγραμμα δεν ενημερώθηκε: ${perr.message}. Θα ξαναπροσπαθήσει μόνο του.`; res = { auto: auto.length + plans.length, ask: gcRes.length };
  } catch (e) { gcErr = e.message; }
  gcBusy = false; ui.refresh?.();
  return res || { err: gcErr };
}
const notWritten = (e) => `Δεν γράφτηκε στο ημερολόγιο: ${e.message}. Θα ξαναπροσπαθήσει μόνο του.`;
/** γράφει στο ημερολόγιο ό,τι μόλις άλλαξες στην εφαρμογή (μαζεύει τις αλλαγές που γίνονται μαζί) */
let pushT = null, uiRef = null;
export function gcalPush(ms = 1200) {
  clearTimeout(pushT);
  pushT = setTimeout(async () => {
    if (gcBusy) { gcalPush(2000); return; }
    gcBusy = true; let n = 0;
    try { n = await GC.push(); if (n) gcErr = ''; } catch (e) { gcErr = notWritten(e); }
    gcBusy = false; if (n && !document.querySelector('.toast.undo')) uiRef?.toast('📅 Άλλαξε και στο ημερολόγιο ✓');
    uiRef?.refresh?.();
  }, ms);
}
/** στο άνοιγμα της εφαρμογής (μετά τον πρώτο συγχρονισμό) και κάθε 10΄ όσο είσαι στα Μαθήματα */
export function gcalAuto(ui) { uiRef = ui; if (GC.canAuto() && !gcBusy && Date.now() - gcAt > 10 * 60000) gcalRun(ui); }
let pullBound = false;
export function bindGcal(root, ui) {
  const run = (interactive) => gcalRun(ui, interactive);
  if (!pullBound) { pullBound = true; window.addEventListener('splinefy-pull', () => { if (GC.canAuto() && location.hash.startsWith('#/lessons')) gcalRun(ui); }); }
  root.querySelectorAll('[data-gnear]').forEach((b) => b.addEventListener('click', async () => { const x = GC.near[Number(b.dataset.gnear)]; if (x) { await GC.dropNear(x.t); ui.render(); } }));
  root.querySelector('[data-gcheck]')?.addEventListener('click', () => run(true));
  root.querySelectorAll('[data-gok]').forEach((b) => b.addEventListener('click', async () => { const x = gcRes[Number(b.dataset.gok)]; await GC.apply(x); gcRes = gcRes.filter((y) => y !== x); ui.render(); }));
  root.querySelectorAll('[data-gno]').forEach((b) => b.addEventListener('click', async () => { const x = gcRes[Number(b.dataset.gno)]; await GC.ignore(x); gcRes = gcRes.filter((y) => y !== x); ui.render(); }));
  root.querySelectorAll('[data-gundo]').forEach((b) => b.addEventListener('click', async () => { const x = gcAuto[Number(b.dataset.gundo)]; if (!x || x.undone) return; await GC.undo(x); x.undone = 1; ui.render(); }));
  root.querySelector('[data-gundoall]')?.addEventListener('click', async () => { for (const x of undoable()) { await GC.undo(x); x.undone = 1; } ui.render(); });
  root.querySelector('[data-gall]')?.addEventListener('click', async () => { for (const x of gcRes) await GC.apply(x); gcRes = []; ui.render(); });
  gcalAuto(ui);
}

// ---------- «Πλήρωσε;» — επιβεβαίωση πληρωμών μετά το μάθημα / τον μήνα ----------
const NUDGE = 'paynudge-off';
const nudgeOff = () => { try { return localStorage.getItem(NUDGE) === '1'; } catch (_) { return false; } };
/** κάρτα για την αρχική και τα Μαθήματα: τι περιμένει «ναι / άλλο ποσό / όχι ακόμα / δεν έγινε» */
export function confirmCard() {
  const t = today(), monthsAcc = (ms) => ms.map((m) => MONTHS[Number(m.slice(5)) - 1].replace(/ς$/, '')).join(' + ');      // «Μόνο Νοέμβριο + Δεκέμβριο»
  if (!L.hasLessons()) return '';
  const list = L.toConfirm();
  const unset = L.students().filter((s) => !s.pay && L.isActive(s));
  // όσοι δεν έχουν ακόμα «πώς πληρώνει»: μένουν εδώ ώσπου να οριστούν όλοι (ή «Όχι τώρα»)
  const setup = unset.length && !nudgeOff() ? `<div class="card"><div class="mid">💶 Πώς σε πληρώνει ο καθένας;</div>
      <div class="small muted" style="margin:4px 0 8px">Μετά από κάθε μάθημα (ή στο τέλος του μήνα) σε ρωτάω «πλήρωσε;» και με ένα «ναι» μπαίνει το έσοδο και ξεχρεώνεται.${unset.length < L.students().filter((s) => L.isActive(s)).length ? ` Έμειναν ${unset.length}.` : ''}</div>
      ${unset.map((s) => `<div class="row small" style="gap:6px;margin-bottom:6px;flex-wrap:wrap"><b class="grow">${esc(L.label(s))}</b>${L.PAYMODES.map(([v, l]) => `<button class="chip" data-pmode="${esc(s.id)}|${v}">${l}</button>`).join('')}</div>`).join('')}
      <button class="btn sm ghost" data-pnudge style="margin-top:4px">Όχι τώρα</button></div>` : '';
  const dups = L.dupPays().slice(0, 5);
  const dupc = dups.length ? `<div class="card"><div class="mid">⚠️ Διπλή πληρωμή;</div>${dups.map((g) => { const st = L.student(g[0].stu);
    return `<div class="item" style="display:block"><div class="small" style="margin-bottom:6px"><b>${esc(st ? L.label(st) : g[0].desc || '')}</b>: ${g.length} πληρωμές των ${eur(g[0].a)} στις ${dShort(g[0].d)}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-pdup="del|${esc(g.map((p) => p.id).join(','))}" style="width:auto;color:var(--red)">🗑 Διαγραφή ${g.length > 2 ? 'των διπλών' : 'της μίας'}</button>
      <button class="btn sm ghost" data-pdup="ok|${esc(g.map((p) => p.id).join(','))}" style="width:auto">Είναι σωστές</button></div></div>`; }).join('')}</div>` : '';
  if (!list.length) return dupc + setup;
  const row = (x, i) => {
    const nm = esc(L.label(x.st)); const bal = L.balance(x.st.id); const pt = L.partsTxt(x.parts);
    const when = `${dShort(x.d)}${x.l.time ? ' · ' + esc(String(x.l.time).slice(0, 5)) : ''} · ${hoursTxt(x.l.h)}`; const multi = x.opts?.length > 1;
    const dl = debtLessons(x.st.id).ls;
    const det = dl.length ? `<details class="small" style="margin:2px 0 6px" ${dl.length <= 4 ? 'open' : ''}><summary class="muted" style="cursor:pointer">${dl.length} ${dl.length === 1 ? 'μάθημα' : 'μαθήματα'} απλήρωτα · ${eur(bal)}</summary>
      ${dl.map((l, j) => { const over = j === 0 ? dl.reduce((a, q) => a + q.v, 0) - bal : 0; const u = l.v - (over > 0.004 ? over : 0);
        return `<div class="row" style="padding:2px 0 2px 8px;border-bottom:1px solid var(--line)"><span class="grow">${dShort(l.d)}${tm(l) ? ' · ' + tm(l) : ''} · ${hoursTxt(l.h)}</span><span>${eur(u)}${Math.abs(u - l.v) > 0.004 ? ` <span class="muted">(από ${eur(l.v)})</span>` : ''}</span></div>`; }).join('')}</details>` : '';
    return `<div class="item" style="display:block"><div class="row"><b class="grow click" data-gostu="${esc(x.st.id)}" style="text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px">${nm} ›</b><span class="small muted">${when}</span></div>
      <div class="small" style="margin:4px 0 6px">${pt ? 'Πλήρωσε τα μαθήματα;' : x.mode === 'lesson' ? (x.parts?.[0]?.n > 1 ? 'Πλήρωσε τα μαθήματα;' : 'Πλήρωσε το μάθημα;') : `Πλήρωσε τα μαθήματα του ${MONTHS_GEN[Number(x.m.slice(5)) - 1]};`}${pt ? ` <span class="muted">${pt}</span>` : x.full && x.full - x.a > 0.005 ? ` <span class="muted">(υπόλοιπο από ${eur(x.full)} — έχει δώσει ήδη ${eur(x.full - x.a)})</span>` : ''}</div>
      ${det}${multi ? x.opts.map((o, j) => `<div class="row" style="gap:8px;margin:0 0 6px"><button class="btn sm green" data-pyes="${i}" data-opt="${j}" style="flex:1 1 0;min-width:0;white-space:normal">✓ ${o.all ? `Όλα ως ${x.d === t ? 'σήμερα' : dShort(x.d)}` : `Μόνο ${monthsAcc(o.ms)}`}<br>${eur(o.a)}</button><span style="flex:1 1 0;min-width:0">${cashHtml(o.a, 24)}</span></div>`).join('') : `<div style="margin:0 0 6px">${cashHtml(x.a, 30)}</div>`}<div class="row" style="gap:6px;flex-wrap:wrap">${multi ? '' : `<button class="btn sm green" data-pyes="${i}" style="width:auto">✓ Ναι, ${eur(x.a)}</button>`}
        <button class="btn sm" data-pother="${i}" style="width:auto">Άλλο ποσό</button><button class="btn sm ghost" data-plater="${i}" style="width:auto">Όχι ακόμα</button>
        ${x.mode === 'lesson' ? `<button class="btn sm ghost" data-pnot="${i}" style="width:auto">Δεν έγινε</button>` : ''}</div></div>`;
  };
  return `${dupc}<div class="card" style="padding-bottom:6px"><div class="mid">💶 Πλήρωσε; <span class="small muted">(${list.length})</span></div><div class="list" style="margin-top:8px">${list.slice(0, 6).map(row).join('')}</div>
    ${list.length > 6 ? `<div class="small muted" style="margin:6px 2px">και άλλα ${list.length - 6}…</div>` : ''}</div>${setup}`;
}
/** η απάντηση κλείνει όλες τις ερωτήσεις του μαθητή που μαζεύτηκαν σε αυτό το «πλήρωσε;» (one = μόνο αυτό το μάθημα, π.χ. «Δεν έγινε») */
const cAck = async (x, ans, a = null, one = false) => { for (const k of (one ? [x.k] : x.ks || [x.k])) await store.put(L.LSP, `la:${k}`, { type: 'lack', k, ans, a: k === x.k ? a : null, at: today() }); };
/** «Ναι» στο «Πλήρωσε;»: έσοδο «Ιδιαίτερα» + απάντηση (και από την ειδοποίηση του κινητού) */
const payBusy = new Set();     // διπλό πάτημα / ειδοποίηση + κάρτα μαζί → μία πληρωμή
export async function confirmPay(ui, x, a, d = today()) {
  const st = x.st; const o = x.opts && (a >= x.a - 0.005 ? x.opts.at(-1) : x.opts.find((y) => Math.abs(y.a - a) < 0.005));       // ποιους μήνες καλύπτει το ποσό
  const m = x.mode === 'month' ? (o || x.opts?.[0] || x).m : null;
  const bk = `${st.id}|${d}|${a}`; if (payBusy.has(bk)) return; payBusy.add(bk);
  try {
    const ex = L.samePay(st.id, a, d);
    if (ex && !(await ui.confirm(`Υπάρχει ήδη πληρωμή ${eur(a)} από ${esc(L.label(st))} στις ${dShort(d)}. Να μπει και δεύτερη;`, 'Ναι, και δεύτερη', false))) {
      await cAck(x, 'paid', a); ui.toast('Δεν μπήκε ξανά — η πληρωμή υπάρχει ήδη'); return;
    }
    if (ex) await store.put(ex._sp || L.LSP, ex.id, { dupok: 1 });
    await payNow(ui, x, a, d, st, m, ex ? 1 : null, o);
  } finally { setTimeout(() => payBusy.delete(bk), 4000); }
}
async function payNow(ui, x, a, d, st, m, dupok, o) {
  await store.put(L.LSP, null, { type: 'tx', kind: 'Έσοδο', cat: 'Ιδιαίτερα', payer: PA, for: '', a, d, desc: st.full || st.name, stu: st.id, dupok,
    note: o?.ms.length ? o.ms.map((k) => MONTHS[Number(k.slice(5)) - 1]).join(' + ') : x.parts && x.parts.length > 1 && a >= x.a - 0.005 ? x.parts.filter((p) => p.m).map((p) => MONTHS[Number(p.m.slice(5)) - 1]).reverse().join(' + ') : m ? `${MONTHS[Number(m.slice(5)) - 1]}` : null, md: m ? mdOf(m, d) : null });
  await cAck(x, 'paid', a);
  cashPop(a);
  ui.toast(`+${eur(a)} από ${L.label(st)} — μπήκε στα έσοδα ✓`, 3500);
}
/** «Άλλο ποσό» */
export function confirmOther(ui, x) {
  const t = today();
  sheet(`<div class="mid">${esc(L.label(x.st))}: πόσα πλήρωσε;</div>
    <input class="amount" name="a" inputmode="decimal" value="${esc(String(x.a).replace('.', ','))}" style="margin-top:10px">
    <div class="small muted" style="margin:4px 2px 10px">Χρωστάει συνολικά ${eur(L.balance(x.st.id))}. Ό,τι μείνει, μένει στα «Μου χρωστάνε»· αν δώσει παραπάνω, μετράει ως προπληρωμή.</div>
    <label class="f"><span>Πότε</span><input type="date" name="d" value="${x.d}"></label>
    <button class="btn primary" data-ok>Καταχώριση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    setTimeout(() => el.querySelector('[name=a]').select(), 50);
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { const a = parseAmount(el.querySelector('[name=a]').value); close();
      if (a > 0) await confirmPay(ui, x, a, el.querySelector('[name=d]').value || t); else { await cAck(x, 'later'); ui.toast('Δεν μπήκε πληρωμή — μένει στα «Μου χρωστάνε»'); } };
  });
}
export function bindConfirm(root, ui) {
  root.querySelectorAll('[data-gostu]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ui.go(`#/lessons/s/${b.dataset.gostu}`); }));
  if (!root.querySelector('[data-pyes],[data-pmode],[data-pnudge],[data-pdup]')) return;
  root.querySelectorAll('[data-pdup]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation();
    const [act, ids] = b.dataset.pdup.split('|'); const ps = ids.split(',').map((id) => L.payments().find((p) => p.id === id)).filter(Boolean); if (ps.length < 2) return;
    if (act === 'ok') { for (const p of ps) await store.put(p._sp || L.LSP, p.id, { dupok: 1 }); ui.toast('Εντάξει, μένουν όλες'); return; }
    for (const p of ps.slice(1)) await store.del(p._sp || L.LSP, p.id); ui.toast(`Διαγράφηκε${ps.length > 2 ? 'αν οι διπλές' : ' η μία'} ✓`); }));
  const list = L.toConfirm(); const t = today();
  const ack = cAck; const pay = (x, a, d = t) => confirmPay(ui, x, a, d);
  const get = (b, k) => list[Number(b.dataset[k])];
  root.querySelectorAll('[data-pyes]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const x = get(b, 'pyes'); if (x) pay(x, x.opts?.[Number(b.dataset.opt)]?.a ?? x.a, x.d); }));
  root.querySelectorAll('[data-plater]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); const x = get(b, 'plater'); if (!x) return; await ack(x, 'later'); ui.toast(`${L.label(x.st)}: μένει στα «Μου χρωστάνε»`); }));
  root.querySelectorAll('[data-pnot]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); const x = get(b, 'pnot'); if (!x) return;
    await tr(x.st.id, () => store.put(L.LSP, `lx:${x.st.id}:${x.d}`, { type: 'lx', stu: x.st.id, d: x.d, h: 0, time: null })); await ack(x, 'no', null, true); ui.toast('Σημειώθηκε ότι δεν έγινε'); }));
  root.querySelectorAll('[data-pother]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const x = get(b, 'pother'); if (x) confirmOther(ui, x); }));
  root.querySelectorAll('[data-pmode]').forEach((b) => b.addEventListener('click', async (e) => { e.stopPropagation(); const [id, v] = b.dataset.pmode.split('|');
    const st = L.student(id); await store.put(L.LSP, id, { pay: v, paySince: t }); ui.toast(`${st ? L.label(st) : ''}: ${(L.PAYMODES.find((m) => m[0] === v) || [0, ''])[1]} ✓`); }));
  root.querySelector('[data-pnudge]')?.addEventListener('click', (e) => { e.stopPropagation(); try { localStorage.setItem(NUDGE, '1'); } catch (_) { /* */ } ui.render(); });
}

// ---------- 💬 Μηνύματα (SMS): ανοίγει τα μηνύματα του κινητού με έτοιμο κείμενο και παραλήπτη ----------
// Στον μαθητή με το όνομά του· στον γονιό γενικό (χωρίς όνομα, χωρίς πληθυντικό ευγενείας).
const DAYN = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
const DAYG = ['Κυριακής', 'Δευτέρας', 'Τρίτης', 'Τετάρτης', 'Πέμπτης', 'Παρασκευής', 'Σαββάτου'];
/** κλητική του μικρού ονόματος: -ος → -ο, -ης → -η, -ας → -α */
export function voc(st) {
  if (st.voc) return st.voc; const n = (st.name || '').trim();
  return n.replace(/ος$/, 'ο').replace(/ός$/, 'ό').replace(/ης$/, 'η').replace(/ής$/, 'ή').replace(/ας$/, 'α').replace(/άς$/, 'ά');
}
const hello = (now = new Date()) => (now.getHours() * 60 + now.getMinutes() < 12 * 60 + 30 && now.getHours() >= 4 ? 'Καλημέρα' : 'Καλησπέρα');
const dobj = (d) => new Date(`${d}T12:00:00`);
/** «σήμερα» · «αύριο Πέμπτη» · «την Πέμπτη 13/11» */
function whenTxt(d) {
  const t = today(); const w = DAYN[dobj(d).getDay()];
  if (d === t) return 'σήμερα'; if (d === addDays(t, 1)) return `αύριο ${w}`;
  return `${dobj(d).getDay() === 6 || dobj(d).getDay() === 0 ? 'το' : 'την'} ${w} ${dShort(d).replace(/^\D+\s*/, '')}`;
}
const tm = (l) => { const m = String(l?.time || '').match(/(\d{1,2})[:.](\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
/** ποια μαθήματα καλύπτει το χρέος (στο lessons.js) */
export const debtLessons = (stu) => L.debtLessons(stu);
export const MSG_KINDS = [['remind', '⏰ Υπενθύμιση μαθήματος'], ['change', '🔁 Αλλαγή μαθήματος'], ['debt', '💶 Πόσα χρωστάει'], ['cancel', '✖ Δεν θα γίνει μάθημα'], ['free', '✏️ Ελεύθερο']];
/** to: 'kid' · 'par' · 'par2'. A parent is greeted by name only as I wrote it for the messages, never with the name of the contact */
export function msgText(kind, st, to, opt = {}) {
  const kid = to === 'kid'; const nm = kid ? voc(st) : to === 'par2' ? st.php2v : st.phpv; const hi = `${hello()}${nm ? ` ${nm}` : ''}!`;
  if (kind === 'remind') {
    const l = opt.lesson || L.nextLessonFrom(st.id, today());
    if (!l) return `${hi} `;
    return `${hi} ${kid ? 'Υπενθύμιση: ' : 'Υπενθύμιση: '}${whenTxt(l.d)}${tm(l) ? ` στις ${tm(l)}` : ''} έχουμε μάθημα.`;
  }
  if (kind === 'change') {
    const l = opt.lesson || L.nextLessonFrom(st.id, today()); if (!l) return `${hi} `;
    return `${hi} ${l.sched ? 'Αλλαγή: το μάθημα θα γίνει' : 'Θα κάνουμε επιπλέον μάθημα'} ${whenTxt(l.d)}${tm(l) ? ` στις ${tm(l)}` : ''}.`;
  }
  if (kind === 'debt') {
    const { bal, ls } = debtLessons(st.id); if (!bal) return `${hi} `;
    const dm = (l) => `${Number(l.d.slice(8))}/${Number(l.d.slice(5, 7))}`;      // λίγα μαθήματα: μία μία οι ημερομηνίες, για να ξέρει ο γονιός ποια είναι
    const what = !ls.length ? 'τα μαθήματα' : ls.length === 1 ? `το μάθημα στις ${dm(ls[0])}` : ls.length <= 10 ? `τα μαθήματα στις ${ls.map(dm).join(', ')}` : `τα μαθήματα από ${dm(ls[0])} έως ${dm(ls[ls.length - 1])} (${ls.length} μαθήματα)`;
    return `${hi} Για ${what} το ποσό είναι ${eur(bal)}. Ευχαριστώ!`;
  }
  if (kind === 'cancel') {
    const l = opt.lesson || L.nextLessonFrom(st.id, today());
    if (!l) return `${hi} `;
    const w = DAYG[dobj(l.d).getDay()], sat = dobj(l.d).getDay() === 6;          // του Σαββάτου, της Δευτέρας…
    const pre = l.d === addDays(today(), 1) ? (sat ? 'του αυριανού' : 'της αυριανής') : l.d === today() ? (sat ? 'του σημερινού' : 'της σημερινής') : (sat ? 'του' : 'της');
    return `${hi} Το μάθημα ${pre} ${w}${l.d === today() || l.d === addDays(today(), 1) ? '' : ` ${dShort(l.d).replace(/^\D+\s*/, '')}`}${tm(l) ? ` στις ${tm(l)}` : ''} δεν θα γίνει. Θα κανονίσουμε άλλη μέρα.`;
  }
  return `${hi} `;
}
const phones = (st) => [['kid', 'Μαθητής', st.ph], ['par', st.phpn || 'Γονιός', st.php], ['par2', st.php2n || 'Γονιός 2', st.php2]].filter((x) => x[2]);
const smsHref = (ph, text) => `sms:${String(ph).replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;
/** φύλλο «💬 Μήνυμα»: τύπος → σε ποιον → κείμενο (αλλάζει) → Άνοιγμα στα μηνύματα */
export function msgSheet(ui, stu, kind0 = 'remind', opt = {}) {
  const st = L.student(stu); if (!st) return;
  const ph = phones(st);
  if (!ph.length) { ui.toast('Βάλε πρώτα κινητό (Επεξεργασία μαθητή → Κινητά)', 4000); ui.go(`#/lessons/edit/${stu}`); return; }
  let kind = kind0, to = opt.to || (kind0 === 'debt' ? (ph.find((p) => p[0] !== 'kid') || ph[0])[0] : (ph.find((p) => p[0] === 'kid') || ph[0])[0]);
  sheet(`<div class="mid">💬 Μήνυμα · ${esc(L.label(st))}</div>
    <div class="chips" data-mk style="margin:10px 0">${MSG_KINDS.map(([v, l]) => `<button type="button" class="chip ${v === kind ? 'on' : ''}" data-val="${v}">${l}</button>`).join('')}</div>
    <label class="f"><span>Σε ποιον</span><div class="seg" data-mto>${ph.map(([v, l, n]) => `<button type="button" data-val="${v}" class="${v === to ? 'on' : ''}" style="min-width:0;overflow-wrap:anywhere">${esc(l)}<div class="small" style="font-weight:400;opacity:.7">${esc(n)}</div></button>`).join('')}</div></label>
    <label class="f"><span>Κείμενο</span><textarea name="txt" rows="4"></textarea></label>
    <a class="btn primary" data-send style="display:block;text-align:center">📨 Άνοιγμα στα μηνύματα</a>
    <button class="btn" data-copy>📋 Αντιγραφή κειμένου</button><button class="btn ghost" data-no>Κλείσιμο</button>`, (el, close) => {
    const ta = el.querySelector('[name=txt]'); const send = el.querySelector('[data-send]');
    const num = () => (ph.find((p) => p[0] === to) || ph[0])[2];
    const fill = () => { ta.value = msgText(kind, st, to, opt); link(); };
    const link = () => { send.href = smsHref(num(), ta.value.trim()); };
    ta.addEventListener('input', link); fill();
    el.querySelectorAll('[data-mk] .chip').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.val;
      if (kind === 'debt' && to === 'kid' && ph.some((p) => p[0] !== 'kid')) to = ph.find((p) => p[0] !== 'kid')[0];
      el.querySelectorAll('[data-mk] .chip').forEach((x) => x.classList.toggle('on', x === b)); el.querySelectorAll('[data-mto] button').forEach((x) => x.classList.toggle('on', x.dataset.val === to)); fill(); }));
    el.querySelectorAll('[data-mto] button').forEach((b) => b.addEventListener('click', () => { to = b.dataset.val; el.querySelectorAll('[data-mto] button').forEach((x) => x.classList.toggle('on', x === b)); fill(); }));
    send.addEventListener('click', () => { if (opt.onSent) opt.onSent(); setTimeout(close, 300); });
    el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(ta.value); ui.toast('Αντιγράφηκε ✓'); } catch (_) { ta.select(); } };
    el.querySelector('[data-no]').onclick = close;
  });
}
/** «Υπενθυμίσεις για αύριο»: όλοι όσοι έχουν μάθημα αύριο, ένα κουμπί ο καθένας */
export function tomorrowSheet(ui) {
  const d = addDays(today(), 1); const ls = L.lessons({ from: d, to: d }).filter((l) => phones(L.student(l.stu)).length);
  sheet(`<div class="mid">⏰ Υπενθυμίσεις για αύριο</div><div class="small muted" style="margin:4px 2px 10px">${DAYN[dobj(d).getDay()]} ${dShort(d).replace(/^\D+\s*/, '')} · ${ls.length} ${ls.length === 1 ? 'μάθημα' : 'μαθήματα'}</div>
    <div class="list">${ls.map((l, i) => { const st = L.student(l.stu); const ph = phones(st); const kid = ph.find((p) => p[0] === 'kid') || ph[0];
      return `<div class="item"><div class="grow"><div class="t">${esc(L.label(st))}</div><div class="s">${tm(l) || ''} · ${esc(kid[1])}</div></div>
        <a class="btn sm primary" data-tm="${i}" style="width:auto" href="${smsHref(kid[2], msgText('remind', st, kid[0], { lesson: l }))}">📨 Στείλε</a></div>`; }).join('')}</div>
    <button class="btn ghost" data-no style="margin-top:8px">Κλείσιμο</button>`, (el, close) => {
    el.querySelectorAll('[data-tm]').forEach((a) => a.addEventListener('click', () => { a.textContent = '✓ Στάλθηκε'; a.classList.remove('primary'); }));
    el.querySelector('[data-no]').onclick = close;
  });
}

// ---------- κάρτα «💬 Μηνύματα» στα Μαθήματα: αύριο · αλλαγές · ακυρώσεις · χρέη (μόνο όσοι έχουν κινητό) ----------
const MK = { remind: ['⏰', 'Αύριο'], change: ['🔁', 'Αλλαγή'], cancel: ['✖', 'Δεν θα γίνει'], debt: ['💶', 'Χρωστάει'] };
const defTo = (st, kind) => { const ph = phones(st); return (kind === 'debt' ? ph.find((p) => p[0] !== 'kid') : ph.find((p) => p[0] === 'kid')) || ph[0]; };
let msgOpen = false;              // κλειστή σε μία γραμμή· αν την άνοιξες, μένει ανοιχτή όσο στέλνεις, μέχρι να φύγεις από τη σελίδα
globalThis.addEventListener?.('hashchange', () => { msgOpen = false; });
export function messagesCard() {
  const list = L.toMessage(); if (!list.length) return '';
  const row = (x, i) => { const p = defTo(x.st, x.kind); const [ic, lab] = MK[x.kind];
    const what = x.kind === 'debt' ? eur(x.a) : `${dShort(x.d)}${tm(x.l) ? ' · ' + tm(x.l) : ''}${x.kind === 'change' && x.l.otime && x.l.sched ? ` <span class="muted">(ήταν ${tm({ time: x.l.otime })})</span>` : ''}`;
    return `<div class="item"><div class="dot">${ic}</div><div class="grow"><div class="t">${esc(L.label(x.st))} <span class="small muted">· ${lab}</span></div><div class="s">${what} · προς: ${esc(p[1])}</div></div>
      <a class="btn sm primary" data-mgo="${i}" style="width:auto" href="${smsHref(p[2], msgText(x.kind, x.st, p[0], { lesson: x.l }))}">📨</a>
      <button class="btn sm ghost" data-medit="${i}" style="width:auto">✏️</button><button class="btn sm ghost" data-mx="${i}" style="width:auto" title="Δεν χρειάζεται">✕</button></div>`; };
  return `<details class="card msgs" ${msgOpen ? 'open' : ''}><summary class="mid">💬 Μηνύματα <span class="small muted">(${list.length})</span></summary>
    <div class="list">${list.slice(0, 8).map(row).join('')}</div>${list.length > 8 ? `<div class="small muted" style="margin:6px 2px">και άλλα ${list.length - 8}…</div>` : ''}</details>`;
}
export function bindMessages(root, ui) {
  if (!root.querySelector('[data-mgo]')) return;
  const box = root.querySelector('details.msgs'); box.addEventListener('toggle', () => { if (box.isConnected) msgOpen = box.open; });
  const list = L.toMessage(); const done = (x) => store.put(L.LSP, `lm:${x.k}`, { type: 'lmsg', k: x.k, at: today() });
  root.querySelectorAll('[data-mgo]').forEach((a) => a.addEventListener('click', () => { const x = list[Number(a.dataset.mgo)]; if (x) setTimeout(() => done(x), 400); }));
  root.querySelectorAll('[data-mx]').forEach((b) => b.addEventListener('click', () => { const x = list[Number(b.dataset.mx)]; if (x) done(x); }));
  root.querySelectorAll('[data-medit]').forEach((b) => b.addEventListener('click', () => { const x = list[Number(b.dataset.medit)]; if (!x) return;
    msgSheet(ui, x.st.id, x.kind, { lesson: x.l, onSent: () => done(x) }); }));
}

// ---------- 🗓 πρόγραμμα από το ημερολόγιο (νέα χρονιά, νέος μαθητής) ----------
const planOff = new Set();        // όσα ξετσεκάρισες (μέχρι να πατήσεις «Ναι»)
const pk = (x) => `${x.stu}|${x.wd}`;
const planKey = (x) => `${x.stu}|${L.yearOf(x.to)}`;
const plan = () => { const no = new Set(GC.pref().noplan || []); return L.planFromLessons().filter((x) => !no.has(planKey(x))); };
export function planCard() {
  const l = plan(); if (!l.length) return '';
  return `<div class="card" style="border-left:4px solid var(--teal)"><b>🗓 Πρόγραμμα ${L.yLabel(L.yearOf(l[0].to))} από το ημερολόγιο</b>
    ${l.map((x) => `<label class="row small" style="margin-top:8px;gap:8px"><input type="checkbox" data-plan="${esc(pk(x))}" style="width:auto" ${planOff.has(pk(x)) ? '' : 'checked'}><span class="grow"><b>${esc(L.label(L.student(x.stu)))}</b> · ${L.DAYNAMES[x.wd - 1]} ${esc(x.time)}</span><span class="muted">${hoursTxt(x.h)}</span></label>`).join('')}
    <div class="row" style="gap:6px;margin-top:10px"><button class="btn sm primary" data-planok style="width:auto">✓ Ναι, βάλ' το</button><button class="btn sm ghost" data-planno style="width:auto">Όχι</button></div></div>`;
}
export function bindPlan(root, ui) {
  root.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('change', () => { if (b.checked) planOff.delete(b.dataset.plan); else planOff.add(b.dataset.plan); }));
  const skip = (l) => (l.length ? GC.setPref({ noplan: [...new Set([...(GC.pref().noplan || []), ...l.map(planKey)])].slice(-200) }) : null);
  root.querySelector('[data-planno]')?.addEventListener('click', async () => { await skip(plan()); ui.render(); });
  root.querySelector('[data-planok]')?.addEventListener('click', async (e) => {
    e.target.disabled = true; const l = plan(), yes = l.filter((x) => !planOff.has(pk(x))), got = new Set(yes.map((x) => x.stu));
    // όχι με tr(): το ημερολόγιο είναι η πηγή· μια εβδομάδα που λείπει εκεί ακυρώνεται εδώ από τον έλεγχο, δεν γράφεται εκεί
    if (yes.length) await store.putMany(L.LSP, yes.map(({ n, ...x }) => ({ id: null, set: { type: 'sched', ...x } })));
    await skip(l.filter((x) => !got.has(x.stu))); planOff.clear(); ui.render();
    if (yes.length) { ui.toast('Το πρόγραμμα μπήκε ✓'); if (GC.canAuto()) gcalRun(ui); }
  });
}
