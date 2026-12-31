// #/sitter — 🧸 Φύλαξη παιδιού: ήρθε / έφυγε, ώρες, πληρωμές. Στην Αρχική: μόνο όσο είναι εδώ, ο χρόνος που μετράει και «Έφυγε»
import { PA, PB, oN } from '../who.js';
import { esc, eur, today, dShort, dFull, monthLabel, parseAmount, readLink } from '../util.js';
import * as store from '../store.js';
import * as native from '../native.js';
import * as S from '../sitter.js';
import * as SC from '../sitcal.js';
import * as X from '../calendar.js';
import { categories } from '../ledger.js';
import { sheet, afterSheet, hoursTxt } from './lessons/ui.js';
import { ICON } from './common.js';
import { done } from '../done.js';
import { syncedThisSession } from '../main.js';

let tab = 'hours', setup = false;
const dur = (m) => (m ? hoursTxt(m / 60) : '0΄');
const clock = (m) => `${Math.floor(Math.max(0, m) / 60)}:${String(Math.max(0, m) % 60).padStart(2, '0')}`;
const live = (v) => { const m = Math.max(0, S.since(v)); return [clock(m), eur((m * v.rate) / 60)]; };
const cm = (x) => String(x ?? '').replace('.', ',');
const lost = (v) => { const m = S.since(v); return m < 0 || m >= 16 * 60; };      // ξεχάστηκε ανοιχτή: την ώρα τη λέει ο χρήστης
const seg = (name, opts, val) => `<div class="seg" data-seg="${name}">${opts.map(([k, l]) => `<button type="button" data-val="${esc(k)}" class="${k === val ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

// ---- ο χρόνος που μετράει: αλλάζουν μόνο τα νούμερα, όχι η σελίδα ----
let tick = null;
function run() {
  clearInterval(tick); tick = null; if (!document.querySelector('[data-sit-t]')) return;
  tick = setInterval(() => {
    const l = document.querySelectorAll('[data-sit-t]'); if (!l.length) { clearInterval(tick); tick = null; return; }
    for (const el of l) { const v = S.openVisits().find((x) => x.id === el.dataset.sitT); if (!v) continue; const [t, a] = live(v); el.textContent = t; const b = el.parentElement.querySelector('[data-sit-a]'); if (b) b.textContent = a; }
  }, 2000);
}
const hereCard = (v) => { const n = S.conf()?.name || '', [t, a] = live(v);
  return `<div class="card" style="border-left:4px solid var(--teal)"><div class="row"><b class="grow" style="overflow-wrap:anywhere">🧸 ${esc(n)}</b><button class="btn sm ghost" data-sit-ed="${esc(v.id)}">${v.d === today() ? '' : `${dShort(v.d)}, `}από τις ${v.t1} ✎</button></div>
    <div class="row" style="align-items:baseline;margin:6px 0 10px"><span class="big grow" data-sit-t="${esc(v.id)}">${t}</span><span class="mid" data-sit-a>${a}</span></div>
    <button class="btn primary" style="width:100%" data-sit-out="${esc(v.id)}">Έφυγε ${esc(oN(n))}</button>
    ${v.au ? `<button class="btn ghost" style="width:100%;margin-top:6px" data-sit-not="${esc(v.id)}">Δεν ήρθε</button>` : ''}</div>`; };
