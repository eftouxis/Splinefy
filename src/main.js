import * as store from './store.js';
import * as sync from './sync.js';
import { CONFIG } from './config.js';
import * as native from './native.js';
import { esc } from './util.js';
import home from './views/home.js';
import form from './views/form.js';
import list from './views/list.js';
import settings from './views/settings.js';
import welcome, { prefill } from './views/welcome.js';
import * as W from './who.js';
import lessons from './views/lessons/index.js';
import { bindPress } from './views/lessons/press.js';
import rec from './views/rec.js';
import cats from './views/cats.js';
import stats from './views/stats.js';
import carsView from './views/cars.js';
import peopleView from './views/people.js';
import tripsView from './views/trips.js';
import billsView from './views/bills.js';
import investView from './views/invest.js';
import reconView from './views/recon.js';
import booksView from './views/books.js';
import foodView from './views/food.js';
import choresView from './views/chores.js';
import medsView from './views/meds.js';
import appsView from './views/apps.js';
import philView from './views/kid.js';
import healthView from './views/health.js';
import petView from './views/pet.js';
import gymView from './views/gym.js';
import wizardView from './views/wizard.js';
import phase10View from './views/phase10.js';
import duelView from './views/duel.js';
import sitterView from './views/sitter.js';
import cardsView from './views/cards.js';
import calView from './views/cal.js';
import calExpView from './views/calexp.js';
import payView, { take as takePays } from './views/pay.js';
import goalsView from './views/goals.js';
import trashView from './views/trash.js';
import * as TR from './trash.js';
import odebtView from './views/odebt.js';
import debtsView from './views/debts.js';
import coupleView from './views/couple.js';
import officeView from './views/office/index.js';
import { hasOffice } from './office.js';
import { hasLessons } from './lessons.js';
import { autoCalc } from './views/calc.js';
import { initDateFix } from './datefix.js';
import { decorate } from './season.js';
import { initKeys } from './keys.js';
import weatherView from './views/weather.js';

