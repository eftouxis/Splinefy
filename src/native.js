// Inside the Android app (android/, a thin shell that loads this same site): window.SplinefyApp is the bridge to the phone.
// Here: what the WebView lacks (file downloads, share, screen-on) and what only the phone can do (notifications, home-screen widget).
// In the browser this file does nothing.
import { PA, PB, oN } from './who.js';
import { cleanPhone } from './util.js';
const N = window.SplinefyApp || null;
export const isApp = !!N;
export const appVersion = () => { try { return N ? N.version() : 0; } catch (_) { return 0; } };

/** this page was opened by the phone in the background, only to sync (apk 26+): see bg.js */
export const inBg = typeof N?.done === 'function';
export const bgDone = () => { try { N.done(); } catch (_) { /* */ } };

/** the page the widget / notification asked for (apk), set before the first render */
export let takeHash = () => {};
if (N) {
  document.documentElement.classList.add('in-app');
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  const save = async (blob, name, share) => { N.saveFile(name || 'Splinefy', blob.type || 'application/octet-stream', await b64(blob), !!share); };
  // <a download href="blob:…">.click() → a file in «Λήψεις» (the WebView ignores it otherwise)
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) { fetch(this.href).then((r) => r.blob()).then((bl) => save(bl, this.getAttribute('download'), false)).catch(() => {}); return; }
    return click.call(this);
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[download]'); if (!a || !/^(blob|data):/.test(a.href)) return;
    e.preventDefault(); fetch(a.href).then((r) => r.blob()).then((bl) => save(bl, a.getAttribute('download'), false)).catch(() => {});
  }, true);
  if (!navigator.share) {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d = {}) => {
      if (d.files?.length) { for (const f of d.files) await save(f, f.name, true); return; }
      N.shareText([d.title && !d.text ? d.title : '', d.text || '', d.url || ''].filter(Boolean).join('\n'));
    } });
  }
  // Android's top and bottom bars in the page's background colour (light / dark theme, also when changed in Ρυθμίσεις)
  const bars = () => {
    if (typeof N.bars !== 'function') return;                       // older apk
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const m = bg.match(/^#([0-9a-f]{6})$/i); if (!m) return;
    const n = parseInt(m[1], 16); const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    N.bars(bg, lum < 128);
  };
  bars(); addEventListener('DOMContentLoaded', bars);
  // widget / notification → that page, even if the app was in the background or reloaded meanwhile (apk 10+)
  const take = takeHash = () => { try { const h = typeof N.takeHash === 'function' ? N.takeHash() : ''; if (h && h[0] === '#' && location.hash !== h) location.hash = h; } catch (_) { /* */ } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(take, 60); });
  addEventListener('load', () => setTimeout(take, 60));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', bars);
  new MutationObserver(bars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (!('wakeLock' in navigator)) {
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
      N.keepAwake(true); const s = { released: false, type: 'screen', addEventListener() {}, removeEventListener() {}, release: async () => { s.released = true; N.keepAwake(false); } }; return s;
    } } });
  }
}

export const getApk = () => { try { N?.openUrl('https://github.com/eftouxis/Splinefy/releases/latest/download/Splinefy.apk'); } catch (_) { /* */ } };

/** 👤 a number from the phone's contacts: the app's own picker (apk 22+) or Chrome's on Android. Elsewhere (iPhone, computer) there is none */
export const canPick = () => !!N || (typeof navigator.contacts?.select === 'function' && 'ContactsManager' in window);
/** { ns: the numbers of the contact that was picked ([] = none), name: as it is in the contacts (apk 23+, '' before) }, 'apk' = the installed app is too old for this */
export async function pickPhone() {
  let raw, name = '';
  if (N) {
    if (typeof N.pickPhone !== 'function') return 'apk';
    raw = [await new Promise((res) => { window.__contact?.(''); window.__contact = (n, nm) => { window.__contact = null; name = nm || ''; res(n); }; N.pickPhone(); })];
  } else { const c = (await navigator.contacts.select(['name', 'tel'], { multiple: false }))[0]; raw = c?.tel || []; name = c?.name?.[0] || ''; }
  return { ns: [...new Set(raw.map(cleanPhone).filter(Boolean))], name: name.replace(/\s+/g, ' ').trim() };
}

