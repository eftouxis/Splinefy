// Lessons: student form, weekly schedule, salaries, statistics, holidays, all students
import { esc, eur, eur0, today, addDays, dShort, dFull, MONTHS, MSHORT, MONTHS_GEN, parseAmount, pad } from '../../util.js';
import * as store from '../../store.js';
import * as L from '../../lessons.js';
import { canPick, pickPhone, getApk, isApp, appVersion } from '../../native.js';
import { linkHtml, bindLink, linkAllHtml, bindLinkAll } from './contact.js';
import { lst } from '../../main.js';
import { bdayTxt, bdayParse } from '../../namedays.js';
import { seat, arrive, step } from './student.js';
import { sheet, slotSheet, lessonSheet, tr, fmtH, hoursTxt, DSHORT } from './ui.js';

const back = (h = '#/lessons') => `<button class="btn sm ghost" data-back="${h}">‹</button>`;
const bindBack = (root, ui) => root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.back)));
const hrs = (v) => parseAmount(String(v || '').replace(/(\d+):(\d+)/, '$1+$2/60'), true);

// ---------------- student form ----------------
/** a phone field with 👤 at its end (from the contacts), only where the device has a contact picker */
const telBox = (inp) => (canPick() ? `<div class="telbox">${inp}<button type="button" data-contact aria-label="Από τις επαφές" title="Από τις επαφές">👤</button></div>` : inp);
/** the parent's number brings the name of the contact along (a name already written stays, unless it is another number) */
async function fromContacts(inp, ui) {
  let r; try { r = await pickPhone(); } catch (_) { return; }
  if (r === 'apk') { ui.toast('Θέλει τη νέα έκδοση της εφαρμογής (22)', 9000, { label: 'Λήψη', fn: getApk }); return; }
  const { ns, name } = r; const who = inp.closest('.card').querySelector(`[name=${inp.name}n]`);
  const put = (n) => {
    if (who && name && (!who.value.trim() || inp.value.trim() !== n)) who.value = name;
    inp.value = n; inp.dispatchEvent(new Event('input', { bubbles: true }));
    if (who && !who.value.trim() && isApp && appVersion() < 23) ui.toast('Για να έρχεται και το όνομα, θέλει την έκδοση 23 της εφαρμογής', 9000, { label: 'Λήψη', fn: getApk });
  };
  if (ns.length < 2) { if (ns[0]) put(ns[0]); return; }
  sheet(`<div class="mid">Ποιο κινητό;</div>${ns.map((n, i) => `<button class="btn" data-n="${i}">${esc(n)}</button>`).join('')}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { close(); put(ns[b.dataset.n]); }; });
    el.querySelector('[data-no]').onclick = close;
  });
}
/** a parent: number, who it is (shown where I pick «Σε ποιον»), how I greet them */
const parBox = (gen, k, st) => `<div class="grid2"><label class="f"><span>📱 Κινητό ${gen}</span>${telBox(`<input name="${k}" type="tel" inputmode="tel" value="${esc(st?.[k] || '')}">`)}</label>
      <label class="f"><span>👤 Όνομα ${gen}</span><input name="${k}n" value="${esc(st?.[k + 'n'] || '')}"></label></div>
      <label class="f"><span>💬 Στα μηνύματά του: «Καλημέρα …!»</span><input name="${k}v" value="${esc(st?.[k + 'v'] || '')}"></label>`;
let move = null;                      // επόμενος / προηγούμενος μαθητής από την ανοιχτή φόρμα
export const editView = {
  swipe(dir) { move?.(dir); return true; },
  html([id]) {
    const st = id === 'new' ? null : L.student(id);
    const t = today(); const pr = st ? L.priceAt(st) : {}, at = st ? seat(id) : {};
    return `<div class="top">${back(st ? `#/lessons/s/${st.id}` : '#/lessons')}<h1 ${st ? 'class="swp"' : ''} style="min-width:0">${st ? 'Επεξεργασία μαθητή' : 'Νέος μαθητής'}${at.tag || ''}</h1>${at.arrows || ''}</div>
    <div class="card">
      ${linkHtml(st)}
      <label class="f"><span>Ονοματεπώνυμο</span><input name="full" value="${esc(st?.full || st?.name || '')}"></label>
      <div class="small muted" style="margin:-4px 2px 10px">Φαίνεται με το μικρό όνομα· με το επώνυμο μόνο αν δύο ενεργοί μαθητές έχουν το ίδιο όνομα.</div>
      <div class="grid2"><label class="f"><span>Τιμή μαθήματος (€)</span><input name="price" inputmode="decimal" value="${esc(String(pr.price ?? '').replace('.', ','))}"></label>
      <label class="f"><span>Διάρκεια (ώρες:λεπτά)</span><input name="dur" inputmode="decimal" value="${pr.dur ? fmtH(pr.dur) : '1:00'}"></label></div>
      <div class="small muted" data-rate style="margin:-4px 2px 10px"></div>
      <div class="grid2"><label class="f"><span>Ξεκίνησε</span><input type="date" name="start" value="${esc(st?.start || t)}"></label>
      <label class="f"><span>Τελευταίο μάθημα (κενό = ως το τέλος της χρονιάς)</span><input type="date" name="end" value="${esc(st?.end || '')}"></label></div>
      <label class="f"><span>📅 Όνομα στο ημερολόγιο (αν διαφέρει)</span><input name="cal" value="${esc(st?.cal || '')}"></label>
      <div class="grid2" style="grid-template-columns:2fr 1fr"><label class="f"><span>📍 Διεύθυνση (οδός)</span><input name="addr" value="${esc(st?.addr || '')}"></label>
      <label class="f"><span>Όροφος</span><input name="floor" value="${esc(st?.floor || '')}"></label></div>
      <label class="f"><span>🎂 Γενέθλια</span><input name="bday" inputmode="decimal" data-nocalc autocomplete="off" value="${esc(bdayTxt(st?.bday))}"></label>
      <label class="f"><span>Σημειώσεις</span><input name="note" value="${esc(st?.note || '')}"></label>
      <label class="f"><span>🤝 Σύσταση από</span><input name="ref" list="refList" value="${esc(st?.ref || '')}"></label>
      <datalist id="refList">${[...new Set([...L.students().filter((x) => x.id !== st?.id).map((x) => x.full || x.name), ...L.students().map((x) => x.ref)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'el')).map((v) => `<option value="${esc(v)}">`).join('')}</datalist>
      <div class="grid2"><label class="f"><span>📱 Κινητό μαθητή</span>${telBox(`<input name="ph" type="tel" inputmode="tel" value="${esc(st?.ph || '')}">`)}</label>
      <label class="f"><span>💬 «Καλημέρα …!»</span><input name="voc" value="${esc(st?.voc || '')}"></label></div>
      ${parBox('γονιού', 'php', st)}
      <details class="more" ${st?.php2 || st?.php2n || st?.php2v ? 'open' : ''} style="margin:-4px 0 10px"><summary class="small">Δεύτερος γονιός ▾</summary>${parBox('2ου γονιού', 'php2', st)}</details>
      <label class="f"><span>💶 Πώς πληρώνει</span><div class="seg" data-paym>${L.PAYMODES.map(([v, l]) => `<button type="button" data-val="${v}" class="${(st?.pay || 'none') === v ? 'on' : ''}">${l}</button>`).join('')}</div></label>

      <details class="more" ${st?.open ? 'open' : ''}><summary>Περισσότερα ▾</summary>
        <label class="f"><span>Χρωστούμενα από πριν (€, − αν έχει προπληρώσει)</span><input name="open" inputmode="decimal" value="${esc(st?.open ?? '')}"></label>
        ${(st?.rates || []).length ? `<div class="small muted">Αλλαγές τιμής: ${st.rates.map((r) => `${dFull(r.from)}: ${eur(r.price)} / ${hoursTxt(r.dur)}`).join(' · ')}</div>` : ''}
      </details>
    </div>
    <div class="${at.tag ? 'grid2' : ''}"><button class="btn primary" style="width:100%" data-save>${st ? 'Αποθήκευση' : 'Προσθήκη μαθητή'}</button>${at.tag ? '<button class="btn" style="width:100%" data-step="1">Επόμενος ›</button>' : ''}</div>
    ${st ? `<button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-del>Διαγραφή μαθητή</button>` : ''}`;
  },
  mount(root, [id], ui) {
    bindBack(root, ui);
    const st = id === 'new' ? null : L.student(id);
    const g = (n) => root.querySelector(`[name=${n}]`).value.trim();
    const sp = (n) => g(n).replace(/\s+/g, ' ') || null;
    const rate = () => { const p = parseAmount(g('price')), d = hrs(g('dur')); root.querySelector('[data-rate]').textContent = p && d ? `Διάρκεια ${hoursTxt(d)} · ${eur(p)} το μάθημα = ${eur(p / d)} την ώρα` : ''; };
    root.querySelectorAll('[data-contact]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); fromContacts(b.parentNode.querySelector('input'), ui); }));
    const link = bindLink(root, st, ui, () => ({ ...Object.fromEntries(['full', 'ph', 'php', 'phpn', 'php2', 'php2n', 'addr', 'floor', 'ref', 'note'].map((k) => [k, g(k)])), bday: bdayParse(g('bday')) || '' }),
      (k, v) => { const i = root.querySelector(`[name=${k}]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); const d = i.closest('details'); if (d) d.open = true; });
    let paym = st?.pay || 'none';
    root.querySelectorAll('[data-paym] button').forEach((b) => b.addEventListener('click', () => { paym = b.dataset.val; root.querySelectorAll('[data-paym] button').forEach((x) => x.classList.toggle('on', x === b)); }));
    rate(); root.querySelector('[name=price]').addEventListener('input', rate); root.querySelector('[name=dur]').addEventListener('input', rate);
    if (!st) setTimeout(() => root.querySelector('[name=full]')?.focus(), 50);
    root.querySelector('[data-del]')?.addEventListener('click', async () => {
      const n = L.lessons({ stu: id, to: today() }).length + L.payments(id).length;
      if (!(await ui.confirm(n ? `Ο μαθητής έχει ${n} μαθήματα/πληρωμές. Καλύτερα βάλε ημερομηνία «Σταμάτησε». Να διαγραφεί οριστικά;` : 'Διαγραφή μαθητή;', 'Διαγραφή'))) return;
      await store.putMany(L.LSP, [{ id, del: true }, ...L.slots(id).map((s) => ({ id: s.id, del: true }))]);
      ui.toast('Διαγράφηκε'); ui.go('#/lessons');
    });
    // πάει στον επόμενο / προηγούμενο: ό,τι άλλαξε αποθηκεύεται πρώτα, με «Αναίρεση»
    const snap = () => JSON.stringify([[...root.querySelectorAll('input[name]')].map((i) => i.value), paym, link()]);
    const first = snap(); let busy = false; move = null;
    if (st) {
      arrive(root);
      move = async (dir) => { if (busy) return; busy = true; try { await step(dir, ui, '#/lessons/edit/', () => snap() === first || save(true)); } finally { busy = false; } };
      root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => move(Number(b.dataset.step))));
    }
    root.querySelector('[data-save]').addEventListener('click', () => save());
    /** stay = χωρίς να ανοίξει η καρτέλα του. Γυρνάει true όταν αποθηκεύτηκε */
    async function save(stay = false) {
      const full = g('full').replace(/\s+/g, ' '); const name = full.split(' ')[0]; const price = parseAmount(g('price')); const dur = hrs(g('dur'));
      if (!full || !price || !dur) { ui.toast('Ονοματεπώνυμο, τιμή και διάρκεια'); return; }
      const bday = bdayParse(g('bday')); if (bday === null) { ui.toast('Τα γενέθλια δεν είναι σωστή ημερομηνία'); root.querySelector('[name=bday]').focus(); return; }
      const rec = { type: 'student', name, full, bday: bday || null, start: g('start') || today(), end: g('end') || null, note: g('note') || null, ref: g('ref').replace(/\s+/g, ' ') || null, cal: g('cal').replace(/\s+/g, ' ').trim() || null, addr: g('addr').replace(/\s+/g, ' ').trim() || null, open: parseAmount(g('open')), ph: g('ph') || null, php: g('php') || null, php2: g('php2') || null, ...link(), floor: sp('floor'), phpn: sp('phpn'), phpv: sp('phpv'), php2n: sp('php2n'), php2v: sp('php2v'), voc: g('voc') || null, pay: paym === 'none' ? null : paym, paySince: paym !== 'none' && paym !== (st?.pay || 'none') ? today() : st?.paySince || null };
      if (!st) {
        const nid = await store.put(L.LSP, null, { ...rec, price, dur });
        ui.toast('Προστέθηκε ✓ — πρόγραμμα μόνο αν έχει σταθερό'); ui.go(`#/lessons/s/${nid}`); setTimeout(() => slotSheet(ui, nid), 300); return;
      }
      const was = (n) => root.querySelector(`[name=${n}]`).defaultValue;   // ό,τι έδειχνε η φόρμα όταν άνοιξε
      const ch = L.rateChange(L.priceAt(st), { price: parseAmount(was('price')), dur: hrs(was('dur')) }, { price, dur });
      if (ch) {
        const hasPast = L.lessons({ stu: id, to: today() }).length > 0;
        let from = null;
        if (hasPast) {
          from = await new Promise((res) => sheet(`<div class="mid">Από πότε ισχύει η νέα τιμή;</div>
            <label class="f" style="margin-top:10px"><span>Από</span><input type="date" name="from" value="${today()}"></label>
            <button class="btn primary" data-a>Από αυτή την ημερομηνία</button><button class="btn" data-b>Για όλα τα μαθήματα (διόρθωση)</button>
            <button class="btn ghost" data-c>Άκυρο</button>`, (el, close) => {
            el.querySelector('[data-a]').onclick = () => { const v = el.querySelector('[name=from]').value; close(); res(v || today()); };
            el.querySelector('[data-b]').onclick = () => { close(); res(''); };
            el.querySelector('[data-c]').onclick = () => { close(); res(null); };
          }));
          if (from === null) return;
        }
        if (from) rec.rates = [...(st.rates || []).filter((r) => r.from < from), { from, ...ch }];
        else { rec.price = ch.price; rec.dur = ch.dur; rec.rates = null; }
      }
      const old = Object.fromEntries(Object.keys(rec).map((k) => [k, st[k] ?? null]));
      await tr(id, () => store.put(L.LSP, id, rec));
      if (stay) {
        ui.toast(`${name}: αποθηκεύτηκε ✓`, 5000, { label: 'Αναίρεση', fn: async () => { await tr(id, () => store.put(L.LSP, id, old)); ui.toast('Επανήλθε ✓'); if (location.hash === `#/lessons/edit/${id}`) ui.render(); } });
        return true;
      }
      ui.toast('Αποθηκεύτηκε ✓'); ui.go(`#/lessons/s/${id}`); return true;
    }
  },
};