import { sheetHistory, sheetClosed, afterSheet, backPending, tr } from './views/lessons/ui.js';
const app = document.getElementById('app');
const nav = document.getElementById('nav');
const ROUTES = [
  [/^#?\/?$/, home, 'home'], [/^#\/add\/(exp|inc|trf)(?:\?.*)?$/, form, 'add'], [/^#\/edit\/([\w-]+)\/(.+)$/, form, 'add'],
  [/^#\/list(?:\/(.*))?$/, list, 'list'], [/^#\/settings$/, settings, 'settings'],
  [/^#\/lessons(?:\/(\w+))?(?:\/(.+))?$/, lessons, 'lessons'],
  [/^#\/rec(?:\/([\w-]+))?(?:\/(.+))?$/, rec, 'settings'], [/^#\/cats$/, cats, 'settings'], [/^#\/who$/, welcome, 'settings'],
  [/^#\/stats(?:\/(\w+))?(?:\/(.+))?$/, stats, 'stats'], [/^#\/cars(?:\/([\w-]+))?(?:\/(km))?$/, carsView, 'apps'], [/^#\/people(?:\/([\w-]+))?$/, peopleView, 'debts'],
  [/^#\/trips(?:\/(.+))?$/, tripsView, 'apps'], [/^#\/bills(?:\/(.+))?$/, billsView, 'apps'], [/^#\/inv$/, investView, 'apps'], [/^#\/recon$/, reconView, 'apps'], [/^#\/books(?:\/(b)\/([\w-]+))?$/, booksView, 'apps'], [/^#\/chores$/, choresView, 'apps'], [/^#\/food$/, foodView, 'apps'], [/^#\/meds(?:\/(.+))?$/, medsView, 'apps'], [/^#\/apps$/, appsView, 'apps'], [/^#\/cal(?:\/(new))?(?:\/(\d{4}-\d{2}-\d{2}))?$/, calView, 'apps'], [/^#\/calexp(?:\/(.+))?$/, calExpView, 'apps'], [/^#\/pay(?:\/(.+))?$/, payView, 'settings'], [/^#\/kid$/, philView, 'apps'], [/^#\/health(?:\/(\w+))?(?:\/([\w-]+))?$/, healthView, 'apps'], [/^#\/pet(?:\/(\w+))?$/, petView, 'apps'], [/^#\/gym(?:\/(\w+))?$/, gymView, 'apps'], [/^#\/wizard(?:\/(full))?$/, wizardView, 'apps'], [/^#\/phase10$/, phase10View, 'apps'], [/^#\/duel$/, duelView, 'apps'], [/^#\/sitter(?:\/(.+))?$/, sitterView, 'apps'], [/^#\/cards(?:\/([\w-]+))?(?:\/(\d+))?$/, cardsView, 'apps'], [/^#\/trash$/, trashView, 'settings'], [/^#\/weather$/, weatherView, 'home'], [/^#\/odebt(?:\/([^/]+))?$/, odebtView, 'debts'], [/^#\/goals$/, goalsView, 'apps'], [/^#\/debts$/, debtsView, 'debts'], [/^#\/couple$/, coupleView, 'debts'], [/^#\/office(?:\/(\w+))?(?:\/(.+))?$/, officeView, 'office'],
];
let current = null, syncState = { busy: false, msg: '', err: '', last: 0, fresh: false };
/** true once this app session has synced (or cannot sync): news cards wait for it, so an «OK» from another device is known first */
export const syncedThisSession = () => syncState.fresh || !!CONFIG.devServer;

/** μήνυμα κάτω: σύρσιμο αριστερά ή δεξιά το διώχνει, χωρίς να πατηθεί το κουμπί του («Αναίρεση») */
function swipeAway(t) {
  let id = null, x0 = 0, dx = 0, t0 = 0, drag = false, swiped = false;
  const move = (x, o) => { t.style.transform = `translateX(calc(-50% + ${x}px))`; t.style.opacity = o; };
  t.addEventListener('pointerdown', (e) => { if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return; id = e.pointerId; x0 = e.clientX; dx = 0; t0 = Date.now(); drag = swiped = false; t.style.transition = 'none'; });
  t.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return; dx = e.clientX - x0;
    if (!drag) { if (Math.abs(dx) < 10) return; drag = swiped = true; try { t.setPointerCapture(id); } catch (_) { /* */ } }
    move(dx, Math.max(0.3, 1 - Math.abs(dx) / 300));
  });
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; if (!drag) return;
    t.style.transition = 'transform .18s, opacity .18s';
    const far = Math.abs(dx) > 70 || (Math.abs(dx) > 30 && Date.now() - t0 < 250);      // μακριά, ή μικρό και γρήγορο
    if (e.type === 'pointercancel' || !far) { move(0, 1); return; }
    t.style.pointerEvents = 'none'; move(Math.sign(dx) * window.innerWidth, 0); setTimeout(() => t.remove(), 180);
  };
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
  t.addEventListener('click', (e) => { if (swiped) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true);
}

let waitTimer = null, waitEl = null;
const endWait = () => { clearTimeout(waitTimer); waitEl?.remove(); waitEl = null; };
export const ui = {
  go: (h) => afterSheet(() => { if (location.hash === h) render(); else location.hash = h; }),
  replace: (h) => afterSheet(() => location.replace(h)),        // αλλάζει σελίδα χωρίς νέα θέση στο ιστορικό
  back: () => afterSheet(() => (history.length > 1 ? history.back() : ui.go('#/'))),
  /** κάτι δεν πήγε καλά, κάτι λείπει, ή υπάρχει κουμπί (act). Για «έγινε, όλα καλά» → ok() */
  toast(msg, ms = 2200, act = null) {
    endWait();
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    if (act) { const b = document.createElement('button'); b.textContent = act.label; b.style.cssText = 'margin-left:12px;background:none;border:0;color:inherit;text-decoration:underline;font-weight:700'; b.onclick = () => { t.remove(); act.fn(); }; t.appendChild(b); }
    swipeAway(t); document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
    return t;
  },
  /** όλα πήγαν καλά: δεν λέει τίποτα, εκτός αν υπάρχει κουμπί («Αναίρεση») */
  ok(msg, ms, act = null) { endWait(); if (act) ui.toast(msg, ms, act); },
  /** δουλειά που ίσως αργήσει: φαίνεται μόνο αν δεν τελειώσει σε 1,5΄΄, και φεύγει με το επόμενο ok() ή toast() */
  wait(msg) { endWait(); waitTimer = setTimeout(() => { waitEl = ui.toast(msg, 30000); }, 1500); },
  confirm(text, okLabel = 'Ναι', danger = true, noLabel = 'Άκυρο') {
    return new Promise((res) => {
      const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg._close = () => { bg.remove(); res(false); }; sheetHistory(bg);
      bg.innerHTML = `<div class="sheet"><div class="mid">${text}</div>
        <button class="btn ${danger ? 'red' : 'primary'}" data-ok>${okLabel}</button><button class="btn" data-no>${noLabel}</button></div>`;
      bg.addEventListener('click', (e) => { if (e.target.dataset.ok !== undefined) { bg.remove(); sheetClosed(); res(true); } else if (e.target === bg || e.target.dataset.no !== undefined) { bg.remove(); sheetClosed(); res(false); } });
      document.body.appendChild(bg);
    });
  },
  sync: () => syncState,
  syncNow,
  render,
  refresh,
};

// after every delete: «Διαγράφηκε … Αναίρεση» for 10 seconds (one message for a group of deletes)
const UNDO_MS = 10000;
store.onDeleted((g) => {
  document.querySelectorAll('.toast').forEach((x) => { if (x.classList.contains('undo')) x.remove(); });
  const t = document.createElement('div'); t.className = 'toast undo';
  t.style.cssText = 'display:flex;align-items:center;gap:12px;z-index:60;width:min(90vw,420px)';
  const m = document.createElement('span'); m.style.cssText = 'flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical';
  m.textContent = `Διαγράφηκε: ${TR.title(g)}`;
  const b = document.createElement('button'); b.textContent = 'Αναίρεση'; b.dataset.undo = '';
  b.style.cssText = 'background:none;border:0;color:inherit;text-decoration:underline;font-weight:700;font-size:inherit;padding:4px 0;white-space:nowrap';
  b.onclick = async () => { t.remove(); await tr(null, () => store.restore(store.trashOf(g))); };
  t.append(m, b); swipeAway(t); document.body.appendChild(t);
  setTimeout(() => t.remove(), UNDO_MS);
});

const SVG = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  apps: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  debt: '<path d="M4 8h14l-4-4"/><path d="M20 16H6l4 4"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const svg = (k) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SVG[k]}</svg>`;
// γύρω από το κουμπί της Αρχικής: όσο συγχρονίζει τρέχει μια γραμμή (body.syncing), στο τέλος κλείνει πράσινη και το σπιτάκι γίνεται για λίγο ✓ (body.synced)
const RING = '<svg class="ring" viewBox="0 0 54 54" fill="none" aria-hidden="true"><rect x="1.5" y="1.5" width="51" height="51" rx="17.5" pathLength="100"/><path d="M18 28l6.5 6.5L37 21" pathLength="100"/></svg>';
function navHtml(active) {
  const a = (h, i, t, k, cls = '') => `<a href="${h}" class="${cls} ${active === k ? 'on' : ''}"><span class="i">${svg(i)}${i === 'home' ? RING : ''}</span>${t}</a>`;
  const les = hasLessons(), off = hasOffice(), extra = les || off;
  // Αρχική exactly in the middle: the two sides (.sd) are equally wide whatever their labels are, three on the left, three on the right (Μαθήματα / Γραφείο, Εφαρμογές, Ρυθμίσεις)
  return `<div class="in ${extra ? 'n7' : ''}"><div class="sd">${a('#/debts', 'debt', 'Οφειλές', 'debts')}${a('#/stats', 'stats', 'Στατιστικά', 'stats')}${a('#/list', 'list', 'Κινήσεις', 'list')}</div>
    ${a('#/', 'home', 'Αρχική', 'home', 'plus')}<div class="sd">${les ? a('#/lessons', 'book', 'Μαθήματα', 'lessons') : ''}${off ? a('#/office', 'brief', 'Γραφείο', 'office') : ''}${a('#/apps', 'apps', 'Εφαρμογές', 'apps')}${a('#/settings', 'gear', 'Ρυθμίσεις', 'settings')}</div></div>`;
}

const unhex = (x) => { try { return decodeURIComponent(x); } catch (_) { return x; } };      // χαλασμένος σύνδεσμος (%E0…): δεν ρίχνει την εφαρμογή
let navDrawn = '';
let drawn = { h: '', v: -1, html: '' };          // what the screen shows: page, data version, content
/** opts.bg: a redraw nobody asked for (sync, calendar): stays at the same scroll position, and nothing is touched when the page would be the same */
export function render(opts = {}) {
  const h = location.hash || '#/';
  let view = home, params = [], key = 'home';
  for (const [re, v, k] of ROUTES) { const m = h.match(re); if (m) { view = v; params = m.slice(1).filter((x) => x !== undefined).map(unhex); key = k; break; } }
  if (!store.state.user) { view = welcome; key = 'welcome'; }
  decorate(view === welcome ? '' : view === home ? 'home' : 'page');
  const v = store.state.version, page = view.html(params, ui), y = window.scrollY, bg = opts?.bg && drawn.h === h;
  if (bg && drawn.v === v && drawn.html === page) return;
  current = view; drawn = { h, v, html: page };
  app.innerHTML = page;
  view.mount?.(app, params, ui);
  app.querySelectorAll('.tabs').forEach((t) => { const on = t.querySelector('.on'); if (on) t.scrollLeft = on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2; });   // the chosen tab in view
  const bar = key === 'welcome' ? '' : navHtml(key);
  if (bar !== navDrawn) nav.innerHTML = navDrawn = bar;       // ίδια μπάρα: δεν ξαναγράφεται, για να μην κόβεται η κίνηση του συγχρονισμού
  // inside Γραφείο: a second row just above the bar with its sections
  let sub = document.getElementById('subnav');
  const SUBS = {
    office: hasOffice() && [['', '🏠', 'Αρχική'], ['clients', '👥', 'Πελάτες', 'c'], ['partners', '🤝', 'Συνεργάτες'], ['stats', '📊', 'Στατιστικά'], ['list', '📄', 'Κινήσεις'], ['cash', '🏦', 'Ταμείο'], ['fixed', '📋', 'Πάγια'], ['rec', '↻', 'Επαναλ.'], ['tasks', '✅', 'Εργασίες']],
    lessons: hasLessons() && [['', '🏠', 'Αρχική'], ['sched', '🗓', 'Πρόγραμμα'], ['sal', '💼', 'Μισθοί'], ['stats', '📊', 'Στατιστικά'], ['hol', '🏖', 'Αργίες'], ['all', '👥', 'Μαθητές'], ['help', '❓', 'Οδηγίες']],
  };
  if (SUBS[key]) {
    if (!sub) { sub = document.createElement('div'); sub.id = 'subnav'; document.body.appendChild(sub); }
    const cur = (h.match(new RegExp(`^#\\/${key}\\/?(\\w*)`)) || [])[1] || '';
    sub.innerHTML = SUBS[key].map(([k, i, t, alt]) => `<a href="#/${key}${k ? '/' + k : ''}" class="${cur === k || (alt && cur === alt) ? 'on' : ''}"><span>${i}</span>${t}</a>`).join('');
    document.body.classList.add('has-sub'); const on = sub.querySelector('.on'); if (on) sub.scrollLeft = on.offsetLeft - sub.clientWidth / 2 + on.clientWidth / 2;
  } else if (sub) { sub.remove(); document.body.classList.remove('has-sub'); }
  if (bg) window.scrollTo(0, y); else if (!view.keepScroll) window.scrollTo(0, 0);
}

/** redraw for something that happened in the background (e.g. the lessons calendar check): never under a form or while typing,
 *  because the field is replaced and the phone closes the keyboard */
function refresh() {
  if (!current?.live || typing()) return;
  render({ bg: true });
}
const typing = () => { const el = document.activeElement; return app.contains(el) && el.matches('textarea, input:not([type=checkbox]):not([type=radio])'); };
const FORM = /^#\/(add|edit|office\/(in|ex)\/|rec\/|lessons\/edit\/)/;
/** something half-done that was opened with the data as they were */
const editing = () => FORM.test(location.hash) || !!document.querySelector('.sheet-bg') || typing();
let finger = false, movedAt = 0;
for (const [ev, on] of [['touchstart', true], ['touchend', false], ['touchcancel', false]]) document.addEventListener(ev, () => { finger = on; movedAt = Date.now(); }, { passive: true, capture: true });
document.addEventListener('scroll', () => { movedAt = Date.now(); }, { passive: true, capture: true });
/** a moment when the screen can change: no finger on it, no scrolling (at most 5 s). false = a form is open */
async function quiet() {
  const t0 = Date.now();
  while (!editing() && (finger || Date.now() - movedAt < 350) && Date.now() - t0 < 5000) await new Promise((r) => { setTimeout(r, 120); });
  return !editing();
}

let syncTimer = null, heldTimer = null, applying = false;
/** what came waits for the form to close: then it goes in at once */
function whenFree() { clearInterval(heldTimer); heldTimer = setInterval(() => { if (editing() || syncState.busy) return; clearInterval(heldTimer); syncNow(false); }, 500); }
// 📅 on app open the next 3 weeks are fetched once: widget «Ημερολόγιο» (Android app) and 💶 «Έξοδα από ημερολόγιο» (notifications + home card)
function calPrefetch() {
  const app = native.isApp && typeof window.SplinefyApp?.calWidget === 'function';
  import('./calendar.js').then(async (X) => { if (!X.ready() || (!app && !X.cals.length)) return; const U = await import('./util.js'); const t = U.today(); const to = U.addDays(t, 21);
    if (!X.cals.length) await X.loadCals(); if (Date.now() - X.loadedAt(t, to) > 10 * 60000) { await X.fetchRange(t, to); native.update(); if (/^#?\/?$/.test(location.hash) && await quiet()) refresh(); } else native.calWidget();
    try { if (await (await import('./calexp.js')).loadHist()) native.update(); } catch (_) { /* script παλιό / χωρίς ίντερνετ: ξανά στο επόμενο άνοιγμα */ } }).catch(() => {});
}
async function syncNow(manual = false) {
  if (!store.state.user) return;
  if (!CONFIG.devServer && !(await sync.signedIn())) { syncState.fresh = true; native.update(); if (manual) ui.go('#/settings'); return; }
  if (syncState.busy) return;        // όχι δύο συγχρονισμοί μαζί
  clearTimeout(syncTimer); syncTimer = null;
  syncState.busy = true; syncState.since = Date.now(); syncState.err = ''; refreshSyncBadge();
  setTimeout(refreshSyncBadge, 12500);                                              // αν αργεί, φαίνεται τι κάνει
  const idle = () => { syncState.busy = false; syncState.msg = ''; refreshSyncBadge(); };
  let heldNow = false;
  try {
    const r = await sync.syncAll((m) => { syncState.msg = m; refreshSyncBadge(); }, { ready: quiet, draw: (fn) => { applying = true; const was = syncState.fresh; syncState.fresh = true; try { fn(); } finally { applying = false; syncState.fresh = was; } } });
    syncState.offline = !!r.offline;
    if (r.offline) {         // χωρίς ίντερνετ: η εφαρμογή δουλεύει κανονικά με τα αποθηκευμένα· συγχρονίζει μόνη της μόλις επανέλθει
      if (manual) ui.toast('Δεν υπάρχει σύνδεση· θα συγχρονιστεί μόλις επανέλθει το ίντερνετ', 3500);
      if (!syncState.fresh) native.update();             // ειδοποιήσεις / widgets από τα αποθηκευμένα
      idle(); return;
    }
    if (r.held) { heldNow = true; whenFree(); if (!syncState.fresh) native.update(); if (!r.errors.length) { syncState.err = ''; syncState.signin = false; idle(); return; } }
    syncState.last = Date.now(); syncState.err = r.errors.join(' · '); syncState.signin = !!r.signin;
    if (r.signin && !sync.offline() && (manual || document.visibilityState === 'visible')) {
      // Microsoft lets a web app keep a sign-in for 24 hours only; renew it by itself (the Microsoft account is remembered, so usually no password)
      if (manual) { idle(); sync.signIn(false).catch((e) => ui.toast(e.message)); return; }
      const last = Number((await store.kv.get('silentAt')) || 0); const busy = /#\/(add|edit)/.test(location.hash) || document.querySelector('.sheet-bg');
      if (!busy && Date.now() - last > 30 * 60000) { await store.kv.set('silentAt', Date.now()); idle(); sync.signIn(true).catch(() => {}); return; }
    }
    if (manual && r.errors.length) ui.toast('Πρόβλημα στον συγχρονισμό');
  } catch (e) { syncState.err = e.message; }
  syncState.busy = false; syncState.msg = ''; refreshSyncBadge();
  if (!syncState.err) { document.body.classList.remove('synced'); void document.body.offsetWidth; document.body.classList.add('synced'); setTimeout(() => document.body.classList.remove('synced'), 1900); }   // «έγινε»: δες RING
  if (!syncState.fresh && !heldNow) { syncState.fresh = true; import('./remind.js').then((R) => R.push()).catch(() => {}); native.update(); calPrefetch(); try { await (await import('./recops.js')).adoptFirst(); } catch (e) { console.warn('adopt', e); } if (await quiet()) refresh();
    import('./lessons.js').then((L) => { if (L.hasLessons()) import('./views/lessons/ui.js').then((U) => U.gcalAuto(ui)); }).catch(() => {});   // ημερολόγιο μαθημάτων σε κάθε άνοιγμα
  }
}
export function refreshSyncBadge() {
  document.body.classList.toggle('syncing', !!syncState.busy);          // γραμμή γύρω από το κουμπί της Αρχικής: δες RING
  const b = document.querySelector('[data-syncbadge]'); if (!b) return;
  b.outerHTML = syncBadge();
}
export function syncBadge() {
  const s = syncState;
  if (s.busy && Date.now() - (s.since || 0) > 12000) return `<button class="sync sync-alert" data-syncbadge><span style="display:inline-block;animation:spin 1s linear infinite">⟳</span> ${s.msg ? String(s.msg).replace(/[<>&"]/g, '') : 'συγχρονισμός…'}</button>`;
  // φαίνεται μόνο όταν κάτι δεν πάει καλά· όσο συγχρονίζει: η γραμμή γύρω από την Αρχική · χειροκίνητα: Ρυθμίσεις ή τράβηγμα προς τα κάτω
  if (!s.busy && s.offline) return `<button class="sync sync-alert" data-syncbadge data-syncnow>📴 χωρίς ίντερνετ · δείχνει τα αποθηκευμένα</button>`;
  if (!s.busy && s.signin) return `<button class="sync err sync-alert" data-syncbadge data-syncnow>🔑 όχι συγχρονισμένο · πάτα για σύνδεση</button>`;
  if (!s.busy && s.err) return `<button class="sync err sync-alert" data-syncbadge data-syncnow title="${esc(s.err)}">⚠ όχι συγχρονισμένο · πάτα</button>`;
  return '<span data-syncbadge hidden></span>';
}
window.__sync = () => syncNow(true);
// χωρίς onclick="…" μέσα στο HTML: η πολιτική ασφαλείας (CSP, index.html) δεν αφήνει να τρέξει κώδικας γραμμένος μέσα σε δεδομένα
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-syncnow]')) syncNow(true); });
document.addEventListener('error', (e) => { if (e.target.matches?.('img[data-gone]')) e.target.remove(); }, true);   // εικόνα που δεν φορτώνει → φεύγει
window.__ui = ui;

// όσο τρέχει ήδη ένας συγχρονισμός, η νέα αλλαγή περιμένει να τελειώσει και ανεβαίνει αμέσως μετά (δεν ξεχνιέται ως τον επόμενο, σε 2΄)
function scheduleSync(ms = 4000) { clearTimeout(syncTimer); syncTimer = setTimeout(() => { if (syncState.busy) scheduleSync(1000); else syncNow(false); }, ms); }

async function start() {
  if (native.inBg) return (await import('./bg.js')).run();
  const theme = localStorage.getItem('theme'); if (theme) document.documentElement.dataset.theme = theme;
  // τα ονόματα δεν είναι στον κώδικα: μια συσκευή που είχε ήδη την εφαρμογή τα παίρνει από τα δεδομένα της, μια καινούργια τα ζητάει
  if (!W.ready) {
    const n = await W.detect().catch(() => ({}));
    if (W.complete(n) && (await W.save(n))) { location.reload(); return; }
    prefill(n);
  }
  try { await sync.handleRedirect(); }
  catch (e) { setTimeout(() => ui.toast('Σύνδεση: ' + e.message, 4000), 300); }
  await store.init(); if (!W.ready) store.state.user = null;      // πρώτα τα ονόματα: ούτε σελίδες ούτε συγχρονισμός χωρίς αυτά
  syncState.last = (await store.kv.get('lastSync')) || 0;
  autoCalc(); initDateFix(); initKeys();
  // reopen where you left off (not inside a half-filled form)
  try { const last = localStorage.getItem('lastHash'), seen = Number(localStorage.getItem('lastSeen') || 0);       // back where you were only if it was a few minutes ago
    if ((!location.hash || location.hash === '#/' || location.hash === '#') && last && last !== '#/' && !FORM.test(last) && !/^#\/cards\//.test(last) && Date.now() - seen < (/^#\/(wizard|duel|phase10)/.test(last) ? 60 : 2) * 60000) history.replaceState(null, '', last); } catch (_) { /* */ }
  const seenNow = () => { try { localStorage.setItem('lastSeen', String(Date.now())); } catch (_) { /* */ } };
  seenNow(); setInterval(() => { if (document.visibilityState === 'visible') seenNow(); }, 30000);
  // πίσω στην εφαρμογή μετά από 3΄: Αρχική — εκτός αν ήρθες από widget / ειδοποίηση (αλλάζει τη σελίδα αμέσως μόλις φανεί)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { seenNow(); return; }
    const h0 = location.hash, away = Date.now() - Number(localStorage.getItem('lastSeen') || 0) > (/^#\/(wizard|duel|phase10)/.test(h0) ? 60 : 3) * 60000;     // μια παρτίδα Wizard κρατάει ώρα seenNow();
    if (away) setTimeout(() => { const h = location.hash; if (h === h0 && h !== '#/' && !/^#\/cards\//.test(h) && !FORM.test(h) && !document.querySelector('.sheet-bg')) location.hash = '#/'; }, 400);
  });
  // κάρτα (QR/barcode): όταν γυρνάς στην εφαρμογή από το εικονίδιο μετά από λίγα δευτερόλεπτα, πας στην Αρχική.
  // Αν ήρθες από συντόμευση κάρτας, η συντόμευση αλλάζει τη σελίδα και η κάρτα μένει ανοιχτή.
  let hiddenAt = 0, hashAt = Date.now();
  window.addEventListener('hashchange', () => { hashAt = Date.now(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    const h = location.hash;
    if (!/^#\/cards\/./.test(h) || /^#\/cards\/(edit|new)/.test(h) || !hiddenAt || Date.now() - hiddenAt < 8000) return;
    setTimeout(() => { if (location.hash === h && hashAt < hiddenAt) location.hash = '#/'; }, 400);
  });
  // σύρσιμο αριστερά/δεξιά: επόμενη/προηγούμενη καρτέλα (Υγεία, Γυμναστική, Κατοικίδιο, Εργασίες…) ή ενότητα (Μαθήματα, Γραφείο)
  let sw0 = null;
  const noSwipe = (el) => {
    if (document.querySelector('.sheet-bg')) return true;                                  // ανοιχτό φύλλο
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.matches?.('input') && n !== document.activeElement && app.querySelector('.swp')) continue;   // επεξεργασία μαθητή: είναι γεμάτη πεδία, μετράει και πάνω τους (όχι σε αυτό που γράφεις)
      if (n.matches?.('input, textarea, select, [data-sw], svg, .chart, #nav, #subnav, .toast')) return true;
      const cs = getComputedStyle(n); if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 4) return 'x';   // πίνακες, καρτέλες, περιγραφή κίνησης: κυλάνε οριζόντια (το τράβηγμα για συγχρονισμό μένει)
    }
    return false;
  };
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; const ns = e.touches.length === 1 ? noSwipe(e.target) : true; sw0 = ns !== true ? { x: t.clientX, y: t.clientY, t: Date.now(), top: window.scrollY <= 0, noX: ns === 'x' } : null; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!sw0) return; const t = e.changedTouches[0]; const dx = t.clientX - sw0.x, dy = t.clientY - sw0.y, dt = Date.now() - sw0.t; const top = sw0.top, noX = sw0.noX; sw0 = null;
    if (top && window.scrollY <= 0 && dy > 110 && Math.abs(dx) < 60 && dt < 1500) { syncNow(true); window.dispatchEvent(new Event('splinefy-pull')); return; }   // τράβηγμα προς τα κάτω στην κορυφή → συγχρονισμός
    if (noX || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || dt > 700) return;
    const dir = dx < 0 ? 1 : -1;                                                            // ← = επόμενη
    if (/^#\/list/.test(location.hash)) { const mb = app.querySelector(`[data-m="${dir}"]`); if (mb) mb.click(); return; }   // Κινήσεις: μήνας
    if (current?.swipe?.(dir, ui)) return;                                                  // καρτέλα μαθητή: ο επόμενος μαθητής
    const tabs = app.querySelector('[data-tabs]');
    if (tabs) { const bs = [...tabs.querySelectorAll('button')].filter((b) => b.offsetParent); const i = bs.findIndex((b) => b.classList.contains('on')); const nb = bs[i + dir]; if (i >= 0 && nb) nb.click(); return; }
    const sub = document.getElementById('subnav'); if (!sub) return;
    const m = location.hash.match(/^#\/(\w+)/); if (!m) return;
    const hrefs = [...sub.querySelectorAll('a')].map((a) => a.getAttribute('href')); const links = hrefs.includes(`#/${m[1]}`) ? hrefs : [`#/${m[1]}`, ...hrefs];
    const on = sub.querySelector('a.on'); const i = on ? links.indexOf(on.getAttribute('href')) : location.hash.replace(/\/$/, '') === `#/${m[1]}` ? 0 : -1;
    if (i >= 0 && links[i + dir]) ui.go(links[i + dir]);
  }, { passive: true });
  // «πίσω» του κινητού (apk): πατάει το ΠΡΩΤΟ .sheet-bg της σελίδας. Με δύο φύλλα το ένα πάνω στο άλλο (π.χ. «Σίγουρα;» πάνω σε φόρμα)
  // κλείνει πρώτα το πάνω. Πραγματικό άγγιγμα στο κάτω φύλλο δεν γίνεται (το σκεπάζει το πάνω), οπότε αυτό πιάνει μόνο το «πίσω».
  document.addEventListener('click', (e) => {
    const t = e.target; if (!t?.classList?.contains('sheet-bg')) return;
    const top = [...document.querySelectorAll('.sheet-bg')].pop(); if (!top || top === t) return;
    e.stopPropagation(); e.preventDefault(); top.click();
  }, true);
  // «πίσω»: πρώτα κλείνει το ανοιχτό φύλλο· άδειες θέσεις ιστορικού από φύλλα που έκλεισαν με κουμπί προσπερνιούνται
  let lastPop = 0; const seen = () => { try { if (!history.state?.seen) history.replaceState({ ...(history.state || {}), seen: 1 }, ''); } catch (_) { /* */ } }; seen();
  window.addEventListener('popstate', () => {
    if (backPending()) return;                    // το «πίσω» το έκανε η ίδια η εφαρμογή (φύλλο που έκλεισε με κουμπί)
    const open = [...document.querySelectorAll('.sheet-bg')].pop();
    if (open) { (open._close || (() => open.remove()))(); return; }
    // διπλό γρήγορο «πίσω»: κατευθείαν στην Αρχική
    const now = Date.now(); const isNew = !history.state?.seen; seen();    // νέα σελίδα (σύνδεσμος) και όχι «πίσω»: δεν έχει ακόμα σημάδι (το history.length σταματά στις 50 σελίδες)
    if (isNew) { lastPop = 0; return; }
    if (now - lastPop < 600 && location.hash !== '#/' && location.hash !== '') { lastPop = 0; ui.go('#/'); return; }
    lastPop = now;
  });
  // Enter σε πεδίο: κλείνει το πληκτρολόγιο (δεν πηδάει σε άλλο πεδίο)
  document.addEventListener('focusin', (e) => { const el = e.target; if (el.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file])') && !el.hasAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'done'); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; const el = e.target; if (el.matches?.('input:not([type=checkbox]):not([type=radio])')) { e.preventDefault(); setTimeout(() => el.blur(), 0); } });
  window.addEventListener('hashchange', () => { try { if (!FORM.test(location.hash)) localStorage.setItem('lastHash', location.hash); } catch (_) { /* */ } document.querySelectorAll('.sheet-bg').forEach((e) => e.remove()); render(); });
  let lastV = store.state.version;
  store.on((v) => {
    if (current?.live && v !== lastV) { lastV = v; render({ bg: true }); }       // μένει στο ίδιο σημείο της σελίδας
    if (!applying) scheduleSync(5000);                                          // μόνο για αλλαγές αυτής της συσκευής
    if (syncState.fresh) { import('./remind.js').then((R) => R.push()).catch(() => {}); native.update(); }      // reminders by email: the list when it changes
  });
  // η εφαρμογή ανοιχτή και σε άλλη καρτέλα: ό,τι άλλαξε εκεί μπαίνει κι εδώ (μόλις κλείσει η φόρμα, αν είναι ανοιχτή)
  let fromTab = []; const takeTab = () => { if (!fromTab.length) return; if (editing()) { setTimeout(takeTab, 500); return; } const l = fromTab; fromTab = []; const was = applying; applying = true; try { store.applyTab(l); } finally { applying = was; } };
  store.onOtherTab((m) => { fromTab.push(m); if (fromTab.length === 1) setTimeout(takeTab, 50); });
  navigator.storage?.persist?.().catch(() => {});      // να μη σβήσει ο browser τα αποθηκευμένα όταν γεμίσει η συσκευή (και ό,τι δεν ανέβηκε ακόμα)
  native.takeHash();                                // widget / ειδοποίηση: κατευθείαν σε εκείνη τη σελίδα (όχι πρώτα η Αρχική)
  render(); window.__splinefyUp = true;           // η Αρχική φάνηκε: ο φύλακας εκκίνησης (boot.js) σταματά
  // 💳 πληρωμές από το Πορτοφόλι Google: όσες ήρθαν με κλειστή εφαρμογή, και όποια έρθει όσο είναι ανοιχτή (MainActivity.pays)
  if (native.isApp) { window.__pays = () => takePays(ui).catch((e) => console.warn('pays', e)); window.__pays();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(window.__pays, 200); }); }
  setTimeout(() => syncNow(false), 300);          // πρώτα φαίνεται η σελίδα, μετά ξεκινάει ο συγχρονισμός
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(false); else refreshSyncBadge(); }, 120000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || syncTimer) syncNow(false); });      // φεύγεις από την εφαρμογή με αλλαγή που δεν ανέβηκε: τώρα, όχι σε 5΄΄
  window.addEventListener('online', () => scheduleSync(1500));                                 // ξανά ίντερνετ: συγχρονισμός
  window.addEventListener('offline', () => { syncState.offline = true; refreshSyncBadge(); });
  if ('serviceWorker' in navigator && !CONFIG.devServer && location.protocol === 'https:') {
    // η εφαρμογή ανοίγει από τα αποθηκευμένα αρχεία (sw.js)· νέα έκδοση κατεβαίνει στο παρασκήνιο και μπαίνει όταν φύγεις
    // από την εφαρμογή ή όταν γυρίσεις σε αυτήν (όχι μέσα σε φόρμα / ανοιχτό φύλλο)
    const SW = navigator.serviceWorker, hadSW = !!SW.controller; let newVer = false, checked = Date.now();
    const safe = () => !FORM.test(location.hash) && !document.querySelector('.sheet-bg');
    SW.addEventListener('controllerchange', () => { if (!hadSW || newVer) return; newVer = true; if (document.visibilityState === 'hidden') location.reload(); });
    document.addEventListener('visibilitychange', () => {
      if (newVer && (document.visibilityState === 'hidden' || safe())) { location.reload(); return; }
      if (document.visibilityState === 'visible' && Date.now() - checked > 5 * 60000) { checked = Date.now(); SW.getRegistration().then((r) => r?.update()).catch(() => {}); }
    });
    SW.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
}
start().catch((e) => { console.error('start', e); if (!window.__splinefyUp) window.__bootFail?.(); });

// Κινήσεις από το μενού / «Όλες οι κινήσεις»: καθαρή σελίδα (χωρίς την παλιά αναζήτηση). Το «‹ πίσω» από μια κίνηση την κρατάει.
document.addEventListener('click', (e) => { if (e.target.closest?.('a[href="#/list"]')) window.__listSet?.({ q: '', clear: 1 }); }, true);
bindPress(ui);      // πριν από τους άλλους χειριστές, για να κρύβει το πάτημα μετά το παρατεταμένο
// Πατήσιμες πληροφορίες σε όλη την εφαρμογή: data-nav="#/…" ανοίγει τη σελίδα, data-lst='{…}' ανοίγει τις Κινήσεις με φίλτρο.
// Πριν από τους χειριστές των καρτών (capture), ώστε μια γραμμή μέσα σε κάρτα να πηγαίνει στο δικό της σημείο· κουμπιά μέσα στη γραμμή κρατάνε τη δική τους δουλειά.
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('[data-nav],[data-lst]'); if (!el) return;
  const inner = e.target.closest('button, a, input, select, textarea, label'); if (inner && inner !== el && el.contains(inner)) return;
  e.stopPropagation(); e.preventDefault();
  document.querySelectorAll('.sheet-bg').forEach((s) => { if (s.contains(el)) (s._close || (() => s.remove()))(); });
  if (el.dataset.lst) { try { window.__listSet?.(JSON.parse(el.dataset.lst)); } catch (_) { return; } ui.go('#/list'); } else ui.go(el.dataset.nav);
}, true);
/** attribute for a tappable number/row that opens Κινήσεις filtered: lst({ from, to, kind, cat, view, year, month, q }) */
export const lst = (o) => `data-lst='${JSON.stringify(o).replace(/&/g, '&amp;').replace(/'/g, '&#39;')}'`;
