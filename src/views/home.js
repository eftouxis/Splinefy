import { PA, PB, KID, AB, ON, oN, ton, ston } from '../who.js';
import { esc, eur, today, addDays, monthLabel, dShort, MONTHS_GEN, parseAmount } from '../util.js';
import { choresCard, bindTicks } from './chores.js';
import { medsCard, bindMeds } from './meds.js';
import { movements, debt, totals, catMoves, fx, dueList } from '../ledger.js';
import { dueCard, bindDue } from './paydue.js';
import { state } from '../store.js';
import * as store from '../store.js';
import { sheet, afterSheet, notesCard, bindNotes, confirmCard, bindConfirm } from './lessons/ui.js';
import { itemHtml, bindEdit, ICON, newest } from './common.js';
import { syncBadge, syncedThisSession, lst } from '../main.js';
import * as LS from '../lessons.js';
import { coming } from '../namedays.js';
import * as PP from '../people.js';
import * as PL from '../plan.js';
import * as K from '../cars.js';
import { remDone, remSnooze, odoSheet } from './cars.js';
import * as TD from '../tidy.js';
import * as TR from '../trash.js';
import * as O2 from '../office.js';
import { tsOf } from '../hlc.js';
import * as H from '../health.js';
import { weatherTop, bindWeather } from './weather.js';
import { homeCard as sitCard, bindHome as bindSit } from './sitter.js';
import { homeCard as calExpCard, bindPay as bindCalExp } from './calexp.js';

let viewSel = null, monthOff = 0;
const LS_KEY = 'homePer';
let per = (() => { try { return localStorage.getItem(LS_KEY) || 'm'; } catch (_) { return 'm'; } })();
let rFrom = null, rTo = null;
const RECENT = 5;
const PERS = [['d', 'Μέρα'], ['w', 'Εβδομάδα'], ['m', 'Μήνας'], ['y', 'Έτος'], ['r', 'Διάστημα']];
const dd = (s) => `${s.slice(8)}/${s.slice(5, 7)}`;
/** the chosen period: {from, to, label, cur(=includes today)} */
function period(t) {
  if (per === 'd') { const d = addDays(t, monthOff); return { from: d, to: d, label: `${dShort(d)}/${d.slice(2, 4)}`, cur: monthOff === 0 }; }
  if (per === 'w') { const wd = (new Date(t + 'T12:00').getDay() + 6) % 7; const a = addDays(t, -wd + 7 * monthOff), b = addDays(a, 6); return { from: a, to: b, label: `${dd(a)} – ${dd(b)}/${b.slice(2, 4)}`, cur: monthOff === 0 }; }
  if (per === 'y') { const y = Number(t.slice(0, 4)) + monthOff; return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), cur: monthOff === 0 }; }
  if (per === 'r') { const a = rFrom || `${t.slice(0, 7)}-01`, b = rTo || t; return { from: a <= b ? a : b, to: a <= b ? b : a, label: '', cur: false }; }
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + monthOff);
  const mk = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`; const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return { from: `${mk}-01`, to: `${mk}-${last}`, label: monthLabel(mk), cur: monthOff === 0 };
}
/** Έσοδα / Έξοδα / Διαφορά της περιόδου → Κινήσεις με το ίδιο διάστημα (και μόνο έσοδα ή μόνο έξοδα) */
const hl = (from, to, kind) => lst({ q: '', from, to, ...(kind ? { kind } : {}), view: viewSel === 'Κοινά' ? 'home' : 'mine' });
/**
 * «Πού πήγαν» / «Από πού ήρθαν»: μία λωρίδα για όλο το ποσό και από κάτω όλες οι κατηγορίες με ποσοστό και διαφορά από πέρσι.
 * Τα 12 χρώματα μπαίνουν με τη σειρά των ποσών. Περισσότερα έξοδα από πέρσι = κόκκινο, περισσότερα έσοδα = πράσινο.
 */
const HUES = 12;
let back = null;      // άνοιξε κίνηση από κατηγορία: με την επιστροφή η Αρχική ξαναπάει εκεί που ήταν
function splitHtml(kind, all, prev) {
  const sum = all.reduce((a, [, v]) => a + v, 0), col = (i) => `var(--c${(i % HUES) + 1})`;
  return `<div class="sp-bar">${all.map(([, v], i) => `<i style="flex:${(v / sum).toFixed(4)} 0 0;background:${col(i)}"></i>`).join('')}</div>`
    + all.map(([c, v], i) => {
      const pv = prev.get(c) || 0, dlt = v - pv, up = dlt > 0, sg = up ? '+' : '−', pc = Math.round((v / sum) * 100);
      return `<div class="row sp-row" data-hcat="${kind}|${esc(c)}"><span class="sp-ic" style="background:${col(i)}">${ICON[c] || '•'}</span><span class="grow">${esc(c)}</span><span class="sp-a"><span class="small muted">${pc || '&lt;1'}%</span><b>${eur(v)}</b></span>
      <span class="small sp-d ${up === (kind === 'Έσοδο') ? 'pos' : 'neg'}">${!pv ? '<span class="muted">νέο</span>' : Math.abs(dlt) < 0.005 ? '<span class="muted">ίδιο</span>' : `${up ? '▲' : '▼'} ${sg}${eur(Math.abs(dlt))}<br><span style="opacity:.8">${sg}${Math.round(Math.abs(dlt) / pv * 100)}%</span>`}</span></div>`;
    }).join('');
}
/** πάτημα σε κατηγορία: οι κινήσεις της σε φύλλο πάνω από την Αρχική, για να μη χάνεται η θέση στη σελίδα */
function catSheet(ui, kind, cat, from, to) {
  const t = today(), rows = catMoves(movements(), viewSel, from, to, kind, cat).sort((a, b) => newest(a.r, b.r));
  const d = (x) => `${dd(x)}/${x.slice(2, 4)}`;
  sheet(`<div class="row"><b class="grow mid">${ICON[cat] || '•'} ${esc(cat)}</b><b class="mid ${kind === 'Έσοδο' ? 'pos' : ''}">${eur(rows.reduce((a, x) => a + x.v, 0))}</b></div>
    <div class="small muted" style="margin:2px 0 8px">${from === to ? d(from) : `${d(from)} – ${d(to)}`} · ${rows.length === 1 ? '1 κίνηση' : `${rows.length} κινήσεις`}</div>
    <div style="margin:0 -16px">${rows.map(({ r, v }) => itemHtml(r, { showDate: true, today: t, amt: v })).join('')}</div>
    <button class="btn" data-x>Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-x]').addEventListener('click', close);
    el.querySelectorAll('[data-edit]').forEach((b, i) => b.addEventListener('click', () => { const { stu } = rows[i].r; close(); afterSheet(() => { back = { y: window.scrollY, t: Date.now() }; ui.go(stu ? `#/lessons/s/${stu}` : `#/edit/${b.dataset.edit}`); }); }));
  });
}
const yb = (s) => `${Number(s.slice(0, 4)) - 1}${s.slice(4)}`;