// ---------------- weekly schedule (all students) ----------------
/** #/lessons/sched/<d>: από την αρχική των μαθημάτων, στη μέρα του d. Όσα έχει εκείνη η μέρα έξω από το πρόγραμμα (έκτακτα, μεταφορές) φαίνονται κι αυτά */
const dayOf = (p) => (/^\d{4}-\d\d-\d\d$/.test(p?.[0] || '') ? p[0] : '');
export const schedView = {
  jump: false,                       // μόλις πατήθηκε: κύλησε στη μέρα, μία φορά
  html(p) {
    const t = today(), at = dayOf(p), aw = at ? L.wdOf(at) : 0;
    const sl = L.slots().filter((s) => { const st = L.student(s.stu); return (!s.to || s.to >= t) && st && (!st.end || st.end >= t); });   // όχι όσοι σταμάτησαν
    const byDay = [1, 2, 3, 4, 5, 6, 7].map((wd) => sl.filter((s) => s.wd === wd).sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)));
    const ex = at ? L.lessons({ from: at, to: at }).filter((l) => !byDay[aw - 1].some((s) => s.stu === l.stu && (!s.nw || l.sched))) : [];
    const exRows = ex.map((l) => ({ time: l.time || '', html: `<div class="item" data-lesson="${esc(l.stu)}|${l.d}"><div class="dot" style="font-size:12px;font-weight:700">${esc((l.time || '').split(/[–-]/)[0] || '•')}</div>
      <div class="grow"><div class="t">${esc(L.label(L.student(l.stu)))}</div><div class="s">${hoursTxt(l.h)} · μόνο ${dShort(at)} · ${l.mv ? 'μεταφορά' : 'έκτακτο'}</div></div>
      <div class="amt">${eur(l.v)}</div></div>` }));
    const tot = sl.reduce((a, s) => a + L.valueOf(L.student(s.stu), t, s.h) / (s.nw || 1), 0), th = sl.reduce((a, s) => a + s.h / (s.nw || 1), 0);
    const act = L.students().filter((s) => L.isActive(s));
    const ml = L.lessons({ from: t.slice(0, 7) + '-01', to: L.eom(t.slice(0, 7)) }); const mh = ml.reduce((a, l) => a + l.h, 0), mv = ml.reduce((a, l) => a + l.v, 0);   // μήνας: προγραμματισμένα + έκτακτα, χωρίς ακυρωμένα
    return `<div class="top">${back()}<span class="grow"></span></div>
    <div class="grid2"><div class="card kpi"><div class="label">Κάθε εβδομάδα</div><div class="mid">${hoursTxt(th)}</div><div class="small">${eur(tot)}</div></div>
      <div class="card kpi"><div class="label">${MONTHS[Number(t.slice(5, 7)) - 1]} (όλος ο μήνας)</div><div class="mid">${hoursTxt(mh)}</div><div class="small">${eur(mv)}</div></div></div>
    ${byDay.map((list, i) => list.length || (ex.length && i + 1 === aw) ? `<h2${i + 1 === aw ? ' data-at style="color:var(--brand);scroll-margin-top:12px"' : ''}>${L.DAYNAMES[i]}</h2><div class="list">${[...list.map((s) => {
      const st = L.student(s.stu);
      return { time: s.time || '', html: `<div class="item" data-slot="${esc(s.id)}"><div class="dot" style="font-size:12px;font-weight:700">${esc((s.time || '').split(/[–-]/)[0] || '•')}</div>
      <div class="grow"><div class="t">${esc(L.label(st))}</div><div class="s">${hoursTxt(s.h)}${s.time ? ' · ' + esc(s.time) : ''}${s.nw ? ' · ' + L.everyTxt(s) : ''} · ${s.from > t ? 'από ' + dFull(s.from) : 'έως ' + (s.to ? dFull(s.to) : '—')}</div></div>
      <div class="amt">${eur(L.valueOf(st, t, s.h))}</div></div>` };
    }), ...(i + 1 === aw ? exRows : [])].sort((a, b) => a.time.localeCompare(b.time)).map((x) => x.html).join('')}</div>` : '').join('')}
    <button class="btn primary" data-newslot style="width:100%;margin-top:14px">+ Νέο μάθημα στο πρόγραμμα</button>`;
  },
  mount(root, p, ui) {
    bindBack(root, ui);
    if (schedView.jump) { schedView.jump = false; queueMicrotask(() => root.querySelector('[data-at]')?.scrollIntoView({ block: 'start' })); }      // μετά το scrollTo(0, 0) του render
    root.querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => { const [s, d] = b.dataset.lesson.split('|'); lessonSheet(s, d, ui); }));
    root.querySelectorAll('[data-slot]').forEach((b) => b.addEventListener('click', () => { const s = L.slots().find((x) => x.id === b.dataset.slot); slotSheet(ui, s.stu, s); }));
    // «+ Νέο μάθημα»: διαλέγεις μαθητή, μετά μέρα / ώρα
    root.querySelector('[data-newslot]')?.addEventListener('click', () => {
      const act = L.students().filter((x) => L.isActive(x)).sort((a, b) => L.label(a).localeCompare(L.label(b), 'el'));
      sheet(`<div class="mid">Νέο μάθημα στο πρόγραμμα</div><div class="small muted" style="margin:4px 2px 10px">Για ποιον;</div>
        <div class="list">${act.map((x) => `<div class="item click" data-pick="${esc(x.id)}"><div class="dot">${esc((L.label(x) || '?')[0])}</div><div class="grow t">${esc(L.label(x))}</div><div class="small muted">›</div></div>`).join('')}</div>
        <button class="btn ghost" data-no style="margin-top:8px">Άκυρο</button>`, (el, close) => {
        el.querySelector('[data-no]').onclick = close;
        el.querySelectorAll('[data-pick]').forEach((r) => r.addEventListener('click', () => { close(); slotSheet(ui, r.dataset.pick); }));
      });
    });
  },
};