/** 🔗 a whole contact of the phone (apk 25+). op 'pick' = I choose it, 'read' = { uri }, 'find' = { who: [{k, ph, name}] }; quiet = never ask for the permission.
 *  Answers what ContactCard.java gives, or { err: 'apk' | 'denied' | 'none' | 'gone' } */
let cardN = 0; const cards = new Map();
export function askContact(q) {
  if (!N || typeof N.contact !== 'function') return Promise.resolve({ err: 'apk' });
  window.__card = (id, json) => { const f = cards.get(id); cards.delete(id); let r; try { r = JSON.parse(json); } catch (_) { r = { err: 'none' }; } f?.(r); };
  return new Promise((res) => { const id = ++cardN; cards.set(id, res); N.contact(JSON.stringify({ ...q, id })); });
}

/** «Διαγραφή όλων από αυτή τη συσκευή»: και ό,τι κράτησε το κινητό (ειδοποιήσεις, widget, κλειδί του script) */
export function clearPhone() {
  if (!N) return; clearTimeout(timer);
  for (const [f, v] of [['schedule', '[]'], ['widget', '{}'], ['calWidget', '{}'], ['fever', '{}'], ['sitter', '{}'], ['payConf', '{}']]) try { N[f](v); } catch (_) { /* παλιότερο apk */ }
}

const H = 36e5;
const at9 = (d) => new Date(`${d}T09:00`).getTime();