const inBtn = () => `<button class="btn primary" style="width:100%;margin-bottom:12px;padding:16px 14px" data-sit-in>🧸 Ήρθε ${esc(oN(S.conf().name))}</button>`;
/** Αρχική: μόνο όσο είναι εδώ. Το «Ήρθε» πατιέται από την εφαρμογή της ή από το widget */
export const homeCard = () => (S.conf() ? S.openVisits().map(hereCard).join('') : '');
/** «Έφυγε»: κλείνει τον χρόνο και βγάζει το ποσό· αν είχε ήδη κλείσει και δεν πληρώθηκε, ξαναδείχνει την πληρωμή */
async function leave(ui, id) {
  const v = S.visits().find((x) => x.id === id); if (!v) return;
  if (v.t2) { if (S.unpaid().some((x) => x.id === id)) paySheet(ui, id); return; }
  if (lost(v)) { visitSheet(ui, v, 'Τι ώρα έφυγε;'); return; }
  if (S.since(v) < S.SHORT) {                                                         // λάθος πάτημα: ούτε ώρες, ούτε έξοδο, ούτε γεγονός
    const { d, t1, rate, note, ge, au } = v; await store.del(S.SP, id, { quiet: true });
    ui.toast(`Πολύ μικρή διάρκεια, κάτω από ${S.SHORT} λεπτά. Δεν καταγράφηκε.`, 8000, { label: 'Αναίρεση', fn: () => store.put(S.SP, id, { type: 'sv', d, t1, t2: null, rate, note, ge, au }) }); return;
  }
  await store.put(S.SP, id, { t2: S.nowHM() }); paySheet(ui, id);
}
let calT = null;
const toCal = () => { clearTimeout(calT); calT = setTimeout(() => SC.push(), 3000); };      // και ό,τι έκλεισε ο άλλος, μόλις έρθει με τον συγχρονισμό
toCal();
// 📅 ο χρόνος από το ημερολόγιο: αφού έρθουν πρώτα οι αλλαγές των άλλων συσκευών, για να μη ξεκινήσει κάτι που ήδη έκλεισε
setInterval(() => { if (document.visibilityState === 'visible' && store.state.user && !document.querySelector('.sheet-bg') && (syncedThisSession() || window.__ui?.sync().offline)) SC.auto(); }, 5000);
store.on(() => { native.sitter(); if (SC.todo().length || SC.gone().length) toCal(); });               // το widget ακολουθεί κάθε αλλαγή, και χωρίς ίντερνετ
export function bindHome(root, ui) {
  const on = (sel, fn) => root.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
  on('[data-sit-in]', async (b) => {
    b.disabled = true; const id = await S.arrive(); if (!id) { ui.render(); return; }
    ui.toast('Ο χρόνος μετράει', 5000, { label: 'Αναίρεση', fn: () => store.del(S.SP, id, { quiet: true }) });
  });
  on('[data-sit-out]', async (b) => { b.disabled = true; await leave(ui, b.dataset.sitOut); b.disabled = false; });
  on('[data-sit-not]', (b) => store.del(S.SP, b.dataset.sitNot));      // ξεκίνησε από το ημερολόγιο, αλλά δεν ήρθε: ούτε ώρες ούτε χρήματα
  on('[data-sit-ed]', (b) => visitSheet(ui, S.visits().find((x) => x.id === b.dataset.sitEd)));
  on('[data-sit-pay]', () => paySheet(ui));
  run();
}