export default {
  live: true,
  html() {
    const me = state.user; const t = today();
    viewSel = [me, 'Κοινά'].includes(viewSel) ? viewSel : me;
    const list = movements();
    const d = debt(list);
    const owe = d.aMinusShare;
    const debtTxt = owe >= 0 ? `${ON(PB)} χρωστάει ${ston(PA)}` : `${ON(PA)} χρωστάει ${ston(PB)}`;
    // month
    const P = period(t); const from = P.from, to = P.to > t ? t : P.to;          // never count the future (planned recurring items)
    const nDays = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1);
    const cur = totals(list, viewSel, from, to);
    const lyFrom = yb(from), lyTo = yb(to);
    const ly = totals(list, viewSel, lyFrom, lyTo);
    const cats = [...cur.byCat.entries()].filter(([c, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const incs = [...cur.byInc.entries()].filter(([c, v]) => v > 0.004).sort((a, b) => b[1] - a[1]);
    const views = [me, 'Κοινά'];
    // upcoming (14 days): recurring + one-off entries with a future date
    const up = list.filter((r) => !r.skipped && r.d > t && r.d <= addDays(t, 14)).sort((a, b) => (a.d < b.d ? -1 : 1));
    // everything I take part in: I paid, it was for me, shared, «Και οι 2», παιδί (Α keeps his money) — also recurring ones that came today
    const mine = (r) => r.payer === me || r.for === me || r.for === 'Κοινό' || r.payer === 'Και οι 2' || (me === PA && (r.for === KID || r.payer === KID)) || (r.kind === 'Έσοδο' && !r.for && r.payer === me);
    // μέσα στην κάρτα της περιόδου: τώρα = οι πιο πρόσφατες, παλιότερη περίοδος = οι τελευταίες της· «Κοινά» = μόνο κοινές
    const recent = list.filter((r) => !r.skipped && r.d <= t && (P.cur || (r.d >= from && r.d <= to)) && (viewSel === 'Κοινά' ? r.kind !== 'Μεταφορά' && fx(r).O === 'Κοινό' : mine(r))).sort(newest).slice(0, RECENT);
    const lessons = list.filter((r) => r.cat === 'Ιδιαίτερα' && r.kind === 'Έσοδο' && r.d >= `${t.slice(0, 7)}-01` && r.d <= t && (me === PA));
    const lessonSum = lessons.reduce((s, r) => s + (r.a || 0), 0);
    return `
    ${syncBadge()}${weatherTop()}
    <div class="grid3 quick" style="margin-bottom:12px">
      <a class="btn red" href="#/add/exp">− Έξοδο</a><a class="btn green" href="${O2.hasOffice() ? '#/office/in/new' : '#/add/inc'}">${O2.hasOffice() ? '+ Πελάτης' : '+ Έσοδο'}</a><a class="btn blue" href="#/add/trf">⇄ Μεταφορά</a>
    </div>
    ${sitCard()}${LS.hasLessons() ? feastCard(t) : ''}${tidyCard()}${dueCard(dueList(false))}${clashCard()}${syncedThisSession() ? otherCard() + newsCard(t) : ''}${me === PA && LS.hasLessons() ? confirmCard() + notesCard() : ''}${ofcRecCard()}${calExpCard()}${medsCard()}${choresCard()}${carCard()}${roomCard()}
    <div class="card" data-range="${from}|${to}">
      <div class="seg per" style="margin-bottom:10px">${PERS.map(([k, l]) => `<button class="${k === per ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div>
      ${per === 'r' ? `<div class="grid2"><label class="f"><span>Από</span><input type="date" name="rf" value="${from}"></label><label class="f"><span>Έως</span><input type="date" name="rt" value="${P.to}"></label></div>`
        : `<div class="row"><button class="btn sm ghost" data-m="-1">◀</button><div class="grow center mid">${P.label}${P.cur && per !== 'd' ? ' <span class="small muted">ως σήμερα</span>' : ''}</div>
        <button class="btn sm ghost" data-m="1" ${monthOff >= 0 ? 'disabled' : ''}>▶</button></div>`}
      <div class="chips" style="margin:8px 0 12px;justify-content:center">${views.map((v) => `<button class="chip ${v === viewSel ? 'on' : ''}" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="grid3 center">
        <div ${hl(from, to, 'Έσοδο')}><div class="small muted tap-h">Έσοδα</div><div class="mid pos">${eur(cur.inc)}</div></div>
        <div ${hl(from, to, 'Έξοδο')}><div class="small muted tap-h">Έξοδα</div><div class="mid neg">${eur(cur.exp)}</div></div>
        <div ${hl(from, to)}><div class="small muted tap-h">Διαφορά</div><div class="mid ${cur.diff < 0 ? 'neg' : 'pos'}">${eur(cur.diff)}</div></div>
      </div>
      <div class="small muted center" style="margin-top:6px">${nDays > 1 ? `${nDays} μέρες · έξοδα ${eur(cur.exp / nDays)} τη μέρα<br>` : ''}Ίδια περίοδος πέρσι: έσοδα ${eur(ly.inc)} · έξοδα ${eur(ly.exp)}</div>
      <div class="row" style="margin:16px 0 2px"><h2 class="grow" style="margin:0 2px">Τελευταίες κινήσεις</h2><a class="h-lnk" href="#/list">όλες ›</a></div>
      <div style="margin:0 -14px">${recent.map((r) => (r.stu ? itemHtml(r, { showDate: true, today: t }).replace(/data-edit="[^"]*"/, `data-stu="${esc(r.stu)}"`) : itemHtml(r, { showDate: true, today: t }))).join('') || '<div class="item muted">Καμία</div>'}</div>
    </div>
    ${LS.hasLessons() ? lessonsCard(lessonSum) : ''}
    ${cats.length || incs.length ? `<div class="card">
      ${cats.length ? `<h2 style="margin-top:2px">Πού πήγαν</h2>${splitHtml('Έξοδο', cats, ly.byCat)}` : ''}
      ${incs.length ? `<h2 style="margin-top:${cats.length ? 14 : 2}px">Από πού ήρθαν</h2>${splitHtml('Έσοδο', incs, ly.byInc)}` : ''}
    </div>` : ''}
    <h2>Έρχονται τις επόμενες 14 μέρες</h2>
    <div class="list">${up.length ? up.map((r) => itemHtml(r, { showDate: true, today: t })).join('') : '<div class="item muted">Τίποτα</div>'}</div>`;
  },
  mount(root, p, ui) {
    if (back) { const { y, t } = back; back = null; if (Date.now() - t < 3e5) queueMicrotask(() => window.scrollTo(0, y)); }      // μετά το scrollTo(0, 0) του render
    H.linkMedLogs();                                   // «💊 Φάρμακο» για αγωγή που τρέχει → ✓ στη δόση της
    bindConfirm(root, ui); bindWeather(root, ui);
    root.querySelectorAll('[data-hcat]').forEach((el) => el.addEventListener('click', () => {
      const [kind, cat] = el.dataset.hcat.split('|'), [a, b] = root.querySelector('[data-range]').dataset.range.split('|'); catSheet(ui, kind, cat, a, b);
    }));
    const stay = () => { const y = window.scrollY; ui.render(); window.scrollTo(0, y); };      // αλλαγή περιόδου ή ατόμου: η σελίδα μένει εκεί που ήταν
    root.querySelectorAll('[data-per]').forEach((b) => b.addEventListener('click', () => { per = b.dataset.per; monthOff = 0; try { localStorage.setItem(LS_KEY, per); } catch (_) { /* private mode */ } stay(); }));
    root.querySelectorAll('[name=rf],[name=rt]').forEach((el) => el.addEventListener('change', () => { if (!el.value) return; if (el.name === 'rf') rFrom = el.value; else rTo = el.value; stay(); }));
    root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { monthOff = Math.min(0, monthOff + Number(b.dataset.m)); stay(); }));
    root.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { viewSel = b.dataset.v; stay(); }));
    root.querySelector('[data-seeno]')?.addEventListener('click', async () => { await setSeen(SEEN_O, String(Date.now())); await setSeen(`${SEEN_O}_x`, ''); ui.render(); });
    root.querySelectorAll('[data-dis]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation(); const v = b.dataset.dis, i = v.indexOf('|'); const k = v.slice(0, i), id = v.slice(i + 1);
      if (k === SEEN) {                // επαναλαμβανόμενο: ✓ = πληρώθηκε σήμερα → η κίνηση παίρνει τη σημερινή ημερομηνία
        const r = movements().find((x) => x.id === id);
        if (r && r.rec && r.d < today()) { await store.put(r._sp, id, { type: 'recx', d: today() }); ui.toast(`${r.desc || r.cat}: μπήκε με σημερινή ημερομηνία ✓`); }
      }
      await disAdd(k, id); ui.render();
    }));
    root.querySelectorAll('[data-clash]').forEach((b) => b.addEventListener('click', async () => {
      const [i, back] = b.dataset.clash.split('|'), x = clash[i]; if (!x) return; b.disabled = true;
      if (back) { if (await store.restore(x.t)) ui.toast('Επανήλθε ✓'); } else { await TR.settle(x); ui.toast('Μένει σβησμένο ✓'); }
    }));
    root.querySelector('[data-tidy]')?.addEventListener('click', async (e) => { e.stopPropagation(); e.target.disabled = true; const n = await TD.moveMine(); ui.toast(`${n} κινήσεις πήγαν στα Προσωπικά ✓`); });
    root.querySelector('[data-seen]')?.addEventListener('click', async (e) => { e.stopPropagation(); await setSeen(SEEN, today()); await setSeen(`${SEEN}_x`, ''); ui.render(); });
    root.querySelectorAll('[data-crem]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const [a, id] = b.dataset.crem.split('|'); (a === 'done' ? remDone : a === 'odo' ? odoSheet : remSnooze)(ui, id); }));
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.go)));
    bindNotes(root, ui); bindTicks(root, ui); bindMeds(root, ui); bindCalExp(root, ui); bindSit(root, ui);
    root.querySelectorAll('[data-stu]').forEach((el) => el.addEventListener('click', () => ui.go(`#/lessons/s/${el.dataset.stu}`)));   // πληρωμή μαθήματος → η καρτέλα του μαθητή
    bindEdit(root, ui); bindDue(root, ui, () => dueList(false));
  },
};
/** 🎉 ποιος μαθητής ή γονιός γιορτάζει ή έχει γενέθλια σήμερα και τις επόμενες 3 μέρες */
function feastCard(t) {
  const l = coming(3, t); if (!l.length) return '';
  const when = (d) => (d === t ? '<b>σήμερα</b>' : d === addDays(t, 1) ? 'αύριο' : dShort(d)), dm = (d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  const txt = (x) => (x.k === 'bday' ? `έχει γενέθλια${x.age ? `, γίνεται ${x.age}` : ''}` : `γιορτάζει${x.also.length ? ` <span class="muted">(ή ${x.also.map(dm).join(', ')})</span>` : ''}`);
  return `<div class="card" style="border-left:4px solid var(--amber)"><b>🎉 Γιορτές και γενέθλια</b>
    ${l.map((x) => `<div class="row" style="margin-top:8px;gap:8px;align-items:baseline;cursor:pointer${x.d === t ? '' : ';opacity:.75'}" data-stu="${esc(x.stu)}"><span class="grow" style="overflow-wrap:anywhere">${x.k === 'bday' ? '🎂' : '🎉'} <b>${esc(x.who)}</b> ${txt(x)}${x.k === 'par' ? `<br><span class="small muted">${x.kids.length > 1 ? 'παιδιά' : 'παιδί'}: ${x.kids.map(esc).join(', ')}</span>` : ''}</span><span class="small" style="flex:none">${when(x.d)}</span></div>`).join('')}</div>`;
}
const SEEN_O = 'seenOther';
/** «OK» on a news card counts on every device of the same person: kept in their personal space (synced), and on this device */
const seenRec = () => store.records('pref', [PL.goalSpace()]).find((r) => r.id === 'seen') || {};
function getSeen(k) { let loc = null; try { loc = localStorage.getItem(k); } catch (_) { /* */ } const sy = seenRec()[k] || null; if (!loc) return sy; if (!sy) return loc; return (k === SEEN_O ? Number(sy) > Number(loc) : sy > loc) ? sy : loc; }
async function setSeen(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* */ } try { await store.put(PL.goalSpace(), 'seen', { type: 'pref', [k]: v }); } catch (_) { /* */ } }
/** κρυμμένα μία-μία (✓ σε μία γραμμή) — μέχρι το επόμενο «OK για όλα» */
const disIds = (k) => new Set(String(getSeen(`${k}_x`) || '').split(',').filter(Boolean));
const disAdd = (k, id) => setSeen(`${k}_x`, [...disIds(k), id].join(','));
const icoBtns = (k, id, edit) => `<span class="row" style="gap:4px;flex:none">${edit ? `<button class="btn sm ghost" data-go="${edit}" title="Επεξεργασία" style="width:auto;padding:5px 9px;color:var(--ink);display:inline-flex"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>` : ''}<button class="btn sm ghost" data-dis="${k}|${esc(id)}" title="Εντάξει" style="width:auto;padding:4px 9px;font-size:15px">✓</button></span>`;
let clash = [];
/** σβήστηκε από τη μία συσκευή ενώ η άλλη το άλλαζε */
function clashCard() {
  clash = TR.clashes(); if (!clash.length) return '';
  return `<div class="card" style="border-left:4px solid var(--red)"><b>Σβήστηκε, αλλά άλλαξε μετά</b>${clash.slice(0, 5).map((x, i) => `<div style="margin-top:8px"><div style="overflow-wrap:anywhere">${esc(TR.title(x.t))}</div>
    <div class="small muted">${x.by && x.ed && x.by !== x.ed ? `Το έσβησε ${esc(oN(x.by))} και το άλλαξε ${esc(oN(x.ed))}` : 'Σβήστηκε από μία συσκευή και άλλαξε από άλλη'}</div>
    <div class="row" style="margin-top:6px;gap:8px"><button class="btn sm grow" data-clash="${i}|1">Επαναφορά</button><button class="btn sm ghost grow" data-clash="${i}|">Να μείνει σβησμένο</button></div></div>`).join('')}</div>`;
}
/** what the other one added or changed since I last looked (after sync) */
function otherCard() {
  const me = state.user; let seen = 0;
  seen = Number(getSeen(SEEN_O) || 0); if (!seen) { setSeen(SEEN_O, String(Date.now())); return ''; }
  const l = [];
  for (const sp of store.visibleSpaces()) for (const r of (store.state.data[sp.id]?.recs.values() || [])) {
    if (!['tx', 'rec'].includes(r.type) || !r._u || r._u === me || tsOf(r._m) <= seen) continue;
    if (r._x && r.type === 'tx') {                    // a removal that does not touch me (e.g. the other moved their own item to their personal space) is not news
      const f = fx(r, '9999-12-31'); const mine = me === PA ? f.Q : f.S;
      if (Math.abs(mine || 0) < 0.005 && Math.abs((f.P || 0) - (f.Q || 0)) < 0.005) continue;
    }
    l.push({ r, sp: sp.id, isNew: tsOf(r._t?.type) > seen, del: !!r._x });
  }
  const hl = healthNews(seen, me);
  const dx = disIds(SEEN_O); for (let i = l.length - 1; i >= 0; i--) if (dx.has(`${l[i].r.id}~${l[i].r._m}`)) l.splice(i, 1);
  for (let i = hl.length - 1; i >= 0; i--) if (dx.has(hl[i].key)) hl.splice(i, 1);
  if (!l.length && !hl.length) return '';
  l.sort((a, b) => (tsOf(b.r._m) - tsOf(a.r._m)));
  const who = me === PA ? ton(PB) : ton(PA);
  // each line: ✏️ = open it to fix something (the change then shows up as news on the other's device)
  const line = ({ r, sp, isNew, del }) => `<div class="row" style="margin-top:4px;gap:8px;align-items:flex-start"><span class="grow" ${del ? '' : `data-nav="${r.type === 'rec' ? '#/rec' : '#/edit'}/${esc(sp)}/${esc(r.id)}"`}>${del ? '🗑 διαγράφηκε' : isNew ? '➕' : '✏️'} ${esc(r.desc || r.name || r.cat || '')} <b>${eur(r.a)}</b> <span class="muted">· ${r.type === 'rec' ? 'επαναλαμβανόμενο' : (r.d || '').split('-').reverse().join('/')} · ${esc(r.payer || '')}${r.for && r.for !== r.payer ? ' → ' + esc(r.for === 'Κοινό' ? AB : r.for) : ''}</span></span>${icoBtns(SEEN_O, `${r.id}~${r._m}`, del ? null : `${r.type === 'rec' ? '#/rec' : '#/edit'}/${esc(sp)}/${esc(r.id)}`)}</div>`;
  const hline = (x) => `<div class="row" style="margin-top:4px;gap:8px;align-items:flex-start"><span class="grow" data-nav="${x.hash}">${x.txt}</span>${icoBtns(SEEN_O, x.key, null)}</div>`;
  return `<div class="card" style="border-left:4px solid var(--teal)"><div class="row"><b class="grow">🔔 Από ${who} (${l.length + hl.length})</b><button class="btn sm" data-seeno title="Εντάξει για όλα">OK για όλα</button></div>
    <div class="small" style="margin-top:6px">${hl.slice(0, 8).map(hline).join('')}${l.slice(0, 10).map(line).join('')}${l.length > 10 ? `<div style="margin-top:4px">… και ${l.length - 10} ακόμα</div>` : ''}</div></div>`;
}
/** 🌡️💊 υγεία: πυρετός / φάρμακο / συμβάν που έγραψε ο άλλος, και δόσεις φαρμάκων που σημείωσε (✓) — για να ξέρει ο ένας τι έκανε ο άλλος όταν το παιδί είναι άρρωστο */
function healthNews(seen, me) {
  const out = []; const hm = (t) => String(t || '').slice(11, 16); const dm = (t) => { const d = String(t || '').slice(0, 10); return d === today() ? '' : `${d.slice(8, 10)}/${d.slice(5, 7)} `; };
  const kid = (r) => { const ps = H.profiles(); if (ps.length < 2) return ''; const p = ps.find((x) => x.id === H.childOf(r)); return p ? ` · ${esc(H.firstName(p))}` : ''; };
  const num = (v) => String(v ?? '').replace('.', ',');
  let recs = []; try { recs = store.records('hlog', ['shared']); } catch (_) { /* */ }
  for (const r of recs) {
    if (!['temp', 'med', 'sym'].includes(r.k) || !r._cu || r._cu === me || tsOf(r._t?.type) <= seen) continue;
    const what = r.k === 'temp' ? `🌡️ μέτρησε <b>${esc(num(r.val))}°C</b>` : r.k === 'med' ? `💊 έδωσε <b>${esc(r.title || 'φάρμακο')}</b>${r.val != null && r.val !== '' ? ` ${esc(num(r.val))} ${esc(r.unit || '')}` : ''}` : `🤒 έγραψε <b>${esc(r.title || String(r.text || '').slice(0, 40) || 'συμβάν')}</b>`;
    out.push({ at: tsOf(r._t.type), key: `${r.id}~${r._m}`, hash: `#/health/log/${esc(H.childOf(r))}`, txt: `${what}${kid(r)} <span class="muted">· ${dm(r.t)}${hm(r.t)}</span>` });
  }
  let meds = []; try { meds = store.records('med', ['shared']); } catch (_) { /* */ }
  for (const m of meds) {
    const ts = Math.max(tsOf(m._t?.given || '0'), tsOf(m._t?.taken || '0'));
    if (!m._u || m._u === me || ts <= seen) continue;
    const last = [...(m.given || []), ...Object.values(m.taken || {})].map(String).sort().pop();
    out.push({ at: ts, key: `${m.id}~${m._m}`, hash: '#/meds', txt: `💊 ✓ έδωσε δόση <b>${esc(m.name || 'φάρμακο')}</b>${m.who ? ` · ${esc(String(m.who).split(/\s+/)[0])}` : ''}${last ? ` <span class="muted">· ${dm(last.replace(' ', 'T'))}${hm(last.replace(' ', 'T'))}</span>` : ''}` });
  }
  return out.sort((a, b) => b.at - a.at);
}
function tidyCard() {
  const m = TD.misplaced(); const n = m.tx.length + m.rec.length; if (!n) return '';
  const other = state.user === PA ? ton(PB) : ton(PA);
  return `<div class="card" style="border-left:4px solid #e0a030"><b>🔒 ${n} προσωπικές σου κινήσεις φαίνονται και στ${other.slice(1)}</b>
    <div class="small muted" style="margin:4px 0 8px">Είναι παλιές ή επαναλαμβανόμενες κινήσεις που αφορούν μόνο εσένα (${m.rec.length ? `π.χ. ${esc(m.rec[0].name)}` : 'πλήρωσες εσύ, για σένα'}) αλλά είναι στο Κοινό. Μετακινούνται στα Προσωπικά — τα ποσά και τα «ποιος χρωστάει» δεν αλλάζουν.</div>
    <button class="btn sm primary" data-tidy>Μεταφορά στα Προσωπικά</button></div>`;
}
/** Β: πάγια γραφείου που ήρθαν και περιμένουν ✓ (η επιβεβαίωση γίνεται στο Γραφείο) */
function ofcRecCard() {
  if (!O2.hasOffice()) return ''; const d = O2.recDue(); if (!d.length) return '';
  return `<div class="card" data-go="#/office" style="cursor:pointer;border-left:4px solid var(--teal)"><div class="row"><b class="grow">↻ Πάγια γραφείου για ✓ (${d.length})</b><span class="muted">›</span></div>
    <div class="small muted" style="margin-top:4px">${d.slice(0, 4).map((r) => `${esc(r.desc)} ${eur(r.a)}`).join(' · ')}${d.length > 4 ? ' …' : ''}</div></div>`;
}
const SEEN = 'seenUntil';
/** recurring items that went in by themselves since the last visit (on this device) */
function newsCard(t) {
  const seen = getSeen(SEEN); if (!seen) { setSeen(SEEN, t); return ''; }
  if (!seen || seen >= t) return '';
  const dx = disIds(SEEN); const l = movements().filter((r) => r.rec && !r.man && !r.skipped && r.d > seen && r.d <= t && !dx.has(r.id)).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!l.length) { try { localStorage.setItem(SEEN, t); } catch (_) { /* */ } return ''; }
  return `<div class="card" style="border-left:4px solid var(--teal)"><div class="row"><b class="grow">🔔 Καταχωρίστηκαν μόνα τους (${l.length})</b><button class="btn sm" data-seen title="Εντάξει για όλα">OK για όλα</button></div>
    <div class="small" style="margin-top:6px">${l.slice(0, 8).map((r) => `<div class="row" style="margin-top:4px;gap:8px;align-items:center"><span class="grow" data-nav="#/edit/${esc(r._sp)}/${esc(r.id)}">${dShort(r.d)} · ${esc(r.desc || r.cat)} <b>${eur(r.a)}</b></span>${icoBtns(SEEN, r.id, `#/edit/${esc(r._sp)}/${esc(r.id)}`)}</div>`).join('')}${l.length > 8 ? `<div style="margin-top:4px">… και ${l.length - 8} ακόμα</div>` : ''}</div></div>`;
}
function roomCard() {
  const R = PL.room(); if (!R || R.level === 'ok') return '';           // on the home page only as a warning; the rest is in «Οφειλές»
  const col = R.level === 'over' ? 'var(--red)' : R.level === 'warn' ? '#e0a030' : 'var(--teal)';
  return `<div class="card" data-go="#/debts" style="cursor:pointer;border-left:4px solid ${col}">
    <div class="row"><b class="grow">🎯 Ξεχρέωμα & στόχοι</b><span class="muted">›</span></div>
    ${R.ps.map((s) => `<div class="small" style="margin-top:4px" data-nav="#/people/${esc(s.p.id)}">${esc(s.p.name)}: μένουν <b>${eur(s.debt)}</b> → τέλος ${PL.mLabel(s.end)} · ${s.due > 0.004 ? `δόση μήνα <b>${eur(s.due)}</b> ακόμα` : '<span class="pos">δόση ✓</span>'}</div>`).join('')}
    ${R.gs.map((x) => `<div class="small" style="margin-top:4px" data-nav="#/goals">${esc(x.g.name)}: <b>${eur(x.saved)}</b> / ${eur(x.g.target)}${x.end ? ` → ${PL.mLabel(x.end)}` : ''} · ${x.due > 0.004 ? `μήνα <b>${eur(x.due)}</b> ακόμα` : '<span class="pos">μήνας ✓</span>'}</div>`).join('')}
    <div style="margin-top:6px;color:${col};font-weight:700">${R.level === 'over' ? `⚠ Ξεπέρασες κατά ${eur(-R.free)} — κόψε έξοδα για να βγουν οι δόσεις` : R.level === 'warn' ? `⚠ Πρόσεχε: μπορείς να ξοδέψεις ακόμα μόνο ${eur(R.free)} αυτόν τον μήνα` : `Μπορείς να ξοδέψεις ακόμα ${eur(R.free)} αυτόν τον μήνα`}</div>
    <div class="small muted" style="margin-top:2px">= έσοδα ${eur(R.basis)}${R.basis > R.inc + 0.004 ? ' (μ.ο. 3 μηνών)' : ''} − έξοδα ${eur(R.exp)}${R.save ? ` − επενδύσεις/αποταμίευση ${eur(R.save)}` : ''} − δεσμευμένα ${eur(R.due)}</div></div>`;
}