// ---------------- salaries: what you received (normal income «Μισθός», in the month it concerns) + expected ----------------
let salY = null;
const eom = L.eom;
export const salView = {
  html() {
    const t = today(); salY = salY ?? L.yearOf(t);
    const st = L.yearStats(salY);
    const months = st.months.slice(1);            // July … June
    const exp = store.records('sal', [L.LSP]);
    const got = store.records('tx', [L.LSP]).filter((x) => x.kind === 'Έσοδο' && x.cat === 'Μισθός');
    const rows = months.map((r) => {
      const ex = exp.filter((x) => x.m === r.m), g = got.filter((x) => (x.md || x.d).startsWith(r.m)).sort((x, y) => (x.d < y.d ? -1 : 1));
      if (!ex.length && !g.length) return '';
            return `<div class="day">${MONTHS[Number(r.m.slice(5)) - 1]} ${r.m.slice(0, 4)}</div>`
        + g.map((x) => `<div class="item" data-edit="${esc(x._sp)}/${esc(x.id)}"><div class="dot">💼</div><div class="grow"><div class="t">${esc(x.desc || 'Μισθός')}</div>
          <div class="s">πληρώθηκε ${dFull(x.d)}</div></div><div class="amt pos">${eur(x.a)}</div></div>`).join('')
        + (r.salPend ? ex : []).map((x) => `<div class="item" data-sal="${esc(x.id)}" style="opacity:.75"><div class="dot">⏳</div><div class="grow"><div class="t">Αναμενόμενος · ${esc(x.src)}</div>
          <div class="s">${r.salLate ? 'δεν έχει καταχωριστεί ακόμα — μετράει μέχρι να τον περάσεις' : 'για τις προβλέψεις'}</div></div><div class="amt muted">${eur(x.a)}</div></div>`).join('');
    }).join('');
    return `<div class="top">${back()}<span class="grow"></span></div>
    <div class="row" style="margin-bottom:8px"><button class="btn sm ghost" data-y="-1">◀</button><div class="grow center mid">Χρονιά ${L.yLabel(salY)}</div><button class="btn sm ghost" data-y="1">▶</button></div>
    <div class="grid2"><div class="card kpi"><div class="label">Πήρες μέχρι τώρα</div><div class="mid pos">${eur(months.reduce((a, r) => a + r.salGot, 0))}</div></div>
      <div class="card kpi"><div class="label">Όλη η χρονιά (με τους αναμενόμενους)</div><div class="mid">${eur(st.sal)}</div></div></div>
    <a class="btn green" style="width:100%;margin-bottom:12px" href="#/add/inc?cat=Μισθός">+ Πληρώθηκα μισθό</a>
    <div class="list">${rows || '<div class="item muted">Τίποτα σε αυτή τη χρονιά</div>'}</div>
    <button class="btn" style="width:100%;margin-top:12px" data-add>+ Αναμενόμενος μισθός (για τις προβλέψεις)</button>`;
  },
  mount(root, p, ui) {
    bindBack(root, ui);
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { salY += Number(b.dataset.y); ui.render(); }));
    root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => ui.go(`#/edit/${b.dataset.edit}`)));
    root.querySelectorAll('[data-sal]').forEach((b) => b.addEventListener('click', () => salSheet(ui, store.records('sal', [L.LSP]).find((s) => s.id === b.dataset.sal))));
    root.querySelector('[data-add]').addEventListener('click', () => salAddSheet(ui, salY));
  },
};
function salSheet(ui, s) {
  sheet(`<div class="mid">Αναμενόμενος · ${esc(s.src)} · ${MONTHS[Number(s.m.slice(5)) - 1]} ${s.m.slice(0, 4)}</div>
    <label class="f" style="margin-top:10px"><span>Ποσό</span><input name="a" inputmode="decimal" value="${esc(String(s.a).replace('.', ','))}"></label>
    <button class="btn primary" data-save>Αποθήκευση</button><button class="btn" data-del style="color:var(--red)">Διαγραφή</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-save]').onclick = async () => { await store.put(L.LSP, s.id, { a: parseAmount(el.querySelector('[name=a]').value) }); close(); ui.toast('Αποθηκεύτηκε ✓'); };
    el.querySelector('[data-del]').onclick = async () => { await store.del(L.LSP, s.id); close(); };
  });
}
function salAddSheet(ui, Y) {
  const months = L.yMonths(Y).slice(1); const t = today();
  const srcs = [...new Set(store.records('sal', [L.LSP]).map((s) => s.src))];
  const cur = t.slice(0, 7); const def = months.includes(cur) ? cur : months[0];
  const opt = (sel) => months.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</option>`).join('');
  sheet(`<div class="mid">Αναμενόμενος μισθός</div>
    <label class="f" style="margin-top:10px"><span>Από πού</span><input name="src" list="srcs" value="${esc(srcs[srcs.length - 1] || '')}"><datalist id="srcs">${srcs.map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label>
    <label class="f"><span>Ποσό κάθε μήνα</span><input name="a" inputmode="decimal"></label>
    <div class="grid2"><label class="f"><span>Από μήνα</span><select name="m1">${opt(def)}</select></label><label class="f"><span>Έως μήνα</span><select name="m2">${opt(months[11])}</select></label></div>
    <button class="btn primary" data-ok>Προσθήκη</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const src = el.querySelector('[name=src]').value.trim(); const a = parseAmount(el.querySelector('[name=a]').value);
      const m1 = el.querySelector('[name=m1]').value, m2 = el.querySelector('[name=m2]').value;
      if (!src || !a) { ui.toast('Πηγή και ποσό'); return; }
      const have = new Set(store.records('sal', [L.LSP]).map((s) => `${s.src}|${s.m}`));
      const ch = months.filter((m) => m >= m1 && m <= m2 && !have.has(`${src}|${m}`)).map((m) => ({ id: null, set: { type: 'sal', src, m, a } }));
      await store.putMany(L.LSP, ch); close(); ui.toast(`${ch.length} μήνες ✓`);
    };
  });
}

// ---------------- statistics ----------------
let statY = null;
export const statsView = {
  html() {
    const t = today(); statY = statY ?? L.yearOf(t);
    const s = L.yearStats(statY);
    const n0 = (x) => eur(x).replace(' €', '');
    const hist = L.history(); const prev = hist.find((h) => h.Y === statY - 1);
    const anyExtra = s.months.some((r) => r.extra);
    const rows = s.months.map((r, i) => {
      const fut = (i === 0 ? L.yStart(statY) : `${r.m}-01`) > t;
      const cur = t.startsWith(r.m) && L.monthIdx(statY, t) === i;
      const py = prev?.m[i];
      return `<tr class="${cur ? 'cur' : ''}" style="${fut ? 'opacity:.6;font-style:italic' : ''}"><td>${MSHORT[Number(r.m.slice(5)) - 1]} ${r.m.slice(2, 4)}</td>
        <td class="r">${r.les ? n0(r.les) : ''}</td><td class="r" style="${r.salEst ? 'font-style:italic;opacity:.7' : ''}" ${r.salGot ? lst({ q: '', month: r.m, cat: 'Μισθός', kind: 'Έσοδο', view: 'mine' }) : ''}>${r.sal ? n0(r.sal) : ''}</td>${anyExtra ? `<td class="r">${r.extra ? n0(r.extra) : ''}</td>` : ''}
        <td class="r"><b>${r.total ? n0(r.total) : ''}</b></td><td class="r muted">${py ? n0(py) : ''}</td><td class="r" ${r.recv ? lst({ q: '', month: r.m, cat: 'Ιδιαίτερα', kind: 'Έσοδο', view: 'all' }) : ''}>${r.recv ? n0(r.recv) : ''}</td></tr>`;
    }).join('');
    const maxY = Math.max(...hist.map((h) => h.total), 1);
    return `<div class="top">${back()}<span class="grow"></span></div>
    <div class="row" style="margin-bottom:8px"><button class="btn sm ghost" data-y="-1">◀</button><div class="grow center mid">Χρονιά ${L.yLabel(statY)}</div><button class="btn sm ghost" data-y="1">▶</button></div>
    <div class="grid3">
      <div class="card kpi"><div class="label">Σύνολο χρονιάς</div><div class="mid">${eur0(s.total)}</div></div>
      <div class="card kpi"><div class="label">Διαθέσιμα / μήνα (÷12)</div><div class="mid">${eur0(s.total / 12)}</div></div>
      <div class="card kpi"><div class="label">Πέρσι ÷12</div><div class="mid muted">${prev ? eur0(prev.total / 12) : '–'}</div></div>
    </div>
    <div class="card" style="overflow-x:auto"><div class="small muted" style="margin-bottom:4px">σε €</div><table class="t st"><tr><th>Μήνας</th><th class="r">Μαθήμ.</th><th class="r">Μισθοί</th>${anyExtra ? '<th class="r">Έκτακτα</th>' : ''}<th class="r">Σύνολο</th><th class="r">Πέρσι</th><th class="r">Εισπρ.</th></tr>
      ${rows}<tr class="tot"><td>Σύνολο</td><td class="r">${n0(s.les)}</td><td class="r">${n0(s.sal)}</td>${anyExtra ? `<td class="r">${n0(s.extra)}</td>` : ''}<td class="r">${n0(s.total)}</td><td class="r muted">${prev ? n0(prev.total) : ''}</td><td class="r">${n0(s.recv)}</td></tr>
      <tr><td>÷12</td><td class="r">${n0(s.les / 12)}</td><td class="r">${n0(s.sal / 12)}</td>${anyExtra ? `<td class="r">${n0(s.extra / 12)}</td>` : ''}<td class="r"><b>${n0(s.total / 12)}</b></td><td class="r muted">${prev ? n0(prev.total / 12) : ''}</td><td></td></tr></table>
      ${s.excel ? '<div class="note small" style="margin-top:8px">Παλιά χρονιά: τα ποσά είναι τα σύνολα του μήνα από το Excel σου (ιδιαίτερα, φροντιστήρια και ό,τι άλλο είχες βάλει εκεί). Τα μαθήματα του κάθε μαθητή: Όλοι οι μαθητές → Παλιές χρονιές.</div>' : ''}
      <div class="small muted" style="margin-top:8px">Μαθήματα = όλος ο μήνας μαζί με τα προγραμματισμένα (πλάγια = μελλοντικοί μήνες). Μισθοί: ό,τι πληρώθηκες στον μήνα που αφορά· για μήνες που δεν τελείωσαν, ο αναμενόμενος (Μισθοί → αναμενόμενος) αν είναι μεγαλύτερος. Έκτακτα (αναδρομικά κ.λπ.) προστίθενται πάντα. Εισπρ. = μόνο για πληροφορία: πόσα σου έδωσαν οι μαθητές μέσα στον μήνα (δεν μπαίνει στο σύνολο).
      Μ.Ο. μήνα δουλειάς: <b>${eur0(s.avgWork)}</b> (${s.weeks} εβδομάδες με μαθήματα ≈ ${s.workMonths.toFixed(1).replace('.', ',')} μήνες).</div></div>
    <h2>Όλες οι χρονιές</h2>
    <div class="card">${hist.slice().reverse().map((h) => `<div class="row" style="margin:6px 0" data-gy="${h.Y}"><span style="width:58px" class="small"><b>${String(h.Y).slice(2)}-${String(h.Y + 1).slice(2)}</b></span>
      <div class="grow bar"><i style="width:${Math.round((h.total / maxY) * 100)}%;${h.Y === statY ? 'background:var(--brand)' : ''}"></i></div>
      <span class="small" style="width:120px;text-align:right">${eur0(h.total)} · <span class="muted">${eur0(h.total / 12)}/μ</span></span></div>`).join('')}</div>
    <details class="more"><summary>Πίνακας ανά μήνα ▾</summary><div class="card" style="overflow-x:auto"><table class="t st" style="min-width:820px">
      <tr><th>Χρονιά</th>${L.yMonths(2000).map((m, i) => `<th class="r">${MSHORT[Number(m.slice(5)) - 1]}${i === 12 ? '²' : ''}</th>`).join('')}<th class="r">Σύνολο</th></tr>
      ${hist.slice().reverse().map((h) => `<tr><td>${String(h.Y).slice(2)}-${String(h.Y + 1).slice(2)}</td>${h.m.map((x) => `<td class="r">${x ? eur0(x).replace(' €', '') : ''}</td>`).join('')}<td class="r"><b>${eur0(h.total)}</b></td></tr>`).join('')}
    </table></div></details>`;
  },
  mount(root, p, ui) {
    bindBack(root, ui);
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { statY += Number(b.dataset.y); ui.render(); }));
    root.querySelectorAll('[data-gy]').forEach((b) => b.addEventListener('click', () => { statY = Number(b.dataset.gy); ui.render(); window.scrollTo(0, 0); }));
  },
};

// ---------------- holidays ----------------
let holY = null;
export const holView = {
  html() {
    holY = holY ?? L.yearOf(today());
    const list = L.holidays(holY);
    return `<div class="top">${back()}<span class="grow"></span></div>
    <div class="row" style="margin-bottom:8px"><button class="btn sm ghost" data-y="-1">◀</button><div class="grow center mid">Χρονιά ${L.yLabel(holY)}</div><button class="btn sm ghost" data-y="1">▶</button></div>
    <div class="list">${list.map((h) => `<div class="item" data-hol="${esc(h.id)}" style="${h.off ? 'opacity:.5' : ''}">
      <div class="dot">${h.kind === 'αργία' ? '🏖' : h.kind === 'γιορτή' ? '🎌' : '⭐'}</div>
      <div class="grow"><div class="t" style="${h.off ? 'text-decoration:line-through' : ''}">${esc(h.name)}</div>
      <div class="s">${dShort(h.from)}${h.to !== h.from ? ' – ' + dShort(h.to) : ''} · ${h.kind}${h.auto ? ' · αυτόματα' : ''}${h.off ? ' · δεν ισχύει' : ''}</div></div><div class="muted">›</div></div>`).join('')}</div>
    <button class="btn primary" style="width:100%;margin-top:12px" data-add>+ Δική μου αργία / διακοπές</button>`;
  },
  mount(root, p, ui) {
    bindBack(root, ui);
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { holY += Number(b.dataset.y); ui.render(); }));
    root.querySelector('[data-add]').addEventListener('click', () => holSheet(ui, null));
    root.querySelectorAll('[data-hol]').forEach((b) => b.addEventListener('click', () => {
      const h = L.holidays(holY).find((x) => x.id === b.dataset.hol);
      if (!h.auto) { holSheet(ui, h); return; }
      const key = `${h.name}:${h.from}`;
      ui.confirm(h.off ? `Να ισχύει ξανά «${esc(h.name)}»;` : `«${esc(h.name)}»: να μην ισχύει φέτος (να μπαίνουν κανονικά μαθήματα);`, h.off ? 'Να ισχύει' : 'Να μην ισχύει', false).then(async (ok) => {
        if (!ok) return;
        const ex = store.records('holoff', [L.LSP]).find((r) => r.key === key);
        if (ex) await store.del(L.LSP, ex.id, { quiet: true }); else await store.put(L.LSP, null, { type: 'holoff', key });
      });
    }));
  },
};
function holSheet(ui, h) {
  let kind = h?.kind || 'αργία';
  sheet(`<div class="mid">${h ? 'Αργία' : 'Νέα αργία'}</div>
    <label class="f" style="margin-top:10px"><span>Περιγραφή</span><input name="name" value="${esc(h?.name || '')}"></label>
    <div class="grid2"><label class="f"><span>Από</span><input type="date" name="from" value="${esc(h?.from || today())}"></label>
    <label class="f"><span>Έως (κενό = μία μέρα)</span><input type="date" name="to" value="${esc(h && h.to !== h.from ? h.to : '')}"></label></div>
    <label class="f"><span>Τύπος</span><div class="seg" data-seg="kind">${[['αργία', 'Αργία (χωρίς μαθήματα)'], ['γιορτή', 'Γιορτή'], ['ειδική', 'Ειδική']].map(([v, l]) => `<button type="button" data-val="${v}" class="${v === kind ? 'on' : ''}">${l}</button>`).join('')}</div></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${h ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-seg]').addEventListener('click', (e) => { if (!e.target.dataset.val) return; kind = e.target.dataset.val; el.querySelectorAll('[data-seg] button').forEach((b) => b.classList.toggle('on', b === e.target)); });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.del(L.LSP, h.id); close(); });
    el.querySelector('[data-ok]').onclick = async () => {
      const name = el.querySelector('[name=name]').value.trim(), from = el.querySelector('[name=from]').value, to = el.querySelector('[name=to]').value || null;
      if (!name || !from) { ui.toast('Περιγραφή και ημερομηνία'); return; }
      await store.put(L.LSP, h?.id || null, { type: 'hol', name, from, to, kind }); close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}

// ---------------- all students (also the ones who stopped) ----------------
export const allView = {
  html() {
    const t = today(); const list = L.students();
    const act = list.filter((s) => L.isActive(s)), old = list.filter((s) => !L.isActive(s));
    const row = (s) => { const b = L.balance(s.id); return `<div class="item" data-go="#/lessons/s/${esc(s.id)}"><div class="dot">${esc(L.label(s).slice(0, 1))}</div>
      <div class="grow"><div class="t">${esc(L.label(s))}</div><div class="s">${s.start ? 'από ' + dFull(s.start) : ''}${s.end ? ' έως ' + dFull(s.end) : ''} · ${eur(L.priceAt(s, t).price)}/${hoursTxt(L.priceAt(s, t).dur)}</div></div>
      <div class="amt ${b > 0.005 ? 'neg' : ''}">${Math.abs(b) < 0.005 ? '✓' : eur(b)}</div></div>`; };
    return `<div class="top">${back()}<span class="grow"></span><a class="btn sm" href="#/lessons/edit/new">+ Νέος</a></div>
    ${linkAllHtml()}
    <h2>Τώρα (${act.length})</h2><div class="list">${act.map(row).join('') || '<div class="item muted">—</div>'}</div>
    ${(() => {   // όσοι σταμάτησαν: ανά σχολική χρονιά (Ιούνιος → Ιούνιος), η πιο πρόσφατη ανοιχτή
      if (!old.length) return '';
      const by = new Map(); for (const st of old) { const y = L.yearOf(st.end || st.start || t); if (!by.has(y)) by.set(y, []); by.get(y).push(st); }
      return [...by].sort((a, b) => b[0] - a[0]).map(([y, l], i) => { l.sort((a, b) => (L.balance(b.id) > 0.005) - (L.balance(a.id) > 0.005) || L.label(a).localeCompare(L.label(b), 'el'));
        return `<details ${i === 0 ? 'open' : ''} style="margin-top:12px"><summary><h2 style="display:inline">Σταμάτησαν ${y}–${String(y + 1).slice(2)} (${l.length})</h2></summary><div class="list" style="margin-top:6px">${l.map(row).join('')}</div></details>`; }).join('');
    })()}
    ${(() => {
      const ar = L.archive(); if (!ar.length) return '';
      const ys = [...new Set(ar.map((s) => s.archived))].sort((a, b) => b - a);
      return `<h2>Παλιές χρονιές (από τα Excel)</h2>` + ys.map((y) => { const l = ar.filter((s) => s.archived === y);
        return `<details class="more"><summary>${L.yLabel(y)} · ${l.length} ▾</summary><div class="list">${l.map((s) => `<div class="item" data-go="#/lessons/s/${esc(s.id)}"><div class="dot">${esc(s.full.slice(0, 1))}</div>
          <div class="grow"><div class="t">${esc(s.full)}</div><div class="s">${dFull(s.start)} – ${dFull(s.end)}${s.price ? ' · ' + eur(s.price) + '/ώρα' : ''}</div></div>
          <div class="amt muted">${eur(L.lessons({ stu: s.id }).reduce((a, x) => a + x.v, 0))}</div></div>`).join('')}</div></details>`; }).join('');
    })()}`;
  },
  mount(root, p, ui) { bindBack(root, ui); bindLinkAll(root, ui); root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.go))); },
};
export { lessonSheet, addDays, DSHORT };