// ---- μία φορά: μέρα, ήρθε, έφυγε ----
function visitSheet(ui, v = null, title = '') {
  const gv = v && S.given(v), paid = v && (gv || v.cov), rate = v?.rate ?? S.conf().rate;
  sheet(`<div class="mid" style="margin-bottom:10px">${title || (v ? 'Διόρθωση ωρών' : 'Νέες ώρες')}</div>
    <label class="f"><span>Μέρα</span><input type="date" name="d" max="${today()}" value="${esc(v?.d || today())}"></label>
    <div class="grid2"><label class="f"><span>Ήρθε</span><input type="time" name="t1" value="${esc(v?.t1 || '')}"></label><label class="f"><span>Έφυγε</span><input type="time" name="t2" value="${esc(v?.t2 || '')}"></label></div>
    <div class="grid2"><label class="f"><span>€ την ώρα</span><input name="rate" inputmode="decimal" data-nocalc autocomplete="off" value="${esc(cm(rate))}"></label><label class="f"><span>Σημείωση</span><input name="note" autocomplete="off" maxlength="120" value="${esc(v?.note || '')}"></label></div>
    <div class="note center" data-sum></div>
    ${paid ? `<div class="small muted" style="margin-top:8px">${gv ? `Δόθηκαν <b>${eur(gv.a)}</b>${gv.n > 1 ? ` για ${gv.n} φορές μαζί` : ''}.` : 'Είναι πληρωμένη.'} Αν αλλάξουν οι ώρες, η διαφορά μπαίνει στο υπόλοιπο.</div>` : ''}
    ${paid ? '' : '<button class="btn primary" data-pay>Αποθήκευση και πληρωμή</button>'}<button class="btn ${paid ? 'primary' : ''}" data-ok>Αποθήκευση</button>
    ${v ? '<button class="btn ghost" style="color:var(--red)" data-del>Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`).value.trim();
    const read = () => ({ d: g('d'), t1: g('t1').slice(0, 5), t2: g('t2').slice(0, 5) || null, rate: parseAmount(g('rate')), note: g('note') || null });
    const upd = () => { const x = read(); el.querySelector('[data-sum]').innerHTML = S.minutes(x) && x.rate > 0 ? `${dur(S.minutes(x))} · <b>${eur(S.value(x))}</b>${S.overnight(x) ? '<br>Έφυγε μετά τα μεσάνυχτα' : ''}` : x.t1 && !x.t2 ? 'Είναι ακόμα εδώ' : '–'; };
    el.addEventListener('input', upd); el.addEventListener('change', upd); upd();
    let busy = false;
    const save = async (thenPay) => {
      if (busy) return; const x = read();
      const bad = !x.d || x.d > today() ? 'Διάλεξε μέρα ως σήμερα' : !S.okTime(x.t1) ? 'Λείπει η ώρα που ήρθε' : !(x.rate > 0) ? 'Λείπει η τιμή της ώρας' : !x.t2 && (thenPay || x.d !== today()) ? 'Λείπει η ώρα που έφυγε' : x.t2 && S.minutes(x) < S.SHORT ? `Πολύ μικρή διάρκεια, κάτω από ${S.SHORT} λεπτά` : '';
      if (bad) { ui.toast(bad); return; }
      busy = true;
      const o = x.t2 && S.overlap({ ...x, id: v?.id });
      if (o && !(await ui.confirm(`Υπάρχουν ήδη ώρες ${dShort(o.d)}, ${o.t1}–${o.t2}, που πέφτουν πάνω σε αυτές. Να γραφτούν και αυτές;`, 'Να γραφτούν', false))) { busy = false; return; }
      const id = await store.put(S.SP, v?.id || null, { type: 'sv', ...x }); close();
      if (thenPay) afterSheet(() => paySheet(ui, id)); else ui.toast('Αποθηκεύτηκε ✓');
    };
    el.querySelector('[data-ok]').onclick = () => save(false); el.querySelector('[data-pay]')?.addEventListener('click', () => save(true));
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      const p = S.ownPay(v);
      if (paid && !(await ui.confirm(p ? `Θα σβηστούν οι ώρες και το έξοδο ${eur(p.a)}.` : gv ? `Τα ${eur(gv.a)} πλήρωσαν και άλλες φορές, άρα το έξοδο μένει. Ό,τι αναλογεί σε αυτή μένει ως προπληρωμή.` : 'Καλύφθηκε από προπληρωμή. Αν σβηστεί, τα χρήματα μένουν ως προπληρωμή.', 'Διαγραφή'))) return;
      close(); await SC.remove([v], p);
    });
  });
}