function carCard() {
  const rs = K.reminders().filter((r) => (r.status === 'late' || r.status === 'soon') && !r.snoozed && !K.car(r.car)?.sold);
  const stale = K.kmStale(14);                       // υπενθύμιση ανά km: χωρίς km εδώ και 2 εβδομάδες δεν ξέρει πότε έρχεται
  if (!rs.length && !stale.length) return '';
  const btn = (a, id, l, t) => `<button class="btn sm ghost" data-crem="${a}|${esc(id)}" title="${t}" style="width:auto;padding:4px 9px;font-size:15px">${l}</button>`;
  const vs = [...rs.map((r) => K.car(r.car)), ...stale.map((x) => x.c)];
  const title = vs.every((c) => c?.vk === 'bike') ? '🚲 Υπενθυμίσεις ποδηλάτου' : vs.every((c) => !K.twoWheel(c)) ? '🚗 Υπενθυμίσεις αυτοκινήτου' : '🔧 Υπενθυμίσεις οχημάτων';
  const late = rs.some((r) => r.status === 'late');
  return `<div class="card" data-go="#/cars" style="cursor:pointer;border-left:4px solid ${late ? 'var(--red)' : rs.length ? '#e0a030' : 'var(--teal)'}"><div class="row"><b class="grow">${title}</b><span class="muted">›</span></div>
    ${rs.map((r) => `<div class="row small" style="margin-top:4px;gap:8px;align-items:center" data-nav="#/cars/${esc(r.car)}"><span class="grow">${esc(r.what)} · ${esc(K.car(r.car)?.name || '')} — <b class="${r.status === 'late' ? 'neg' : ''}">${r.kmLeft != null && r.kmLeft <= 0 ? `πέρασαν ${Math.round(-r.kmLeft)} km` : r.days == null || (r.kmLeft != null && !r.months && !r.until) ? `σε ${Math.round(r.kmLeft)} km` : r.days < 0 ? `${r.period ? 'έληξε' : 'πέρασε'} (${r.next.split('-').reverse().join('/')})` : r.days === 0 ? 'σήμερα' : `${r.period ? 'λήγει ' : ''}σε ${r.days} μέρες`}</b>${r.kmLeft != null && r.kmLeft > 0 && r.kmLeft < 1500 && r.days != null && (r.months || r.until) ? ` · ${Math.round(r.kmLeft)} km` : ''}</span>
      <span class="row" style="gap:4px;flex:none">${r.kmLeft != null && !r.period ? btn('odo', r.car, '+ km', 'Νέα km κοντέρ') : ''}${btn('snz', r.id, '💤', 'Αργότερα')}${btn('done', r.id, '✓', r.period ? 'Ανανεώθηκε' : 'Έγινε')}</span></div>`).join('')}
    ${stale.filter((x) => !rs.some((r) => r.car === x.c.id && r.kmLeft != null)).map((x) => `<div class="row small" style="margin-top:4px;gap:8px;align-items:center" data-nav="#/cars/${esc(x.c.id)}"><span class="grow">${K.icon(x.c)} Γράψε τα km · ${esc(x.c.name)} — <span class="muted">${x.d ? `τελευταία πριν ${x.days} μέρες` : 'δεν έχεις γράψει ακόμα'}</span></span>
      <span class="row" style="gap:4px;flex:none">${btn('odo', x.c.id, '+ km', 'Νέα km κοντέρ')}</span></div>`).join('')}</div>`;
}
function peopleCard() {
  const ps = PP.people().map((p) => ({ p, b: PP.total(p.id) })).filter((x) => Math.abs(x.b) > 0.005);
  return `<div class="card row" data-go="#/people" style="cursor:pointer"><div class="dot">🤝</div><div class="grow">
    <div class="small muted">Χρωστούμενα με άλλους</div>
    ${ps.length ? `<div class="small">${ps.map((x) => `<span data-nav="#/people/${esc(x.p.id)}">${esc(x.p.name)} <b class="${x.b > 0 ? 'pos' : 'neg'}">${x.b > 0 ? 'μου χρωστάει ' : 'χρωστάω '}${eur(Math.abs(x.b))}</b></span>`).join('<br>')}</div>` : '<div class="small muted">Όλα εντάξει — πάτα για αδερφή, μαμά, φίλους…</div>'}
    </div><div class="muted">›</div></div>`;
}
function lessonsCard(recv) {
  const t = today(); const has = LS.students().length;
  const debt = LS.students().map((s) => ({ s, b: LS.balance(s.id) })).filter((x) => x.b > 0.005).sort((a, b) => b.b - a.b);
  const owed = debt.reduce((a, x) => a + x.b, 0);
  const tl = LS.lessons({ from: t, to: t });
  return `<div class="card row" data-go="#/lessons" style="cursor:pointer"><div class="dot">📚</div><div class="grow">
    <div class="mid">${has ? `Μου χρωστάνε ${eur(owed)}` : 'Μαθήματα'}</div>
    ${debt.length ? `<div class="small">${debt.map((x) => `<span data-nav="#/lessons/s/${esc(x.s.id)}" style="padding:2px 0">${esc(LS.label(x.s))} <b class="neg">${eur(x.b)}</b></span>`).join(' · ')}</div>` : ''}
    ${has ? `<div class="small muted">${tl.length ? `Σήμερα: ${tl.map((l) => `<span data-nav="#/lessons/s/${esc(l.stu)}">${esc(LS.label(LS.student(l.stu)))}</span>`).join(', ')}` : 'Σήμερα κανένα μάθημα'}</div>` : ''}</div><div class="muted">›</div></div>`;
}
const INC = new Set(['Μισθός', 'Ιδιαίτερα', 'Πωλήσεις', 'Επιδόματα', 'Δώρο', 'Από οικογένεια', 'Ενοίκιο', 'Άλλο']);
function isIncomeCat(c) { return INC.has(c); }
export { fx };
