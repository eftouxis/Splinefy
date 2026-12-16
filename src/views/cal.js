// #/cal — 📅 Ημερολόγιο: όλα τα Google ημερολόγια σε ημέρα / 3 ημέρες / εβδομάδα.
// Παρατεταμένο πάτημα σε γεγονός: επιλογή (λαβές για διάρκεια, πάτημα σε άλλα = κι αυτά, 🗑 μόνο αυτές τις φορές) και σύρσιμο: μετακίνηση ή αντιγραφή (⧉ πάνω).
// Πάτημα: λεπτομέρειες · πάτημα σε κενό: νέο.
import { esc, addDays, iso, parseISO, pad, MSHORT, MONTHS_GEN } from '../util.js';
import * as X from '../calendar.js';
import { isApp } from '../native.js';
import { sheet, askScope } from './lessons/ui.js';

const HH = 52;                                  // ύψος μιας ώρας (px)
const DN = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
let sel = null;                                 // επιλογή (παρατεταμένο πάτημα): { keys: Set, hist: [αναιρέσεις] }
let ui = null, start = null, from = null, copyMode = false, loading = false, err = '', root = null, cw = 100, scrolling = 0, pending = false;
const STRIP = 42;                               // μέρες που ζωγραφίζονται δεξιά-αριστερά (κύλιση συνεχής)
const nDays = () => Number(X.prefs().view) || 3;
const monday = (d) => { const x = parseISO(d); return addDays(d, -((x.getDay() + 6) % 7)); };
const fixStart = (d) => (nDays() === 7 ? monday(d) : d);
const week = (d) => { const t = parseISO(d); t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7)); const w1 = new Date(t.getFullYear(), 0, 4); return 1 + Math.round(((t - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); };
const hm = (v) => { const d = new Date(v); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const mins = (v) => { const d = new Date(v); return d.getHours() * 60 + d.getMinutes(); };
const at = (day, m) => { const d = parseISO(day); d.setMinutes(m); return d.toISOString(); };
const ink = (hex) => { const m = String(hex).match(/^#?([0-9a-f]{6})$/i); if (!m) return '#fff'; const n = parseInt(m[1], 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 160 ? '#1d2733' : '#fff'; };
const isLong = (e) => !e.ad && X.dayOf(e.a, false) !== X.dayOf(e.b, false, true) && new Date(e.b) - new Date(e.a) >= 12 * 36e5;
const range = () => { const d = []; for (let i = 0; i < nDays(); i++) d.push(addDays(start, i)); return d; };
const stripDays = () => { const d = []; for (let i = 0; i < STRIP; i++) d.push(addDays(from, i)); return d; };
const diff = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 864e5);
const recentre = () => { from = addDays(start, -14); };
const mapUrl = (l) => (isApp ? `geo:0,0?q=${encodeURIComponent(l)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l)}`);
const strip = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const fmtErr = (e) => (e.message === 'old' ? 'χρειάζεται νέα έκδοση του script' : e.message === 'noscript' ? 'δεν έχει ρυθμιστεί το script' : e.message);

function title() {
  const d = range(); const a = parseISO(d[0]), b = parseISO(d[d.length - 1]);
  if (d.length === 1) return [`${DN[a.getDay()]} ${a.getDate()} ${MSHORT[a.getMonth()]}`, `Εβδομάδα ${week(d[0])}`];
  return [a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MSHORT[b.getMonth()]}` : `${a.getDate()} ${MSHORT[a.getMonth()]} – ${b.getDate()} ${MSHORT[b.getMonth()]}`, `Εβδομάδα ${week(d[0])}`];
}

/** θέσεις των γεγονότων μιας μέρας: όσα επικαλύπτονται μοιράζονται το πλάτος */
function lay(day, list) {
  const items = list.map((e) => {
    const s = X.dayOf(e.a, false) < day ? 0 : mins(e.a); const en = X.dayOf(e.b, false, true) > day ? 1440 : mins(e.b) || 1440;
    return { e, s, en: Math.max(en, s + 20) };
  }).sort((x, y) => x.s - y.s || y.en - x.en);
  let group = [], end = -1; const out = [];
  // ομάδα που επικαλύπτεται: τα μεγαλύτερα πρώτα, άρα αριστερά, τα μικρά δεξιά· ίσα πλάτη
  const flush = () => {
    const lanes = [];
    [...group].sort((x, y) => (y.en - y.s) - (x.en - x.s) || x.s - y.s).forEach((it) => {
      let i = lanes.findIndex((l) => l.every((o) => o.en <= it.s || o.s >= it.en)); if (i < 0) { i = lanes.length; lanes.push([]); }
      lanes[i].push(it); it.lane = i;
    });
    group.forEach((it) => { it.n = lanes.length; out.push(it); }); group = [];
  };
  items.forEach((it) => { if (it.s >= end && group.length) flush(); group.push(it); end = Math.max(end, it.en); });
  if (group.length) flush();
  return out;
}

function grid() {
  if (!from || diff(start, from) < 7 || diff(start, from) > STRIP - nDays() - 7) recentre();
  const d = stripDays(); const t = iso(new Date()); const evs = X.inRange(d[0], d[d.length - 1]);
  const top = (e) => e.ad || isLong(e);                     // ολοήμερα και πολυήμερα με ώρα: στη σειρά πάνω
  const allDay = (day) => evs.filter((e) => top(e) && X.days(e).includes(day));
  const timed = (day) => evs.filter((e) => !top(e) && X.days(e).includes(day));
  const box = (e, extra = '') => { const c = X.color(e); return `data-k="${esc(X.keyOf(e))}" style="background:${esc(c)};color:${ink(c)};${extra}" class="cx-ev${e.tmp ? ' tmp' : ''}${isSel(e) ? ' sel' : ''}${X.isX(e) ? ' x' : ''}${(e.ad ? X.dayOf(e.b, 1, true) < iso(new Date()) : new Date(e.b) < Date.now()) ? ' past' : ''}"`; };
  const head = d.map((day) => { const x = parseISO(day); return `<div class="cx-dh${day === t ? ' now' : ''}" data-day="${day}">${nDays() >= 4 ? DN[x.getDay()].slice(0, 3) : DN[x.getDay()]} <b>${x.getDate()}</b></div>`; }).join('');
  const ad = d.map((day) => `<div class="cx-ac" data-day="${day}">${allDay(day).map((e) => `<div ${box(e)}>${e.bt || /γενέθλια|birthday/i.test(X.cal(e.cal)?.name || '') ? '🎂 ' : ''}${isLong(e) && X.dayOf(e.a, false) === day ? `<span class="tm">${hm(e.a)}</span> ` : ''}${esc(X.title(e))}</div>`).join('')}</div>`).join('');
  const nowM = mins(Date.now());
  const cols = d.map((day) => `<div class="cx-col${day === t ? ' now' : ''}" data-day="${day}">${lay(day, timed(day)).map((it) => {
    const h = ((it.en - it.s) * HH) / 60; const w = 100 / it.n; const y = (it.s * HH) / 60;
    const hd = isSel(it.e) && sel.keys.size === 1 && X.dayOf(it.e.a, false) === day && X.dayOf(it.e.b, false, true) === day
      ? `<i class="cx-h" data-h="t" data-k="${esc(X.keyOf(it.e))}" style="top:${y - 12}px;left:calc(${it.lane * w}% - 6px)"></i><i class="cx-h" data-h="b" data-k="${esc(X.keyOf(it.e))}" style="top:${y + h - 14}px;left:calc(${(it.lane + 1) * w}% - 22px)"></i>` : '';
    return `<div ${box(it.e, `top:${y}px;height:${h - 2}px;left:calc(${it.lane * w}% + 1px);width:calc(${w}% - 3px)`)}><span class="tm">${hm(it.e.a)}</span> ${esc(X.title(it.e))}${it.e.l && h > 44 ? `<div class="lc">${esc(it.e.l)}</div>` : ''}</div>${hd}`;
  }).join('')}${day === t ? `<i class="cx-now" style="top:${(nowM * HH) / 60}px"></i>` : ''}</div>`).join('');
  const hours = Array.from({ length: 24 }, (_, h) => `<div style="top:${h * HH}px">${h ? pad(h) : ''}</div>`).join('');
  const W = `width:${STRIP * cw}px`;
  return `<div class="cx-sticky"><div class="cx-row"><div class="cx-g"></div><div class="cx-hs" data-hs><div class="cx-strip" style="${W}">${head}</div>
      ${ad.replace(/<div class="cx-ac"[^>]*><\/div>/g, '') ? `<div class="cx-strip cx-alls" style="${W}">${ad}</div>` : ''}</div></div></div>
    <div class="cx-row cx-body" style="height:${24 * HH}px"><div class="cx-g cx-hours">${hours}</div><div class="cx-bs" data-bs><div class="cx-strip" style="${W};height:100%">${cols}</div></div></div>`;
}

const isSel = (e) => !!sel && sel.keys.has(X.keyOf(e));
const dshort = (v) => { const d = new Date(v); return `${DN[d.getDay()].slice(0, 3)} ${d.getDate()} ${MSHORT[d.getMonth()]}`; };
function selTxt(a, b) {
  const ks = [...sel.keys]; if (ks.length !== 1) return [`${ks.length} επιλεγμένα`, 'πάτα κι άλλα · έξοδος με ✓'];
  const e = evByKey(ks[0]); if (!e) return ['Επιλογή', ''];
  const A = a || e.a, B = b || e.b;
  return [copyMode ? 'Αντιγραφή' : 'Μετακίνηση', e.ad ? whenTxt({ ...e, a: A, b: B }) : `${hm(A)} – ${hm(B)}  ${dshort(A)}`];
}
function setTxt(a, b) { const t = root?.querySelector('[data-stxt]'); if (!t || !sel) return; const [x, y] = selTxt(a, b); t.querySelector('b').textContent = x; t.querySelector('span').textContent = y; }
function refreshBar() { const t = root?.querySelector('.cx-top'); if (!t) return; t.outerHTML = topBar(); bindTop(); }
function select(e, add = false) {
  const k = X.keyOf(e); if (!sel) sel = { keys: new Set(), hist: [] }; else if (!add) sel.keys.clear();
  if (add && sel.keys.has(k)) sel.keys.delete(k); else sel.keys.add(k);
  if (!sel.keys.size) sel = null;
}
const rekey = (old, nu) => { if (sel && sel.keys.has(old)) { sel.keys.delete(old); sel.keys.add(nu); } };
function topBar() {
  if (sel) {
    const [a, b] = selTxt();
    return `<div class="cx-top cx-selbar"><button class="btn sm ghost" data-sdone style="font-size:20px">✓</button><div class="cx-ttl" data-stxt><b>${esc(a)}</b><span>${esc(b)}</span></div>
      <button class="btn sm ghost" data-scx style="font-size:12.5px;font-weight:700;width:auto">${[...sel.keys].map(evByKey).filter(Boolean).every(X.isX) ? 'Επαναφορά' : 'Ακύρωση'}</button><button class="btn sm ghost" data-sdel style="font-size:19px">🗑</button><button class="btn sm ghost" data-sundo style="font-size:20px" ${sel.hist.length ? '' : 'disabled'}>↶</button></div>`;
  }
  const [a, b] = title();
  return `<div class="cx-top"><button class="btn sm ghost" data-back>‹</button>
    <button class="cx-ttl" data-goto><b>${esc(a)}</b><span>${esc(b)}${loading ? ' · ⟳' : ''}</span><input type="date" data-date value="${start}"></button>
    <button class="btn sm ${copyMode ? 'primary' : 'ghost'}" data-mode title="${copyMode ? 'Αντιγραφή με σύρσιμο' : 'Μετακίνηση με σύρσιμο'}">${copyMode ? '⧉ Αντιγραφή' : '✥'}</button>
    <button class="btn sm ghost cx-pg" data-pg="-1">‹</button><button class="btn sm ghost cx-pg" data-pg="1">›</button><button class="btn sm ghost" data-today style="font-weight:700">Σήμερα</button><button class="btn sm ghost" data-new style="font-size:20px">＋</button><button class="btn sm ghost" data-menu style="font-size:18px">⋮</button></div>`;
}

function body() {
  if (!X.ready()) return `<div class="card center" style="margin-top:30px"><div style="font-size:40px">📅</div><div class="mid" style="margin:8px 0">Χρειάζεται το script</div>
    <div class="small muted" style="margin-bottom:12px">Ρυθμίσεις → «Υπενθυμίσεις με email»: διεύθυνση και κλειδί.</div><a class="btn primary" href="#/settings">Ρυθμίσεις</a></div>`;
  if (X.scriptOld) return `<div class="card" style="margin-top:20px"><div class="mid">Νέα έκδοση του script</div><ol class="small" style="padding-left:18px;line-height:1.6">
    <li>Πάτα «Αντιγραφή κώδικα».</li><li>script.google.com → «Splinefy υπενθυμίσεις» → σβήσε όλο τον κώδικα → επικόλληση → 💾.</li>
    <li>Ανάπτυξη → Διαχείριση αναπτύξεων → ✎ → Έκδοση: «Νέα έκδοση» → Ανάπτυξη (αν ζητήσει άδεια, δώσ' την).</li><li>Γύρνα εδώ και πάτα «Ξανά».</li></ol>
    <div class="grid2"><button class="btn primary" data-copycode>📋 Αντιγραφή κώδικα</button><button class="btn" data-retry>Ξανά</button></div></div>`;
  const st = X.stars();
  const bar = st.length ? `<div class="cx-bar">${st.map((c) => `<button data-q="${esc(c.id)}" class="${X.isShown(c.id) ? 'on' : ''}" style="--c:${esc(c.col)}">${esc(X.nm(c))}</button>`).join('')}</div>` : '';
  const bd = X.bdState();
  return `${err ? `<div class="small" style="color:var(--red);margin:4px 2px">⚠ ${esc(err)}</div>` : ''}${bd !== 'ok' ? `<button class="small" data-bdhelp style="all:unset;display:block;color:var(--red);margin:4px 2px;cursor:pointer">🎂 Χωρίς ηλικία: ${bd === 'noapi' ? 'λείπει το People API' : bd === 'auth' ? 'λείπει η άδεια για τις Επαφές' : esc(bd)} ›</button>` : ''}<div class="cx-wrap${st.length ? ' has-bar' : ''}">${grid()}</div>${bar}`;
}

function paint() {
  if (!root?.isConnected) return;
  if (drag || Date.now() - scrolling < 350) { pending = true; return; }            // όχι στη μέση μιας κύλισης / ενός συρσίματος
  pending = false;
  cw = Math.max(40, ((root.getBoundingClientRect().width || innerWidth) - 30) / nDays());
  root.classList.toggle('w7', nDays() >= 5); root.innerHTML = topBar() + body(); bind();
  const bs = root.querySelector('[data-bs]'); if (bs) { bs.scrollLeft = diff(start, from) * cw; root.querySelector('[data-hs]').scrollLeft = bs.scrollLeft; }
  requestAnimationFrame(marquee);
}
/** κείμενο που δεν χωράει: κυλάει αργά (πάνω-κάτω στα γεγονότα με ώρα, δεξιά-αριστερά στη σειρά πάνω) */
function marquee() {
  if (!root?.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('.cx-ev').forEach((el) => {
    if (el.querySelector('.mq')) return;
    const top = !!el.closest('.cx-ac');
    const over = top ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
    if (over < 3) return;
    el.innerHTML = `<div class="mq${top ? ' h' : ''}">${el.innerHTML}</div>`;
    const m = el.firstChild; const d = top ? m.scrollWidth - el.clientWidth + 10 : m.scrollHeight - el.clientHeight + 6;
    if (d < 3) { el.innerHTML = m.innerHTML; return; }
    el.classList.add('mqon'); m.style.setProperty('--d', `-${d}px`); m.style.animationDuration = `${Math.max(5, 3 + d / 12)}s`;
  });
}
function retitle() { const [a, b] = title(); const t = root.querySelector('.cx-ttl'); if (t) { t.querySelector('b').textContent = a; t.querySelector('span').textContent = b + (loading ? ' · ⟳' : ''); } }
/** συνεχής κύλιση: η πρώτη ορατή μέρα αλλάζει με το δάχτυλο· κοντά στην άκρη ζωγραφίζονται κι άλλες */
function onScroll(bs, hs) {
  hs.scrollLeft = bs.scrollLeft; scrolling = Date.now();
  const s = addDays(from, Math.round(bs.scrollLeft / cw)); if (s !== start) { start = s; retitle(); }
  clearTimeout(onScroll.t); onScroll.t = setTimeout(() => {
    scrolling = 0; if (drag) return;
    const i = diff(start, from); if (i < 7 || i > STRIP - nDays() - 7) { recentre(); pending = true; }
    if (pending) paint(); load();
  }, 380);
}
const goTo = (d, smooth = true) => { const bs = root.querySelector('[data-bs]'); const i = diff(d, from);
  if (bs && i >= 0 && i <= STRIP - nDays()) { bs.scrollTo({ left: i * cw, behavior: smooth ? 'smooth' : 'auto' }); return; }
  start = d; recentre(); paint(); load(); };

async function load(force = false) {
  if (!X.ready()) return;
  const d = range(); const a = addDays(d[0], -7), b = addDays(d[d.length - 1], 7);
  if (!force && Date.now() - X.loadedAt(a, b) < 90000) return;
  loading = true; retitle();
  try { await X.fetchRange(a, b); err = ''; } catch (e) { err = X.scriptOld ? '' : fmtErr(e); }
  loading = false; paint(); if (pending) retitle();
}

// ---------- λεπτομέρειες / νέο / αλλαγή
const whenTxt = (e) => {
  if (e.ad) { const a = e.a, b = addDays(e.b, -1); const f = (s) => { const x = parseISO(s); return `${DN[x.getDay()]} ${x.getDate()} ${MONTHS_GEN[x.getMonth()]}`; }; return a >= b ? `${f(a)} · ολοήμερο` : `${f(a)} – ${f(b)}`; }
  const a = new Date(e.a); const da = iso(a), db = X.dayOf(e.b, false, true);
  return `${DN[a.getDay()]} ${a.getDate()} ${MONTHS_GEN[a.getMonth()]} · ${hm(e.a)}–${hm(e.b)}${db !== da ? ` (${parseISO(db).getDate()}/${parseISO(db).getMonth() + 1})` : ''}`;
};
function details(e) {
  const c = X.color(e); const cn = X.nm(X.cal(e.cal));
  sheet(`<div style="display:flex;gap:10px;align-items:flex-start"><i style="width:14px;height:14px;border-radius:4px;background:${esc(c)};margin-top:6px;flex:none"></i>
      <div class="grow"><div class="mid" style="word-break:break-word;${X.isX(e) ? 'text-decoration:line-through;opacity:.6' : ''}">${e.bp ? `<img src="${esc(e.bp)}" alt="" style="width:40px;height:40px;border-radius:8px;vertical-align:middle;margin-right:8px">` : e.bt ? '🎂 ' : ''}${esc(X.title(e))}</div><div class="small muted">${X.isX(e) ? '<b style="color:var(--red)">Ακυρώθηκε</b> · ' : ''}${e.bt ? 'Γενέθλια · ' : ''}${esc(whenTxt(e))}${e.r ? ' · ↻' : ''}</div><div class="small muted">${esc(cn)}</div></div></div>
    ${e.l ? `<a class="item" href="${esc(mapUrl(e.l))}" style="margin:12px -16px 0;text-decoration:none;color:inherit;border-top:1px solid var(--line)"><span class="grow" style="white-space:normal">📍 ${esc(e.l)}</span><span style="font-size:22px">🗺️</span></a>` : ''}
    ${e.n ? `<div class="small" style="white-space:pre-wrap;margin:12px 0;word-break:break-word;max-height:30vh;overflow:auto">${esc(strip(e.n))}</div>` : ''}
    <div class="grid2" style="margin-top:14px"><button class="btn" data-ed>✏️ Αλλαγή</button><button class="btn" data-dup>⧉ Αντίγραφο</button><button class="btn" data-cx>${X.isX(e) ? '↩︎ Επαναφορά' : '⊘ Ακύρωση'}</button><button class="btn" data-del style="color:var(--red)">🗑 Διαγραφή</button></div>`, (el, close) => {
    el.querySelector('[data-ed]').onclick = () => { close(); edit(e); };
    el.querySelector('[data-dup]').onclick = () => { close(); edit(null, { ...e }); };
    el.querySelector('[data-cx]').onclick = () => { close(); const on = !X.isX(e); paintSoon(X.cancel(e, on), on ? 'Ακυρώθηκε ✓' : 'Επανήλθε ✓', on ? (d) => paintSoon(X.cancel(d, false), 'Επανήλθε') : null); };
    el.querySelector('[data-del]').onclick = async () => {
      close();
      if (e.r) { const sc = await askScope(`Διαγραφή «${e.s}»`, '', { one: 'Μόνο αυτό', fwd: 'Αυτό και τα επόμενα', all: 'Όλα', del: true }); if (!sc) return; paintSoon(X.del(e, sc).then(() => load(true)), 'Διαγράφηκε ✓'); return; }
      if (!(await ui.confirm(`Διαγραφή «${esc(e.s)}»;`, 'Διαγραφή'))) return;
      paintSoon(X.del(e), 'Διαγράφηκε ✓');
    };
  });
}
function paintSoon(p, ok, undo = null) {
  paint(); document.querySelectorAll('.toast').forEach((t) => t.remove());
  p.then((r) => { paint(); document.querySelectorAll('.toast').forEach((t) => t.remove()); ui.toast(ok, undo ? 6000 : 2200, undo ? { label: 'Αναίρεση', fn: () => undo(r) } : null); }).catch((x) => { paint(); ui.toast('Δεν έγινε: ' + fmtErr(x), 5000); });
}
function edit(e, base = null) {
  const src = e || base || {}; const writable = X.cals.filter((c) => c.own || c.id === src.cal);
  const day0 = src.a ? X.dayOf(src.a, src.ad) : start; const now = new Date(); const sm = src.a && !src.ad ? mins(src.a) : Math.min(23 * 60, (now.getHours() + 1) * 60);
  const em = src.b && !src.ad ? (mins(src.b) || 1440) : Math.min(1439, sm + 60);
  const t = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  const span = src.a && !src.ad ? Math.round((parseISO(X.dayOf(src.b, false, true)) - parseISO(X.dayOf(src.a, false))) / 864e5) : 0;   // πολυήμερο με ώρα: κρατάει τις μέρες
  let ad = !!src.ad; const calId = src.cal || X.cals.find((c) => c.def)?.id || writable[0]?.id;
  sheet(`<div class="mid">${e ? 'Αλλαγή' : 'Νέο γεγονός'}</div>
    <label class="f" style="margin-top:10px"><span>Τίτλος</span><input name="s" value="${esc(src.s || '')}"></label>
    <div class="grid2"><label class="f"><span>Ημέρα</span><input type="date" name="d" value="${day0}"></label>
      <label class="f"><span>&nbsp;</span><label class="row" style="height:46px;gap:8px"><input type="checkbox" name="ad" style="width:auto" ${ad ? 'checked' : ''}> Ολοήμερο</label></label></div>
    <div class="grid2" data-times ${ad ? 'hidden' : ''}><label class="f"><span>Από</span><input type="time" name="a" value="${t(sm)}"></label><label class="f"><span>Έως</span><input type="time" name="b" value="${t(em % 1440)}"></label></div>
    <div data-days ${ad ? '' : 'hidden'}><label class="f"><span>Έως (μέρα)</span><input type="date" name="de" value="${src.ad ? addDays(src.b, -1) : day0}"></label></div>
    <label class="f"><span>Ημερολόγιο</span><select name="cal">${writable.map((c) => `<option value="${esc(c.id)}" ${c.id === calId ? 'selected' : ''}>${esc(X.nm(c))}</option>`).join('')}</select></label>
    <label class="f"><span>Τοποθεσία</span><input name="l" value="${esc(src.l || '')}"></label>
    <label class="f"><span>Σημειώσεις</span><textarea name="n" rows="2">${esc(strip(src.n || ''))}</textarea></label>
    ${e?.r ? '<div class="small muted" style="margin:-4px 2px 10px">↻ Αλλάζει μόνο αυτή τη φορά.</div>' : ''}
    <button class="btn primary" data-ok style="width:100%">Αποθήκευση</button>`, (el, close) => {
    const f = (n) => el.querySelector(`[name="${n}"]`);
    f('ad').onchange = () => { ad = f('ad').checked; el.querySelector('[data-times]').hidden = ad; el.querySelector('[data-days]').hidden = !ad; };
    if (!e && !base) setTimeout(() => f('s').focus(), 60);
    el.querySelector('[data-ok]').onclick = () => {
      const d = f('d').value || day0; let a, b;
      if (ad) { a = d; b = addDays(f('de').value >= d ? f('de').value : d, 1); } else {
        const [ah, am] = (f('a').value || '09:00').split(':').map(Number), [bh, bm] = (f('b').value || '10:00').split(':').map(Number);
        let s = ah * 60 + am, en = bh * 60 + bm + span * 1440; if (en <= s) en += 1440; a = at(d, s); b = at(d, en);
      }
      const val = { cal: f('cal').value, s: f('s').value.trim(), l: f('l').value.trim(), n: f('n').value, ad: ad ? 1 : 0, a, b };
      if (e && val.n === strip(src.n || '')) val.n = null;          // οι σημειώσεις δεν άλλαξαν: μένουν όπως είναι στο Google (και οι μεγάλες / με μορφοποίηση)
      close(); start = fixStart(nDays() === 7 ? d : range().includes(d) ? start : d);
      paintSoon(X.save(e, val), e ? 'Αποθηκεύτηκε ✓' : 'Προστέθηκε ✓');
    };
  });
}

function bdHelp() {
  const noapi = X.bdState() === 'noapi';
  sheet(`<div class="mid" style="margin-bottom:6px">🎂 Ηλικία στα γενέθλια</div><ol class="small" style="padding-left:18px;line-height:1.6">
    <li>script.google.com → «Splinefy υπενθυμίσεις».</li>
    ${noapi ? '<li>Αριστερά «Υπηρεσίες» (＋) → «People API» → Προσθήκη.</li>' : ''}
    <li>Πάνω, δίπλα στο ▷ Εκτέλεση, διάλεξε <b>testContacts</b> → ▷ Εκτέλεση.</li>
    <li>Έλεγχος αδειών → λογαριασμός σου → Advanced → Go to… → Allow (εδώ ζητάει τις Επαφές).</li>
    <li>Στο αρχείο καταγραφής δες πόσες επαφές έχουν έτος γέννησης.</li>
    <li>Γύρνα εδώ: ⋮ → ⟳ Συγχρονισμός.</li></ol>
    <div class="small muted">Ηλικία βγαίνει μόνο για επαφές με έτος γέννησης.</div>`, () => {});
}

function menu() {
  const v = nDays();
  sheet(`<div class="small muted" style="margin:0 2px 4px">Ημέρες στην οθόνη</div><div class="seg" data-v style="margin-bottom:12px">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button type="button" data-val="${n}" class="${n === v ? 'on' : ''}">${n === 7 ? '7 · Εβδ.' : n}</button>`).join('')}</div>
    <div class="seg" data-m style="margin-bottom:12px"><button type="button" data-val="0" class="${copyMode ? '' : 'on'}">✥ Μετακίνηση</button><button type="button" data-val="1" class="${copyMode ? 'on' : ''}">⧉ Αντιγραφή</button></div>
    <div class="list">${X.cals.map((c) => `<label class="item" style="gap:12px"><input type="checkbox" data-c="${esc(c.id)}" style="width:22px;height:22px;accent-color:${esc(c.col)}" ${X.visible(true).some((x) => x.id === c.id) ? 'checked' : ''}><span class="grow t">${esc(X.nm(c))}</span>${c.own ? '' : '<span class="small muted">👁</span>'}<button type="button" class="btn sm ghost" data-rn="${esc(c.id)}" style="padding:2px 6px;width:auto;flex:none">✎</button><button type="button" class="btn sm ghost" data-st="${esc(c.id)}" style="font-size:20px;padding:2px 6px;width:auto;flex:none">${X.isStar(c.id) ? '★' : '☆'}</button></label>`).join('') || '<div class="item muted">—</div>'}</div>
    <label class="row" style="gap:10px;margin:12px 4px 0"><input type="checkbox" data-hx style="width:22px;height:22px" ${X.prefs().hideX ? 'checked' : ''}> Απόκρυψη ακυρωμένων</label>
    <div class="grid2" style="margin-top:12px"><button class="btn" data-sync>⟳ Συγχρονισμός</button><button class="btn" data-code>📋 Κώδικας script</button></div>
    <a class="btn" href="#/calexp" style="margin-top:10px;display:block;text-align:center">💶 Προγραμματισμένα έξοδα</a>`, (el, close) => {
    el.querySelector('[data-code]').onclick = async () => { try { const txt = await (await fetch('tools/reminders-gas.js', { cache: 'no-store' })).text(); await navigator.clipboard.writeText(txt); ui.toast('✓ Αντιγράφηκε ο κώδικας του script'); } catch (e) { ui.toast('Δεν αντιγράφηκε: ' + e.message, 5000); } };
    el.querySelector('[data-hx]').onchange = (ev) => { X.setPrefs({ hideX: ev.target.checked }); paint(); import('../native.js').then((n) => n.calWidget()).catch(() => {}); };
    el.querySelector('[data-v]').onclick = (ev) => { const n = Number(ev.target.dataset.val); if (!n) return; X.setPrefs({ view: n }); start = fixStart(n === 7 ? start : start); close(); paint(); load(); };
    el.querySelector('[data-m]').onclick = (ev) => { if (ev.target.dataset.val == null) return; copyMode = ev.target.dataset.val === '1'; close(); paint(); };
    el.querySelectorAll('[data-c]').forEach((cb) => { cb.onchange = () => { X.toggle(cb.dataset.c); X.forget(); paint(); }; });
    el.querySelectorAll('[data-rn]').forEach((b) => { b.onclick = (ev) => { ev.preventDefault(); close(); renameSheet(b.dataset.rn); }; });
    el.querySelectorAll('[data-st]').forEach((b) => { b.onclick = (ev) => { ev.preventDefault(); X.star(b.dataset.st); b.textContent = X.isStar(b.dataset.st) ? '★' : '☆'; paint(); }; });
    el.querySelector('[data-sync]').onclick = async () => { close(); try { await X.loadCals(); } catch (_) { /* */ } X.forget(); load(true); };
    el.parentElement.addEventListener('click', (ev) => { if (ev.target === el.parentElement) load(); });
  });
}

function renameSheet(id) {
  const c = X.cal(id); if (!c) return;
  sheet(`<div class="mid">Όνομα στην εφαρμογή</div><div class="small muted" style="margin:2px 2px 10px">Στο Google: ${esc(c.name)}</div>
    <input data-n value="${esc(X.nm(c))}"><button class="btn primary" data-ok style="width:100%;margin-top:12px">Αποθήκευση</button>`, (el, close) => {
    const i = el.querySelector('[data-n]'); setTimeout(() => i.focus(), 60);
    el.querySelector('[data-ok]').onclick = () => { X.rename(id, i.value.trim()); close(); paint(); setTimeout(menu, 350); };
  });
}

// ---------- σύρσιμο
let drag = null, lastTouch = 0;
function bindTop() {
  const q = (s) => root.querySelector(s);
  if (sel) {
    q('[data-sdone]').onclick = () => { sel = null; paint(); };
    q('[data-sdel]').onclick = selDel;
    q('[data-scx]').onclick = selCancel;
    q('[data-sundo]').onclick = () => { const f = sel?.hist.pop(); if (f) f(); refreshBar(); };
    return;
  }
  q('[data-back]').onclick = () => ui.back();
  q('[data-today]').onclick = () => { goTo(fixStart(iso(new Date()))); scrollToHour(); };
  root.querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => goTo(addDays(start, Number(b.dataset.pg) * nDays())); });
  q('[data-new]').onclick = () => edit(null);
  q('[data-menu]').onclick = () => { if (X.cals.length) menu(); else X.loadCals().then(menu).catch((e) => ui.toast(fmtErr(e))); };
  q('[data-mode]').onclick = () => { copyMode = !copyMode; ui.toast(copyMode ? '⧉ Σύρσιμο = αντιγραφή' : '✥ Σύρσιμο = μετακίνηση', 1500); paint(); };
  const di = q('[data-date]'); q('[data-goto]').onclick = (ev) => { if (ev.target !== di) { try { di.showPicker(); } catch (_) { di.focus(); di.click(); } } };
  di.onchange = () => { if (di.value) goTo(fixStart(di.value), false); };
}
/** 🗑: σβήνει όσα είναι επιλεγμένα (στα επαναλαμβανόμενα μόνο αυτή τη φορά) · Αναίρεση: ξαναφτιάχνονται */
function selDel() {
  const list = [...(sel?.keys || [])].map(evByKey).filter(Boolean); sel = null; if (!list.length) return paint();
  const p = X.pool(list, (e) => X.del(e, 'one').then(() => e)).then((r) => {
    const ok = r.filter((x) => x.status === 'fulfilled').map((x) => x.value); if (!ok.length) throw r[0].reason;
    if (ok.length < r.length) setTimeout(() => ui.toast(`${r.length - ok.length} δεν διαγράφηκαν: ${fmtErr(r.find((x) => x.status === 'rejected').reason)}`, 5000), 6200);
    return ok;
  });
  paintSoon(p, list.length === 1 ? 'Διαγράφηκε ✓' : `Διαγράφηκαν ${list.length} ✓`, (gone) => paintSoon(X.pool(gone, (e) => X.save(null, { cal: e.cal, s: e.s, l: e.l, n: e.n, ad: e.ad, a: e.a, b: e.b })), 'Επανήλθαν'));
}
/** Ακύρωση: μένουν στο ημερολόγιο με ❌ και χωρίς ειδοποιήσεις (στα επαναλαμβανόμενα μόνο αυτή τη φορά) · αν είναι όλα ήδη ακυρωμένα: Επαναφορά */
function selCancel() {
  const list = [...(sel?.keys || [])].map(evByKey).filter(Boolean); sel = null; if (!list.length) return paint();
  const on = !list.every(X.isX); const todo = list.filter((e) => X.isX(e) !== on);
  const p = X.pool(todo, (e) => X.cancel(e, on)).then((r) => {
    const ok = r.filter((x) => x.status === 'fulfilled').map((x) => x.value); if (!ok.length) throw r[0].reason;
    if (ok.length < r.length) setTimeout(() => ui.toast(`${r.length - ok.length} δεν άλλαξαν: ${fmtErr(r.find((x) => x.status === 'rejected').reason)}`, 5000), 6200);
    return ok;
  });
  paintSoon(p, on ? `Ακυρώθηκ${todo.length === 1 ? 'ε' : 'αν ' + todo.length} ✓` : `Επανήλθ${todo.length === 1 ? 'ε' : 'αν ' + todo.length} ✓`, (done) => paintSoon(X.pool(done, (e) => X.cancel(e, !on)), 'Αναιρέθηκε'));
}
function bind() {
  const q = (s) => root.querySelector(s);
  bindTop();
  const bs = q('[data-bs]'), hs = q('[data-hs]'); if (bs) bs.addEventListener('scroll', () => onScroll(bs, hs), { passive: true });
  q('[data-copycode]')?.addEventListener('click', async () => { try { const txt = await (await fetch('tools/reminders-gas.js', { cache: 'no-store' })).text(); await navigator.clipboard.writeText(txt); ui.toast('✓ Αντιγράφηκε'); } catch (e) { ui.toast('Δεν αντιγράφηκε: ' + e.message, 5000); } });
  q('[data-retry]')?.addEventListener('click', () => { X.forget(); load(true); });
  q('[data-bdhelp]')?.addEventListener('click', bdHelp);
  root.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { X.quick(b.dataset.q); paint(); load(true); }; });
  const wrap = q('.cx-wrap'); if (!wrap) return;
  wrap.addEventListener('touchstart', onDown, { passive: true });
  wrap.addEventListener('mousedown', onDown);
  wrap.addEventListener('click', onClick);
  wrap.addEventListener('contextmenu', (ev) => {
    const el = ev.target.closest('.cx-ev'); if (!el) return; ev.preventDefault();
    if (Date.now() - lastTouch < 1500) return;                                 // στο κινητό το κάνει ήδη το παρατεταμένο πάτημα
    const e = evByKey(el.dataset.k); if (e) { select(e, !!sel); paint(); }
  });
}
const evByKey = (k) => X.inRange(addDays(start, -40), addDays(start, 60)).find((e) => X.keyOf(e) === k);
const pt = (ev) => (ev.touches ? ev.touches[0] || ev.changedTouches[0] : ev);
function slotAt(x, y) {
  const cols = [...root.querySelectorAll('.cx-col')]; const col = cols.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; }) || (x < cols[0].getBoundingClientRect().left ? cols[0] : cols[cols.length - 1]);
  const r = col.getBoundingClientRect(); return { col, day: col.dataset.day, m: ((y - r.top) / HH) * 60, r };
}
function onClick(ev) {
  if (drag || Date.now() - (onClick.block || 0) < 400) return;
  if (sel) { const el = ev.target.closest('.cx-ev'); const e = el && evByKey(el.dataset.k); if (e) { select(e, true); paint(); } return; }   // πάτημα δίπλα: η επιλογή μένει (έξοδος μόνο με ✓)
  const el = ev.target.closest('.cx-ev'); if (el) { const e = evByKey(el.dataset.k); if (e) details(e); return; }
  const col = ev.target.closest('.cx-col'); if (!col) return;
  const m = Math.floor(slotAt(ev.clientX, ev.clientY).m / 30) * 30;
  edit(null, { cal: undefined, a: at(col.dataset.day, m), b: at(col.dataset.day, m + 60), ad: 0, s: '' });
}
let sw = null;
function onDown(ev) {
  const touch = ev.type === 'touchstart'; const p = pt(ev);
  if (!touch && ev.button !== 0) return;
  if (touch) lastTouch = Date.now();
  const hd = ev.target.closest('.cx-h');
  if (hd) {                                                                     // λαβή: αλλαγή ώρας αρχής (πάνω) ή τέλους (κάτω)
    const e = evByKey(hd.dataset.k); const el = root.querySelector(`.cx-ev[data-k="${CSS.escape(hd.dataset.k)}"]`); if (!e || !el || el.classList.contains('tmp')) return;
    if (!touch) ev.preventDefault();
    drag = { e, el, h: hd, rs: hd.dataset.h, live: true, touch, x0: p.clientX, y0: p.clientY, top0: parseFloat(el.style.top), hgt0: parseFloat(el.style.height) + 2, ht0: parseFloat(hd.style.top) };
    document.body.classList.add('cx-dragging');
    if (touch) { addTouchEnd(); document.addEventListener('touchmove', onMove, { passive: false }); } else { document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp, { once: true }); }
    return;
  }
  const el = ev.target.closest('.cx-ev');
  sw = touch && ev.touches.length === 1 ? { x: p.clientX, y: p.clientY, t: Date.now() } : null;
  if (!el || el.classList.contains('tmp')) { if (touch) addTouchEnd(); return; }
  const e = evByKey(el.dataset.k); if (!e) return;
  const r = el.getBoundingClientRect();
  drag = { e, el, x0: p.clientX, y0: p.clientY, dy: p.clientY - r.top, live: false, touch, ad: !!el.closest('.cx-ac'), quick: isSel(e) };
  if (touch) { if (!drag.quick) drag.timer = setTimeout(() => lift(true), 420); addTouchEnd(); document.addEventListener('touchmove', onMove, { passive: false }); }
  else { document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp, { once: true }); }
}
function addTouchEnd() { document.addEventListener('touchend', onUp, { once: true }); document.addEventListener('touchcancel', onUp, { once: true }); }
function lift(press = false) {
  if (!drag) return; drag.live = true; navigator.vibrate?.(25);
  if (press) { select(drag.e, !!sel && !isSel(drag.e)); if (!isSel(drag.e)) select(drag.e, true); drag.el.classList.add('sel'); pending = true; refreshBar(); }
  const r = drag.el.getBoundingClientRect(); const g = drag.el.cloneNode(true); g.className = 'cx-ev cx-ghost';
  g.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:50`;
  document.body.appendChild(g); drag.g = g; drag.el.style.opacity = copyMode ? '1' : '.35'; document.body.classList.add('cx-dragging');
}
function onMove(ev) {
  if (!drag) return; const p = pt(ev);
  if (!drag.live) {
    if (Math.hypot(p.clientX - drag.x0, p.clientY - drag.y0) > 8) { if (drag.touch && !drag.quick) { clearTimeout(drag.timer); end(); return; } lift(); } else return;
  }
  if (ev.cancelable) ev.preventDefault();
  drag.lx = p.clientX; drag.ly = p.clientY; place();
  // κοντά στις άκρες: κύλιση πάνω/κάτω, ή αλλαγή ημερών (δεξιά/αριστερά)
  // πάνω όριο = κάτω άκρη της σταθερής κεφαλίδας (μπάρα + μέρες + ολοήμερα), κάτω = πάνω άκρη της μπάρας πλοήγησης / αστεριών
  clearInterval(drag.auto); const W = innerWidth;
  const top = (root.querySelector('.cx-sticky')?.getBoundingClientRect().bottom || 120) + 50;
  const bot = Math.min(innerHeight, ...[...document.querySelectorAll('#nav, .cx-bar')].map((n) => n.getBoundingClientRect().top).filter((y) => y > 0)) - 50;
  const speed = () => Math.min(28, 6 + Math.max(top - drag.ly, drag.ly - bot, 0) / 3);
  if (p.clientY < top || p.clientY > bot || p.clientX < 30 || p.clientX > W - 30) drag.auto = setInterval(() => {
    if (!drag) return;
    if (drag.ly < top && scrollY > 0) scrollBy(0, -speed()); else if (drag.ly > bot) scrollBy(0, speed());
    if (!drag.rs && (drag.lx < 30 || drag.lx > W - 30)) { const bs = root.querySelector('[data-bs]'); bs.classList.add('free'); bs.scrollLeft += drag.lx < 30 ? -Math.max(6, cw / 12) : Math.max(6, cw / 12); }
    place();
  }, 30);
}
function place() {
  if (drag.rs) return resize();
  const s = slotAt(drag.lx, drag.ly); const g = drag.g;
  if (drag.ad || drag.e.ad) { g.style.left = s.r.left + 'px'; g.style.width = s.r.width - 2 + 'px'; g.style.top = drag.ly - drag.dy + 'px'; drag.to = { day: s.day }; return; }
  const raw = (((drag.ly - drag.dy) - s.r.top) / HH) * 60, m0 = mins(drag.e.a);           // βήμα 15΄ από την αρχική ώρα (το 08:10 μένει :10)
  const m = Math.max(0, Math.min(1440 - 15, m0 + Math.round((raw - m0) / 15) * 15));
  g.style.left = s.r.left + 1 + 'px'; g.style.width = s.r.width - 3 + 'px'; g.style.top = s.r.top + (m * HH) / 60 + 'px';
  g.querySelector('.tm') && (g.querySelector('.tm').textContent = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  drag.to = { day: s.day, m };
  const dur = new Date(drag.e.b) - new Date(drag.e.a); if (!drag.e.ad && !drag.ad) { const na = at(s.day, m); setTxt(na, new Date(new Date(na).getTime() + dur).toISOString()); }
}
function resize() {
  const d = drag, e = d.e; const day = X.dayOf(e.a, false); const sm = mins(e.a), em = mins(e.b) || 1440;
  const top = d.el.closest('.cx-col').getBoundingClientRect().top; const raw = ((d.ly - top) / HH) * 60;
  let a = sm, b = em;
  if (d.rs === 't') a = Math.max(0, Math.min(em - 15, sm + Math.round((raw - sm) / 15) * 15));
  else b = Math.min(1440, Math.max(sm + 15, em + Math.round((raw - em) / 15) * 15));
  d.el.style.top = (a * HH) / 60 + 'px'; d.el.style.height = ((b - a) * HH) / 60 - 2 + 'px';
  d.h.style.top = (d.rs === 't' ? (a * HH) / 60 - 12 : (b * HH) / 60 - 14) + 'px';
  const t = d.el.querySelector('.tm'); if (t) t.textContent = `${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
  d.to = { a: at(day, a), b: at(day, b) }; setTxt(d.to.a, d.to.b);
}
function end() {
  if (!drag) return; clearTimeout(drag.timer); clearInterval(drag.auto); drag.g?.remove(); if (drag.el) drag.el.style.opacity = '';
  document.body.classList.remove('cx-dragging'); document.removeEventListener('touchmove', onMove); document.removeEventListener('mousemove', onMove); drag = null;
  const bs = root?.querySelector('[data-bs].free'); if (bs) { bs.classList.remove('free'); bs.scrollTo({ left: Math.round(bs.scrollLeft / cw) * cw, behavior: 'smooth' }); }
  if (pending) setTimeout(paint, 400);
}
function onUp(ev) {
  if (!drag) return; const d = drag; const live = d.live; const to = d.to; end();
  if (live) onClick.block = Date.now();
  if (!live || !to) { if (sel) setTxt(); return; }
  const e = d.e; let na, nb;
  if (d.rs) { if (new Date(to.a) - new Date(e.a) || new Date(to.b) - new Date(e.b)) commit(e, to.a, to.b, 'Νέα διάρκεια ✓'); else paint(); return; }
  if (e.ad) { const len = Math.max(1, Math.round((parseISO(e.b) - parseISO(e.a)) / 864e5)); na = to.day; nb = addDays(to.day, len); }
  else if (d.ad) { const off = Math.round((parseISO(to.day) - parseISO(X.dayOf(e.a, false))) / 864e5); na = new Date(new Date(e.a).getTime() + off * 864e5).toISOString(); nb = new Date(new Date(e.b).getTime() + off * 864e5).toISOString(); }
  else { const dur = new Date(e.b) - new Date(e.a); na = at(to.day, to.m); nb = new Date(new Date(na).getTime() + dur).toISOString(); }
  if (na === e.a || (!e.ad && new Date(na).getTime() === new Date(e.a).getTime())) return;
  if (copyMode) paintSoon(X.copy(e, na, nb), 'Αντιγράφηκε ✓', (done) => paintSoon(X.del(done), 'Αναιρέθηκε'));
  else commit(e, na, nb, `Μετακινήθηκε ✓${e.r ? ' (μόνο αυτή τη φορά)' : ''}`);
}
/** μετακίνηση / νέα διάρκεια· στην επιλογή η αναίρεση είναι το ↶ πάνω */
function commit(e, na, nb, ok) {
  const k0 = X.keyOf(e); const p = X.move(e, na, nb); const k1 = X.keyOf({ ...e, a: na }); rekey(k0, k1);
  const back = (moved) => { const q = X.move(moved, e.a, e.b); rekey(X.keyOf(moved), k0); q.then((r) => rekey(k0, X.keyOf(r))).catch(() => {}); return q; };
  p.then((m) => rekey(k1, X.keyOf(m))).catch(() => rekey(k1, k0));
  if (sel) { sel.hist.push(() => paintSoon(p.then(back), 'Αναιρέθηκε')); paintSoon(p, ok); }
  else paintSoon(p, ok, (moved) => paintSoon(back(moved), 'Αναιρέθηκε'));
}
function scrollToHour() {
  requestAnimationFrame(() => { const b = root?.querySelector('.cx-body'); if (!b) return; const evs = X.inRange(range()[0], range()[nDays() - 1]).filter((e) => !e.ad);
    const first = Math.min(8 * 60, ...evs.map((e) => mins(e.a))); const y = b.getBoundingClientRect().top + scrollY - (root.querySelector('.cx-sticky')?.offsetHeight || 0) - 70 + ((Math.max(0, first - 30)) * HH) / 60; scrollTo(0, Math.max(0, y)); });
}

export default {
  keepScroll: true,
  html(params, u) {
    ui = u; const d = params.find((p) => /^\d{4}-/.test(p)); this.isNew = params.includes('new');
    if (d) start = nDays() === 7 ? monday(d) : nDays() === 3 && start && range().includes(d) ? start : d; else if (!start) start = fixStart(iso(new Date()));
    return '<div class="cx" data-sw></div>';
  },
  mount(el, params, u) {
    ui = u; root = el.querySelector('.cx'); X.adopt(); paint(); scrollToHour();
    if (params.length) history.replaceState(null, '', '#/cal');                  // από το widget: μία φορά
    if (this.isNew) { const d = params.find((p) => /^\d{4}-/.test(p)) || iso(new Date()); const m = d === iso(new Date()) ? Math.min(23 * 60, (new Date().getHours() + 1) * 60) : 9 * 60; edit(null, { a: at(d, m), b: at(d, m + 60), ad: 0, s: '' }); }
    if (X.ready() && !X.cals.length) X.loadCals().then(() => load(true)).catch((e) => { err = X.scriptOld ? '' : fmtErr(e); paint(); }); else load();
    clearInterval(this.tick); this.tick = setInterval(() => { if (!root?.isConnected) return clearInterval(this.tick); if (!drag && document.visibilityState === 'visible') { load(); const n = root.querySelector('.cx-now'); if (n) n.style.top = (mins(Date.now()) * HH) / 60 + 'px'; } }, 60000);
  },
};