// ---- πληρωμή: τι βγάζουν οι ώρες, τι δίνουμε τελικά ----
/** left: η φορά που μόλις έκλεισε με το «Έφυγε» */
function paySheet(ui, left = null) {
  const list = S.unpaid(), old = S.carry(), n = S.conf()?.name || S.TITLE, me = store.state.user, cats = categories('Έξοδο'), cat0 = S.category();
  const pick = new Set(list.map((v) => v.id)); let payer = me === PB ? PB : PA, keep = null, busy = false;
  const chosen = () => list.filter((v) => pick.has(v.id)), due = () => S.dueFor(chosen());
  const just = left && list.find((v) => v.id === left);
  sheet(`<div class="mid" style="overflow-wrap:anywhere">${just ? `Έφυγε ${esc(oN(n))}` : `Πληρωμή · ${esc(n)}`}</div>
    <div style="margin:8px 0">${list.map((v) => `<label class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">${list.length > 1 ? `<input type="checkbox" data-v="${esc(v.id)}" checked style="width:20px;height:20px;flex:none">` : ''}<span class="grow">${dShort(v.d)}, ${v.t1}–${v.t2}<br><span class="small muted">${dur(S.minutes(v))} × ${eur(v.rate)}</span></span><b>${eur(S.value(v))}</b></label>`).join('')}
      ${Math.abs(old) > 0.004 ? `<div class="row" style="padding:8px 0"><span class="grow">${old > 0 ? 'Υπόλοιπο από πριν' : 'Προπληρωμένα'}</span><b>${eur(old)}</b></div>` : ''}</div>
    <div data-pay-box><label class="f"><span>Τελικό ποσό</span><input class="amount" name="a" inputmode="decimal" autocomplete="off"></label>
    <div class="chips" data-rounds style="justify-content:center;margin-bottom:10px"></div>
    <div data-diff></div>
    <label class="f"><span>Πλήρωσε</span></label><div style="margin:-6px 0 10px">${seg('payer', [[PA, PA], [PB, PB]], payer)}</div>
    <div class="grid2"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" max="${today()}" value="${today()}"></label>
    <label class="f"><span>Κατηγορία</span><select name="cat">${[...new Set([cat0, ...cats])].map((c) => `<option ${c === cat0 ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
    <div class="small muted center">Μπαίνει στα κοινά έξοδα, μισά-μισά</div>
    <button class="btn primary" data-ok>Πληρώθηκε</button></div>
    <div data-cov hidden><div class="note center">Καλύπτεται από όσα έχετε προπληρώσει</div><button class="btn primary" data-cover>Εντάξει, χωρίς νέο έξοδο</button></div>
    <button class="btn" data-no>${list.length ? 'Θα πληρωθεί αργότερα' : 'Άκυρο'}</button>${just ? '<button class="btn ghost" data-still>↶ Είναι ακόμα εδώ</button><button class="btn ghost" style="color:var(--red)" data-wrong>Λάθος πάτημα, να μη γραφτεί</button>' : ''}`, (el, close) => {
    const A = el.querySelector('[name=a]'), amt = () => parseAmount(A.value);
    const diff = () => {
      const a = amt(), d = due(), x = a == null ? 0 : Math.round((a - d) * 100) / 100, box = el.querySelector('[data-diff]');
      el.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', Number(b.dataset.r) === a));
      if (Math.abs(x) < 0.005 || !(a > 0)) { box.innerHTML = ''; return; }
      const forced = d <= 0, k = forced || (keep ?? S.keepDiff(a, d));
      box.innerHTML = `<div class="note" style="margin-bottom:10px"><div style="margin-bottom:${forced ? 0 : 8}px">${forced ? `Προπληρωμή <b>${eur(x)}</b>` : `<b>${eur(Math.abs(x))}</b> ${x > 0 ? 'παραπάνω' : 'λιγότερα'} από ${eur(d)}. ${k ? (x > 0 ? 'Μετράνε στην επόμενη πληρωμή.' : 'Θα τα χρωστάμε.') : 'Δεν μένει υπόλοιπο.'}`}</div>${forced ? '' : seg('keep', [['', 'Στρογγυλοποίηση'], ['1', 'Μένει στο υπόλοιπο']], k ? '1' : '')}</div>`;
      box.querySelectorAll('[data-val]').forEach((b) => { b.onclick = () => { keep = !!b.dataset.val; diff(); }; });
    };
    const reset = () => {                    // άλλες φορές = άλλο ποσό
      const d = due(), cov = d <= 0 && chosen().length > 0; keep = null;
      el.querySelector('[data-pay-box]').hidden = cov; el.querySelector('[data-cov]').hidden = !cov;
      A.value = d > 0 ? cm(d.toFixed(2).replace(/\.00$/, '')) : '';
      const l = d > 0 ? S.rounds(d) : []; el.querySelector('[data-rounds]').innerHTML = l.length > 1 ? l.map((x) => `<button type="button" class="chip" style="padding:9px 14px" data-r="${x}">${eur(x).replace(',00', '')}</button>`).join('') : '';
      el.querySelectorAll('[data-r]').forEach((b) => { b.onclick = () => { A.value = cm(b.dataset.r); keep = null; diff(); }; });
      diff();
    };
    A.addEventListener('input', diff); A.addEventListener('blur', () => setTimeout(diff, 0)); reset();
    el.querySelectorAll('[data-v]').forEach((c) => { c.onchange = () => { if (c.checked) pick.add(c.dataset.v); else pick.delete(c.dataset.v); reset(); }; });
    el.querySelectorAll('[data-seg=payer] button').forEach((b) => { b.onclick = () => { payer = b.dataset.val; el.querySelectorAll('[data-seg=payer] button').forEach((x) => x.classList.toggle('on', x === b)); }; });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-still]')?.addEventListener('click', async () => { close(); await store.put(S.SP, left, { t2: null }); });
    el.querySelector('[data-wrong]')?.addEventListener('click', async () => { close(); await SC.remove([S.visits().find((v) => v.id === left)]); });
    el.querySelector('[data-cover]').onclick = async () => { if (busy) return; busy = true; const l = chosen(); close(); await S.cover(l); ui.toast('Καλύφθηκε από την προπληρωμή ✓'); };
    el.querySelector('[data-ok]').onclick = async () => {
      if (busy) return; const a = amt(), d = el.querySelector('[name=d]').value, cat = el.querySelector('[name=cat]').value;
      if (!(a > 0)) { ui.toast('Λείπει το ποσό'); return; } if (!d || d > today()) { ui.toast('Διάλεξε μέρα ως σήμερα'); return; }
      busy = true; const w = due(), k = w <= 0 || (Math.abs(a - w) > 0.004 && (keep ?? S.keepDiff(a, w)));
      await S.pay({ list: chosen(), a, payer, d, cat, keep: k }); close();
      done({ kind: 'Έξοδο', a, icon: ICON[cat] || '🧸', what: n, note: 'στα κοινά έξοδα' });
    };
  });
}

// ---- παλιές πληρωμές που είναι ήδη στα έξοδα ----
function oldSheet(ui) {
  let q = ''; const pick = new Set(S.oldOnes().map((r) => r.id)), all = new Map();
  sheet(`<div class="mid">Παλιές πληρωμές</div><div class="small muted" style="margin:4px 0 10px">Είναι ήδη στα έξοδα. Μπαίνουν και στο ιστορικό, χωρίς να μετρήσουν δεύτερη φορά.</div>
    <label class="f"><span>Αναζήτηση στα έξοδα</span><input name="q" autocomplete="off"></label><div data-l></div>
    <button class="btn primary" data-ok></button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const ok = el.querySelector('[data-ok]'), sel = () => [...all.values()].filter((r) => pick.has(r.id));
    const foot = () => { const l = sel(); ok.disabled = !l.length; ok.textContent = l.length ? `Στο ιστορικό: ${l.length}, σύνολο ${eur(l.reduce((s, r) => s + (r.a || 0), 0))}` : 'Διάλεξε πληρωμές'; };
    const draw = () => {
      const l = S.oldOnes(q); for (const r of l) all.set(r.id, r);
      const kept = q ? sel().filter((r) => !l.includes(r)) : [];
      el.querySelector('[data-l]').innerHTML = [...kept, ...l.slice(0, 300)].map((r) => `<label class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-v="${esc(r.id)}" ${pick.has(r.id) ? 'checked' : ''} style="width:20px;height:20px;flex:none"><span class="grow" style="overflow-wrap:anywhere">${esc(r.desc || r.cat || '')}<br><span class="small muted">${dFull(r.d)} · ${esc(r.payer || '')}${r.note ? ` · ${esc(r.note)}` : ''}</span></span><b style="white-space:nowrap">${eur(r.a)}</b></label>`).join('') || '<div class="note center">Δεν βρέθηκε κάτι</div>';
      el.querySelectorAll('[data-v]').forEach((c) => { c.onchange = () => { if (c.checked) pick.add(c.dataset.v); else pick.delete(c.dataset.v); foot(); }; }); foot();
    };
    el.querySelector('[name=q]').addEventListener('input', (e) => { q = e.target.value.trim(); draw(); }); draw();
    el.querySelector('[data-no]').onclick = close;
    ok.onclick = async () => { ok.disabled = true; const l = sel(); close(); await S.adopt(l); ui.toast(l.length === 1 ? 'Μπήκε 1 πληρωμή ✓' : `Μπήκαν ${l.length} πληρωμές ✓`); };
  });
}

// ---- σελίδα ----
const months = (l) => { const m = new Map(); for (const x of l) (m.get(x.d.slice(0, 7)) || m.set(x.d.slice(0, 7), []).get(x.d.slice(0, 7))).push(x); return [...m]; };
function setupHtml() {
  const c = S.conf();
  return `<div class="card"><label class="f"><span>${c ? 'Όνομα' : 'Πώς λένε την κοπέλα που κρατάει το παιδί;'}</span><input name="nm" maxlength="30" autocomplete="off" value="${esc(c?.name || '')}"></label>
    <label class="f"><span>${c ? '€ την ώρα' : 'Πόσα € παίρνει την ώρα;'}</span><input name="rate" inputmode="decimal" data-nocalc autocomplete="off" value="${esc(cm(c?.rate))}"></label>
    ${c ? '<div class="small muted" style="margin-bottom:10px">Η νέα τιμή ισχύει από την επόμενη φορά. Οι παλιές ώρες μένουν όπως είναι.</div>' : ''}
    ${c && X.ready() ? `<label class="f"><span>Ημερολόγιο</span><select name="cal"><option value="">Κανένα</option>${X.visible(true).map((x) => `<option value="${esc(x.id)}" ${x.id === SC.cal() ? 'selected' : ''}>${esc(X.nm(x))}</option>`).join('')}</select></label>
    <div class="small muted" style="margin-bottom:10px">Όταν φεύγει, οι ώρες γράφονται εκεί. Αν υπάρχει ήδη γεγονός με το όνομα εκείνη τη μέρα, διορθώνεται αυτό. Στην ώρα του ο χρόνος ξεκινάει μόνος του.</div>` : ''}
    <button class="btn primary" style="width:100%" data-conf>Αποθήκευση</button>${c ? '<button class="btn ghost" style="width:100%;margin-top:6px" data-unset>Άκυρο</button>' : ''}</div>`;
}
/** τι λέει το κοινό ημερολόγιο: η επόμενη φορά, και όσες πέρασαν χωρίς να γραφτούν ώρες */
function planHtml() {
  const x = SC.next(), row = (y, r) => `<div class="row"><span class="grow">📅 ${dShort(y.d)}, ${y.t1}–${y.t2}</span><span class="small muted">${r}</span></div>`;
  return `${x ? `<div class="card">${row(x, 'επόμενη φορά')}</div>` : ''}${SC.missed().map((y) => `<div class="card">${row(y, 'χωρίς ώρες εδώ')}<div class="grid2" style="margin-top:10px"><button class="btn" data-plan="${esc(y.id)}">Ήρθε</button><button class="btn ghost" data-planno="${esc(y.id)}">Δεν ήρθε</button></div></div>`).join('')}`;
}
function hoursHtml() {
  const by = S.paidBy(), l = [...S.closed(), ...S.olds()].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)), mins = (x) => (x.sith ? S.guess(x) : S.minutes(x)), val = (x) => (x.sith ? x.a || 0 : S.shown(x, by));
  const more = (v) => { const g = S.given(v, by); return !g ? '' : g.n > 1 ? `<div class="s">δόθηκαν ${eur(g.a)} για ${g.n} φορές μαζί</div>` : Math.abs(g.a - S.value(v)) > 0.004 ? `<div class="s">από τις ώρες έβγαινε ${eur(S.value(v))}</div>` : ''; };
  return `<button class="btn" style="width:100%;margin-bottom:12px" data-new>+ Ώρες με το χέρι</button>
    ${l.length ? months(l).map(([m, vs]) => `<div class="row" style="margin:14px 2px 6px"><b class="grow">${monthLabel(m)}</b><span class="small muted">${vs.some((v) => v.sith) ? '≈ ' : ''}${dur(vs.reduce((s, v) => s + mins(v), 0))} · <b>${eur(vs.reduce((s, v) => s + val(v), 0))}</b></span></div>
      <div class="list">${vs.map((v) => (v.sith ? `<div class="item" data-tx="${esc(v._sp)}/${esc(v.id)}"><div class="grow"><div class="t">${dShort(v.d)}</div><div class="s">≈ ${dur(S.guess(v))} · εκτίμηση από το ποσό</div></div><div class="right"><div class="amt">${eur(v.a)}</div><div class="small pos">✓ πληρώθηκε</div></div></div>` : `<div class="item" data-visit="${esc(v.id)}"><div class="grow"><div class="t">${dShort(v.d)}</div><div class="s">${v.t1}–${v.t2} · ${dur(S.minutes(v))}${v.note ? ` · 📝 ${esc(v.note)}` : ''}</div>${more(v)}</div><div class="right"><div class="amt">${eur(val(v))}</div><div class="small ${by.has(v.id) || v.cov ? 'pos' : 'neg'}">${by.has(v.id) ? '✓ πληρώθηκε' : v.cov ? '✓ προπληρωμένη' : 'απλήρωτη'}</div></div></div>`)).join('')}</div>`).join('') : '<div class="card muted">Καμία φορά ακόμα</div>'}`;
}
function paysHtml() {
  const l = S.payments(), n = S.oldOnes().length;
  return `<button class="btn" style="width:100%;margin-bottom:12px" data-old>Παλιές πληρωμές από τα έξοδα${n ? ` (${n})` : ''}</button>
    ${l.length ? months(l).map(([m, ps]) => `<div class="row" style="margin:14px 2px 6px"><b class="grow">${monthLabel(m)}</b><b class="small muted">${eur(ps.reduce((s, p) => s + (p.a || 0), 0))}</b></div>
      <div class="list">${ps.map((p) => { const r = S.rounding(p); return `<div class="item" data-tx="${esc(p._sp)}/${esc(p.id)}"><div class="grow"><div class="t">${dShort(p.d)}/${p.d.slice(0, 4)} · ${esc(p.payer || '')}</div><div class="s sx">${p.sith ? `≈ ${dur(S.guess(p))} · εκτίμηση` : `ώρες ${eur(p.sitd)}${Math.abs(r) > 0.004 ? ` · στρογγυλοποίηση ${r > 0 ? '+' : '−'}${eur(Math.abs(r))}` : ''}${p.sitk ? ' · η διαφορά στο υπόλοιπο' : ''}`}${p.note ? ` · ${esc(p.note)}` : ''}</div></div>
        <div class="amt">${eur(p.a)}</div>${p.sith ? `<button class="btn sm ghost" data-un="${esc(p.id)}" aria-label="Εκτός ιστορικού">✕</button>` : ''}</div>`; }).join('')}</div>`).join('') : '<div class="card muted">Καμία πληρωμή ακόμα</div>'}`;
}
// πάτημα στο widget: η δουλειά γίνεται μία φορά και η διεύθυνση γυρίζει στη σκέτη σελίδα
let acting = null, after = null;
async function act(h, ui) {
  if (acting === h) return; acting = h;
  const { k, ok } = readLink(h), [what, id] = k.split('/');
  if (ok && what === 'in' && id && await S.arrive(id)) ui.toast('Ο χρόνος μετράει', 5000, { label: 'Αναίρεση', fn: () => store.del(S.SP, id, { quiet: true }) });
  if (ok && what === 'out' && id) { await SC.ensure(id); after = id; }
  ui.replace('#/sitter');
}
export default {
  get live() { return !!S.conf() && !setup; },          // όχι ξανασχεδίαση πάνω σε μισή φόρμα
  keepScroll: true,
  html() {
    const c = S.conf(), top = (r = '') => `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow" style="overflow-wrap:anywhere">🧸 ${esc(c?.name || S.TITLE)}</h1>${r}</div>`;
    if (!c || setup) return top() + setupHtml();
    const t = today(), b = S.balance(), o = S.openVisits(), M = S.totals(`${t.slice(0, 7)}-01`, t), Y = S.totals(`${t.slice(0, 4)}-01-01`, t);
    return `${top('<button class="btn sm ghost" data-set aria-label="Ρυθμίσεις">⚙️</button>')}${o.length ? o.map(hereCard).join('') : inBtn() + planHtml()}${SC.err ? `<div class="card small neg">📅 Δεν γράφτηκε στο ημερολόγιο: ${esc(SC.err)}</div>` : ''}
      <div class="card"><div class="row"><div class="grow"><div class="small muted">${b < -0.004 ? 'Έχουμε προπληρώσει' : 'Χρωστάμε'}</div><div class="big ${b > 0.004 ? 'neg' : ''}" data-bal>${eur(Math.abs(b))}</div></div><button class="btn ${b > 0.004 ? 'primary' : ''}" data-sit-pay>${b > 0.004 ? 'Πληρωμή' : 'Προπληρωμή'}</button></div>
        <table class="t" style="margin-top:10px"><tr><th></th><th class="r">Ώρες</th><th class="r">Αξία</th><th class="r">Πληρώσαμε</th></tr>
        ${[[monthLabel(t.slice(0, 7)).split(' ')[0], M], [t.slice(0, 4), Y]].map(([l, x]) => `<tr><td>${l}</td><td class="r">${x.est ? '≈ ' : ''}${clock(x.min)}</td><td class="r">${eur(x.val)}</td><td class="r"><b>${eur(x.paid)}</b></td></tr>`).join('')}</table>${Y.est ? '<div class="small muted" style="margin-top:8px">≈ με εκτίμηση ωρών για τις παλιές πληρωμές</div>' : ''}</div>
      <div class="tabs" data-tabs>${[['hours', 'Ώρες'], ['pays', 'Πληρωμές']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      ${tab === 'hours' ? hoursHtml() : paysHtml()}`;
  },
  mount(el, [link], ui) {
    if (link) { act(link, ui); return; }
    acting = null; if (after) { const id = after; after = null; setTimeout(() => leave(ui, id), 80); }
    const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = (e) => fn(b, e); });
    on('[data-back]', () => { if (setup) { setup = false; ui.render(); } else ui.go('#/apps'); });
    on('[data-set]', () => { setup = true; ui.render(); }); on('[data-unset]', () => { setup = false; ui.render(); });
    on('[data-conf]', async () => {
      const name = el.querySelector('[name=nm]').value.trim(), rate = parseAmount(el.querySelector('[name=rate]').value);
      if (!name) { ui.toast('Λείπει το όνομα'); return; } if (!(rate > 0)) { ui.toast('Λείπει η τιμή της ώρας'); return; }
      const cs = el.querySelector('[name=cal]'); if (cs && cs.value !== SC.cal()) await SC.setCal(cs.value);
      await S.saveConf(name, rate); setup = false; ui.render();
    });
    if (!S.conf() || setup) return;
    bindHome(el, ui);
    on('[data-tab]', (b) => { tab = b.dataset.tab; ui.render(); });
    on('[data-plan]', async (b) => { b.disabled = true; const x = SC.missed().find((y) => y.id === b.dataset.plan); if (x) paySheet(ui, await SC.past(x)); }); on('[data-planno]', (b) => SC.sayNo(b.dataset.planno));
    on('[data-new]', () => visitSheet(ui)); on('[data-old]', () => oldSheet(ui));
    on('[data-visit]', (b) => visitSheet(ui, S.visits().find((x) => x.id === b.dataset.visit)));
    on('[data-un]', async (b, e) => { e.stopPropagation(); const p = S.payments().find((x) => x.id === b.dataset.un); if (p && await ui.confirm('Να βγει από το ιστορικό; Το έξοδο μένει όπως είναι.', 'Να βγει', false)) await S.unadopt(p); });
    on('[data-tx]', (b) => ui.go(`#/edit/${b.dataset.tx}`));
  },
};