// ---------------- instructions ----------------
export const helpView = {
  html() {
    const Q = (q, a) => `<details class="card help"><summary><b>${q}</b></summary><div style="margin-top:8px">${a}</div></details>`;
    return `<div class="top">${back()}<span class="grow"></span></div>
    ${Q('Έγινε το μάθημα όπως κάθε εβδομάδα', 'Δεν κάνεις τίποτα. Τα μαθήματα του προγράμματος μετράνε μόνα τους (εκτός από τις αργίες).')}
    ${Q('Δεν έγινε / έγινε με άλλες ώρες', 'Πάτα το μάθημα (στην αρχική των μαθημάτων ή στο ημερολόγιο της καρτέλας). Άλλες ώρες → Αποθήκευση· δεν έγινε → 🗑 Διαγραφή. Ρωτάει: μόνο αυτό, αυτό και τα επόμενα, ή όλα.')}
    ${Q('Έκτακτο μάθημα / αναπλήρωση', '«+ Μάθημα» → μαθητής, ημερομηνία, ώρες, ώρα έναρξης. Ή πάτα μια κενή μέρα στο ημερολόγιο του μαθητή.')}
    ${Q('Αλλαγή ημέρας ή ώρας για πάντα', 'Καρτέλα μαθητή → «Πρόγραμμα κάθε εβδομάδα» → πάτα τη γραμμή → άλλαξε ημέρα/ώρες → Αποθήκευση → «Από το επόμενο και πέρα». Τα προηγούμενα μαθήματα μένουν όπως ήταν. Δεύτερη μέρα την εβδομάδα: «Προσθήκη ημέρας».')}
    ${Q('«✓» στο μάθημα', 'Σημαίνει ότι το μάθημα έγινε — όχι ότι πληρώθηκε. Πάτα ένα μάθημα για άλλες ώρες ή διαγραφή (αν δεν έγινε). Τα ακυρωμένα του προγράμματος φαίνονται διαγραμμένα. Η διάρκεια φαίνεται «(αντί …)» μόνο όταν διαφέρει από το πρόγραμμα· αλλαγή ώρας μόνο δεν σημειώνεται.')}
    ${Q('«💶 Πλήρωσε;» και πώς πληρώνει κάθε μαθητής', 'Στον μαθητή → «Πώς πληρώνει». Με το μάθημα: μετά από κάθε μάθημα σε ρωτάει «πλήρωσε;». Με τον μήνα: στο τελευταίο μάθημα του μήνα και, αν δεν πληρώσει, σε κάθε επόμενο μάθημα. Τότε διαλέγεις μόνο τον μήνα, όλα ως εκείνη τη μέρα ή άλλο ποσό. Αν δεν έχει γίνει μάθημα δεν ρωτάει. Με ένα «ναι» μπαίνει το έσοδο και ξεχρεώνεται. Με «Όχι ακόμα» ξαναρωτάει σε 3 μέρες (με τον μήνα: στο επόμενο μάθημα).')}
    ${Q('Συγχρονισμός με το Google Calendar', 'Γίνεται μόνος του, και προς τις δύο μεριές. Ό,τι αλλάζεις στο ημερολόγιο περνάει στην εφαρμογή (έναν μήνα πίσω και έναν μπροστά), και ό,τι αλλάζεις σε μάθημα εδώ γράφεται στο ημερολόγιο. Μάθημα που δεν θα γίνει παίρνει εκεί «❌», δεν σβήνεται. Οι αργίες δεν γράφονται στο ημερολόγιο. Συμβάν που επαναλαμβάνεται κάθε εβδομάδα ή κάθε δεύτερη εβδομάδα γίνεται το πρόγραμμα του μαθητή: μπαίνει, αλλάζει και σταματάει μόνο του, από σήμερα και πέρα.')}
    ${Q('💬 Μηνύματα (SMS)', 'Για μαθητές με κινητό: αύριο, αλλαγές, ακυρώσεις, χρέη. Πάτα τη γραμμή «Μηνύματα» για να ανοίξει. 📨 ανοίγει το SMS έτοιμο · ✏️ αλλάζεις κείμενο ή παραλήπτη · ✕ δεν χρειάζεται.')}
    ${Q('Πληρωμή', '«+ Πληρωμή» → μαθητής → ποσό (προτείνει όσα χρωστάει) → Καταχώριση. Μπαίνει μία φορά: ξεχρεώνει τον μαθητή και φαίνεται στα έσοδα (Ιδιαίτερα). Ή από «Νέα → Έσοδο → Ιδιαίτερα» διαλέγοντας μαθητή.')}
    ${Q('Γρήγορη επεξεργασία μαθητή', 'Κράτα πατημένο το όνομά του, όπου κι αν φαίνεται, και ανοίγουν κατευθείαν τα στοιχεία του.')}
    ${Q('Αλλαγή τιμής', 'Καρτέλα μαθητή → Επεξεργασία → νέα τιμή ή διάρκεια → «Από αυτή την ημερομηνία» (τα παλιά μαθήματα κρατούν την παλιά τιμή) ή «Για όλα» (αν ήταν λάθος).')}
    ${Q('Νέος μαθητής', '«+ Μαθητής» → όνομα, τιμή, διάρκεια → μετά βάζεις την ημέρα του στο πρόγραμμα.')}
    ${Q('Σταμάτησε ένας μαθητής', 'Δεν χρειάζεται τίποτα: όταν δεν έχει πρόγραμμα ούτε μαθήματα για ενάμιση μήνα, πάει μόνος του στους «Παλιούς» (εκτός αν χρωστάει). Αν θες, σταμάτα το πρόγραμμά του ή βάλε «Σταμάτησε» στην Επεξεργασία.')}
    ${Q('Μισθός', '«Νέα → Έσοδο → Μισθός» (ή Μισθοί → «Πληρώθηκα μισθό») με την ημερομηνία που μπήκαν τα χρήματα. Στο «Αφορά μήνα» διάλεξε τον μήνα — αν γράψεις «Μισθός Οκτωβρίου» στην περιγραφή, διαλέγεται μόνος του. Μετράει στον μήνα που αφορά, και στα οικονομικά και στα στατιστικά.')}
    ${Q('Νέα χρονιά (Ιούνιος)', 'Δεν υπάρχει αλλαγή αρχείων ούτε πάγωμα: η χρονιά (16/6 → 15/6) και οι αργίες βγαίνουν από τις ημερομηνίες. Το παλιό πρόγραμμα λήγει μόνο του. Το νέο μπαίνει μόνο του από τα επαναλαμβανόμενα του ημερολογίου. Τον Σεπτέμβριο, όσοι έχουν εκεί μεμονωμένα μαθήματα την ίδια μέρα και ώρα βγαίνουν σε κάρτα με έτοιμο το νέο πρόγραμμα, και πατάς «Ναι». Βάζεις μόνο τους νέους μαθητές. Χρωστούμενα μεταφέρονται μόνα τους.')}
    ${Q('Αργίες', 'Υπολογίζονται μόνες τους κάθε χρονιά (μαζί με το Πάσχα). Αργίες → «+ Δική μου αργία» για δικές σου διακοπές· πάτα μια αυτόματη για να μην ισχύει.')}`;
  },
  mount(root, p, ui) { bindBack(root, ui); },
};