/** notifications + widget from the current data (after each sync / change; cheap, sends only when something changed) */
let timer = null;
export function update() {
  if (!N) return;
  clearTimeout(timer);
  timer = setTimeout(updateNow, 1500);
}
export async function updateNow() {
  try {
    const [store, R, K, M, C, L, U, Q] = await Promise.all([import('./store.js'), import('./remind.js'), import('./cars.js'), import('./meds.js'), import('./chores.js'), import('./lessons.js'), import('./util.js'), import('./cards.js')]);
    const dayAfter = U.addDays;
    if (!store.state.user) return;
    if (R.available() && !R.pref().app) await R.setPref({ app: 1 });     // «🔔 Κινητό» = notification of this app from now on (no more Google Calendar events)
    const now = Date.now(); const t = U.today();
    // ---- notifications: whatever is set to «🔔 Κινητό» + vehicle reminders (a week before and on the day, 09:00)
    const P = R.pref();
    const ns = (P.appMeds === false ? [] : R.appItems()).map((i) => {
      const when = i.at ? new Date(i.at).getTime() : at9(i.show);
      return { id: `${i.id}|${i.at || i.show}`, at: when, title: `${i.icon || '✅'} ${i.who}`, text: [i.text, i.next].filter(Boolean).join(' · '), hash: i.id.startsWith('md:') ? '#/meds' : i.id.startsWith('ch:') ? '#/chores' : '#/' };
    });
    if (P.appCars !== false) for (const r of K.reminders()) {
      if (!r.next || r.snoozed || K.car(r.car)?.sold) continue;
      const name = `🔧 ${r.what} · ${K.car(r.car)?.name || ''}`;
      const wk = dayAfter(r.next, -7);
      if (wk >= t) ns.push({ id: `cr:${r.id}|${wk}`, at: at9(wk), title: name, text: `${r.period ? 'λήγει' : 'έρχεται'} σε μια εβδομάδα (${r.next.split('-').reverse().join('/')})`, hash: `#/cars/${r.car}` });
      if (r.next >= t) ns.push({ id: `cr:${r.id}|${r.next}`, at: at9(r.next), title: name, text: r.period ? 'λήγει σήμερα' : 'σήμερα', hash: `#/cars/${r.car}` });
    }
    // 📝 σημείωση για το συνεργείο με μέρα υπενθύμισης: στις 9:00 εκείνη τη μέρα
    if (P.appCars !== false) for (const n of K.notes()) { const c = K.car(n.car);
      if (n.rem && n.rem >= t && c && !c.sold) ns.push({ id: `cn:${n.id}|${n.rem}`, at: at9(n.rem), title: `📝 ${K.light(c) ? 'Επισκευή' : 'Συνεργείο'} · ${c.name}`, text: K.noteParts(n).title, hash: `#/cars/${n.car}` }); }
    // «Γράψε τα km» (two-wheelers with a km reminder): 19:00 when it is 2 weeks without km, then weekly — tap → the km sheet
    if (P.appKm !== false) for (const x of K.kmStale(14)) {
      const due = x.d ? dayAfter(x.d, 14) : t; let first = due > t ? due : t;
      if (new Date(`${first}T19:00`).getTime() < now) first = dayAfter(first, 1);
      for (let k = 0; k < 3; k++) { const d = dayAfter(first, 7 * k); ns.push({ id: `km:${x.c.id}|${d}`, at: new Date(`${d}T19:00`).getTime(), title: `${K.icon(x.c)} Γράψε τα km · ${x.c.name}`, text: x.d ? `τελευταία πριν ${x.days} μέρες — πάτα για να τα γράψεις` : 'πάτα για να τα γράψεις', hash: `#/cars/${x.c.id}/km` }); }
    }
    // 💶 «Πλήρωσε;» στη λήξη του μαθήματος, με «Ναι» και «Άλλο ποσό» (apk 12+· στα παλιότερα χωρίς κουμπιά: πατάς και ανοίγει η ερώτηση)
    if (P.appPay !== false && L.hasLessons()) for (const x of L.payNotifs()) {
      const MN = ['Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου', 'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου'];
      const q = encodeURIComponent(x.k);
      ns.push({ id: `pq:${x.k}|${x.at}`, at: x.at, title: `💶 ${L.label(x.st)}: πλήρωσε;`, text: L.partsTxt(x.parts) ? `${L.partsTxt(x.parts)} = ${U.eur(x.a)}` : x.mode === 'lesson' && x.parts?.[0]?.n > 1 ? `${x.parts[0].n} μαθήματα (από ${x.parts[0].d.split('-').reverse().slice(0, 2).join('/')}) · ${U.eur(x.a)}` : x.mode === 'lesson' ? `Το μάθημα της ${x.d.split('-').reverse().slice(0, 2).join('/')} · ${U.eur(x.a)}` : `Τα μαθήματα του ${MN[Number(x.m.slice(5)) - 1]} · ${U.eur(x.a)}`,
        hash: '#/lessons', eur: x.a, actions: [...(x.opts?.length > 1 ? [{ label: `✓ ${x.opts.at(-2).ms.length > 1 ? 'ως ' : ''}${L.mShort(x.opts.at(-2).m)}, ${U.eur(x.opts.at(-2).a)}`, hash: U.signLink(`#/lessons/pq/mon/${q}`) }] : []), { label: `✓ ${x.opts?.length > 1 ? 'Όλα' : 'Ναι'}, ${U.eur(x.a)}`, hash: U.signLink(`#/lessons/pq/yes/${q}`) }, { label: 'Άλλο ποσό', hash: `#/lessons/pq/other/${q}` }] });
    }
    // 💶 συμβάν ημερολογίου που μοιάζει με έξοδο: στην ώρα του «ποιος πλήρωσε;» → η φόρμα εξόδου έτοιμη (γράφεις το ποσό)
    if (P.appCalx !== false) { const [CE, X] = await Promise.all([import('./calexp.js'), import('./calendar.js')]);
      if (X.ready()) for (const x of CE.toNotify()) { const at = CE.startMs(x.e);
        ns.push({ id: `ce:${x.k}`, at, title: `💶 ${X.title(x.e)}`, text: 'Καταχώρησε το έξοδο: ποιος πλήρωσε;', hash: '#/calexp',
          actions: [{ label: `Πλήρωσε ${oN(PA)}`, hash: CE.formHash(x, PA) }, { label: `Πλήρωσε ${oN(PB)}`, hash: CE.formHash(x, PB) }, { label: '✕ Όχι', hash: U.signLink(`#/calexp/no/${encodeURIComponent(x.k)}`) }] }); } }
    // 🌡️💊 ό,τι έγραψε ο άλλος στην Υγεία (πυρετός/φάρμακο) τις τελευταίες 3 ώρες: ειδοποίηση μία φορά, μόλις έρθει με τον συγχρονισμό
    if (P.appHealth !== false) { const { tsOf } = await import('./hlc.js'); const me = store.state.user;
      for (const r of store.records('hlog', ['shared'])) { const ts = tsOf(r._t?.type); if (!['temp', 'med'].includes(r.k) || !r._cu || r._cu === me || ts < now - 3 * H) continue;
        ns.push({ id: `hn:${r.id}`, at: ts, title: `${r.k === 'temp' ? '🌡️' : '💊'} ${r._cu}: ${r.k === 'temp' ? `${String(r.val ?? '').replace('.', ',')}°C` : `${r.title || 'φάρμακο'}${r.val != null && r.val !== '' ? ` ${String(r.val).replace('.', ',')} ${r.unit || ''}` : ''}`}`, text: `Υγεία · ${String(r.t || '').slice(11, 16)}`, hash: `#/health/log/${r.child || 'hprofile'}` }); } }
    // ⏳ ακυρώθηκε αλλά τα χρήματα δεν ήρθαν σε 14 μέρες: μία φορά, στις 9:00
    if (P.appRef !== false) { const RF = await import('./refund.js'); for (const x of RF.pending()) if (x.warn >= t) ns.push({ id: `rf:${x.r.id}|${x.warn}`, at: at9(x.warn), title: `⏳ Δεν ήρθε η επιστροφή: ${U.eur(x.a)}`, text: `${x.r.desc || x.r.cat} · ακυρώθηκε πριν ${RF.WARN} μέρες, ψάξε το`, hash: `#/edit/${x.r._sp}/${x.r.id}` }); }
    // 💶 έξοδο που πρόσθεσε ο άλλος στο Κοινό
    { const l = (await import('./txnews.js')).txNews(now); if (P.appExp !== false) ns.push(...l); }      // και με κλειστό διακόπτη θυμάται τι είδε, για να μη βγουν μαζεμένα όταν ανοίξει
    const sched = ns.filter((n) => n.at > now - 3 * H && n.at < now + 21 * 24 * H).sort((a, b) => a.at - b.at).slice(0, 200);
    // ---- widget: today's lessons (8 days ahead, the phone picks the day) + what is coming up
    const days = {};
    if (L.hasLessons()) for (const l of L.lessons({ from: t, to: dayAfter(t, 7) })) (days[l.d] = days[l.d] || []).push(`${l.time ? l.time + ' ' : ''}${L.label(L.student(l.stu)) || ''}`);
    const items = [];
    for (const m of M.active()) for (const d of M.status(m).ds) if (d.given == null && !d.missed && d.at >= now - H && d.at < now + 48 * H) items.push({ d: M.local(d.at).slice(0, 10), at: d.at, h: '#/meds', t: `💊 ${M.hm(d.at)} ${m.name}${m.who ? ' · ' + m.who : ''}` });
    for (const c of C.all()) if (c.due && c.due <= dayAfter(t, 14) && (!c.who || c.who === store.state.user || c._sp === 'shared')) items.push({ d: c.due, keep: 1, h: '#/chores', t: `✅ ${c.name}` });
    for (const r of K.reminders()) if ((r.status === 'late' || r.status === 'soon') && !r.snoozed && !K.car(r.car)?.sold) items.push({ d: r.next || t, keep: 1, h: `#/cars/${r.car}`, t: `🔧 ${r.what} · ${K.car(r.car)?.name || ''}` });
    for (const n of K.notesDue()) items.push({ d: n.rem, keep: 1, h: `#/cars/${n.car}`, t: `📝 ${K.noteParts(n).title} · ${K.car(n.car).name}` });
    for (const x of K.kmStale(14)) items.push({ d: t, keep: 1, h: `#/cars/${x.c.id}/km`, t: `${K.icon(x.c)} Γράψε τα km · ${x.c.name}` });
    items.sort((a, b) => (a.d === b.d ? (a.at || 0) - (b.at || 0) : a.d < b.d ? -1 : 1));
    // 📌 1–3 cards (QR) for apk ≤ 18 · «wc» = the cards picked in Κάρτες → 📲 Widget (apk 19+, up to 15)
    const cards = [1, 2, 3].map((n) => ({ n, c: Q.byPin(n) })).filter((x) => x.c).map((x) => ({ n: x.n, name: `${x.c.emo ? x.c.emo + ' ' : ''}${x.c.name || 'Κάρτα ' + x.n}` }));
    const wc = Q.widCards().slice(0, Q.WID_MAX).map((c) => ({ name: `${c.emo ? c.emo + ' ' : ''}${c.name || 'Κάρτα'}`, h: `#/cards/${c.id}` }));
    const w = { lessons: L.hasLessons(), days, items: items.slice(0, 40), cards, wc };
    // 🌡️ widget «Πυρετός» (apk 14+): τι μετρήθηκε/δόθηκε τις τελευταίες 36 ώρες και από πότε επιτρέπεται κάθε αντιπυρετικό
    if (typeof N.fever === 'function') { try { const HL = await import('./health.js'); const fv = JSON.stringify({ kids: HL.feverWidget() }); if (fv !== update.fever) { update.fever = fv; N.fever(fv); } } catch (e) { console.warn('fever', e); } }
    // 🧸 widget «Ήρθε / Έφυγε» (apk 29+)
    await sitter();
    (await import('./gwallet.js')).conf();          // 💳 τα καταστήματα που θυμάται (apk 31+)
    const sig = JSON.stringify([sched, w]);
    if (sig === update.last) return; update.last = sig;
    N.schedule(JSON.stringify(sched)); N.widget(JSON.stringify(w));
  } catch (e) { console.warn('app', e); }
}

/** 🧸 widget «Ήρθε / Έφυγε» (apk 29+): μόνο αυτό, αμέσως μετά από κάθε αλλαγή, και χωρίς ίντερνετ */
let sitSig = '';
export async function sitter() {
  if (typeof N?.sitter !== 'function') return;
  try { const s = JSON.stringify({ ...(await import('./sitter.js')).widget(), ...(await import('./sitcal.js')).widget() }); if (s !== sitSig) { sitSig = s; N.sitter(s); } } catch (e) { console.warn('sitter', e); }
}

/** 📅 widget «Ημερολόγιο» (apk 9+): script address/key, the calendars shown and the next 2 weeks from the device; the widget then refreshes by itself */
let calT = null;
export function calWidget() {
  if (!N || typeof N.calWidget !== 'function') return;
  clearTimeout(calT);
  calT = setTimeout(async () => {
    try {
      const [X, R, U] = await Promise.all([import('./calendar.js'), import('./remind.js'), import('./util.js')]);
      const r = R.pref(); if (!r.url || !r.key || !X.cals.length) return;
      const t = U.today();
      const w = { url: r.url, key: r.key, cals: X.visible(true).map((c) => ({ id: c.id, col: c.col, name: X.nm(c), bd: /γενέθλια|birthday|contacts/i.test(c.name + c.id) ? 1 : 0 })),
        ev: X.inRange(t, U.addDays(t, 14), true).map((e) => ({ cal: e.cal, s: e.s, l: e.l, ad: e.ad, a: e.a, b: e.b, col: e.col, ...(e.bt ? { bt: e.bt } : {}), ...(e.bp ? { bp: e.bp } : {}) })), hideX: X.prefs().hideX ? 1 : 0 };
      const sig = JSON.stringify(w); if (sig === calWidget.last) return; calWidget.last = sig;
      N.calWidget(sig);
    } catch (e) { console.warn('calw', e); }
  }, 1200);
}
