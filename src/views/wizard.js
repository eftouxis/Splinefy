// #/wizard — 🧙 Wizard: σκορ παρτίδας, οδηγίες, ιστορικό
import { esc, dShort, pad } from '../util.js';
import * as store from '../store.js';
import * as W from '../wizard.js';
import { sheet } from './lessons/ui.js';

const COL = ['#e05a4f', '#e9a23b', '#2e9d5b', '#5b8def'];
let tab = 'game', F = null, cur = null, uiRef = null;
try { cur = localStorage.getItem('wizCur'); } catch (_) { /* */ }
const open = (id) => { cur = id; try { localStorage.setItem('wizCur', id || ''); } catch (_) { /* */ } };
const G = () => W.game(cur) || W.games().find((g) => !W.over(g)) || null;

// η οθόνη μένει ανοιχτή όσο η σελίδα του Wizard έχει παρτίδα που παίζεται
let lock = null, want = false, asking = false;
async function wake(on) {
  want = on;
  if (!on) { const l = lock; lock = null; try { await l?.release(); } catch (_) { /* */ } return; }
  if (lock || asking || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  asking = true;
  try { const l = await navigator.wakeLock.request('screen'); l.addEventListener('release', () => { if (lock === l) lock = null; }); lock = l; } catch (_) { lock = null; }
  asking = false; if (!want) wake(false);
}
const here = () => /^#\/wizard/.test(location.hash);
const awake = () => { const g = here() && !F && G(); wake(!!g && !W.over(g)); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && here()) awake(); });
window.addEventListener('hashchange', () => { if (!here()) wake(false); if (!isFull()) sysFull(false); });

// πλήρης οθόνη = #/wizard/full: μόνο σκορ και γύρος. Το «πίσω» του κινητού γυρίζει στην κανονική σελίδα.
// Οι μπάρες του κινητού κρύβονται όπου το επιτρέπει ο browser, αλλιώς μένουν μόνο αυτές.
const isFull = () => /^#\/wizard\/full/.test(location.hash);
let came = false;
async function sysFull(on) {
  try { if (on) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); else if (document.fullscreenElement) await document.exitFullscreen(); } catch (_) { /* */ }
}
function leaveFull() {
  if (!isFull()) return; sysFull(false);
  if (came) { came = false; history.back(); } else { history.replaceState(history.state, '', '#/wizard'); uiRef.render(); }
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leaveFull(); });

// το «Αναίρεση» φεύγει με το επόμενο πάτημα, για να μη σκεπάζει κουμπιά
const hush = () => document.querySelectorAll('.toast:not(.undo)').forEach((t) => t.remove());
const sg = (n) => (n < 0 ? `−${-n}` : `${n}`), sp = (n) => (n > 0 ? `+${n}` : sg(n));
const cls = (n) => (n > 0 ? 'pos' : 'neg');
const dot = (i) => `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${COL[i]};flex:none"></span>`;
// όποιος λέει τώρα πρόβλεψη: γεμάτο με το χρώμα του, σκούρα γράμματα και στα δύο θέματα
const lit = (i) => `background:${COL[i]};color:#10161c;--muted:#10161c;`;
const hhmm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const long = (m) => { const h = Math.floor(m / 60), r = m % 60; return [h && (h === 1 ? '1 ώρα' : `${h} ώρες`), r && (r === 1 ? '1 λεπτό' : `${r} λεπτά`)].filter(Boolean).join(' και '); };
const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} και ${a[a.length - 1]}`);
const step = (k, i, v, lo, hi, name) => `<div class="row" role="group" aria-label="${esc(name)}" style="gap:0;background:var(--chip);border-radius:12px;flex:none">
  <button class="btn ghost" style="width:46px;height:46px;padding:0;font-size:24px" data-st="${k}|${i}|-1" aria-label="Λιγότερες" ${v <= lo ? 'disabled' : ''}>−</button><b style="width:30px;text-align:center;font-size:20px">${v}</b>
  <button class="btn ghost" style="width:46px;height:46px;padding:0;font-size:24px" data-st="${k}|${i}|1" aria-label="Περισσότερες" ${v >= hi ? 'disabled' : ''}>+</button></div>`;
const tricks = (w, n) => { const s = W.sum(w), d = n - s;
  return `<div class="center ${d ? 'neg' : 'pos'}" style="font-weight:700;margin:12px 0">Μπάζες: ${s} από ${n}${d > 0 ? (d === 1 ? '. Λείπει 1' : `. Λείπουν ${d}`) : d < 0 ? (d === -1 ? '. Περισσεύει 1' : `. Περισσεύουν ${-d}`) : ''}</div>`; };

// σύρσιμο παικτών, μόνο μέχρι να γραφτεί ο 1ος γύρος: [data-mvs] γύρω γύρω, [data-mv=θέση] ο καθένας, [data-grip] από πού πιάνεται
let dragging = false;
const grip = '<span data-grip data-sw aria-hidden="true" style="touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;color:var(--muted);font-size:20px;line-height:1;padding:12px 8px;margin:-12px 0 -12px -8px;flex:none">⠿</span>';
function movable(box, done) {
  const it = [...box.querySelectorAll('[data-mv]')];
  it.forEach((e, a) => (e.matches('[data-grip]') ? e : e.querySelector('[data-grip]')).addEventListener('pointerdown', (ev) => {
    if (dragging || !ev.isPrimary || ev.button) return;
    const h = ev.currentTarget, x0 = ev.clientX, y0 = ev.clientY, c = it.map((q) => { const r = q.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    let b = a, go = false; dragging = true; try { h.setPointerCapture(ev.pointerId); } catch (_) { /* */ }
    const move = (m) => {
      if (m.pointerId !== ev.pointerId) return; const dx = m.clientX - x0, dy = m.clientY - y0;
      if (!go) { if (Math.hypot(dx, dy) < 8) return; go = true; it.forEach((q) => { q.style.transition = q === e ? 'none' : 'transform .15s'; }); e.style.position = 'relative'; e.style.zIndex = 5; e.style.opacity = '.85'; }
      const far = c.map(([x, y]) => Math.hypot(c[a][0] + dx - x, c[a][1] + dy - y)); b = far.indexOf(Math.min(...far));
      W.shift([...c.keys()], a, b).forEach((i, k) => { it[i].style.transform = i === a ? `translate(${dx}px,${dy}px)` : `translate(${c[k][0] - c[i][0]}px,${c[k][1] - c[i][1]}px)`; });
    };
    const end = (m) => {
      if (m.pointerId !== ev.pointerId) return;
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end); dragging = false;
      if (go && b !== a && m.type === 'pointerup') done(W.shift([...c.keys()], a, b)); else it.forEach((q) => { q.style.transform = q.style.opacity = q.style.zIndex = ''; });
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  }));
}

// ---- νέα παρτίδα / ρυθμίσεις ----
const auto = /^Παίκτης \d$/;
function blank() {
  const g = W.games()[0], names = g ? g.names.map((x) => (auto.test(x) ? '' : x)) : [], n = g ? names.length : 3;
  return { n, names: [...names, '', '', '', ''].slice(0, 4), rounds: W.maxRounds(n), dealer: 0, rule: true };
}
const nm = (i) => F.names[i].trim() || `Παίκτης ${i + 1}`;
function formHtml() {
  const ix = [...Array(F.n).keys()], pl = W.players(), used = ix.map((i) => F.names[i].trim()), full = used.every(Boolean);
  return `<div class="card">
    ${F.id ? '' : `<label class="f"><span>Πόσοι παίζουν</span></label><div class="seg" style="margin:-8px 0 12px">${W.NUM.map((n) => `<button data-n="${n}" class="${F.n === n ? 'on' : ''}">${n}</button>`).join('')}</div>`}
    <div class="small muted" style="margin:0 0 8px 2px">Παίκτες με τη σειρά που κάθεστε, δεξιόστροφα</div>
    <div class="grid2" ${F.fix ? '' : 'data-mvs'}>${ix.map((i) => `<label class="f" data-mv="${i}"><span style="display:flex;align-items:center;gap:6px">${F.fix ? '' : grip}${dot(i)} Παίκτης ${i + 1}</span><input name="wn${i}" data-nm="${i}" maxlength="16" autocomplete="off" value="${esc(F.names[i])}"></label>`).join('')}</div>
    ${F.fix ? '' : `<label class="f"><span>Ποιος μοιράζει στον 1ο γύρο</span></label><div class="chips" style="margin:-6px 0 12px">${ix.map((i) => `<button class="chip ${F.dealer === i ? 'on' : ''}" data-dl="${i}">${esc(nm(i))}</button>`).join('')}</div>`}
    ${pl.length ? `<div class="row"><span class="small muted grow" style="font-weight:600">Αποθηκευμένοι παίκτες</span><button class="btn sm ghost" data-tidy>${F.tidy ? 'Τέλος' : 'Αφαίρεση'}</button></div>
    <div class="chips" style="margin-bottom:8px">${pl.map((x, i) => (F.tidy ? `<button class="chip" data-forget="${i}">${esc(x)} ✕</button>` : `<button class="chip ${used.includes(x) ? 'on' : ''}" data-pick="${i}" ${!used.includes(x) && full ? 'disabled style="opacity:.45"' : ''}>${esc(x)}</button>`)).join('')}</div>` : ''}
    <div class="row" style="margin-bottom:10px"><div class="grow"><b>Γύροι</b><div class="small muted">Μέχρι ${W.maxRounds(F.n)} για ${F.n} παίκτες</div></div>${step('r', 0, F.rounds, Math.max(1, F.min || 0), W.maxRounds(F.n), 'Γύροι')}</div>
    <label class="row" style="gap:10px;margin-bottom:14px"><input type="checkbox" name="wrule" style="width:22px;height:22px;flex:none" ${F.rule ? 'checked' : ''}><span>Κανόνας ±1: οι προβλέψεις δεν βγαίνουν ίσες με τις μπάζες</span></label>
    <button class="btn primary" style="width:100%" data-start>${F.id ? 'Αποθήκευση' : 'Ξεκινάμε'}</button>
    ${F.id || G() ? `<button class="btn ghost" style="width:100%;margin-top:6px" data-cancel>${F.id ? 'Άκυρο' : 'Πίσω στην παρτίδα'}</button>` : ''}</div>`;
}

// ---- παρτίδα ----
const exitBtn = '<button class="btn" data-unfull aria-label="Έξοδος από την πλήρη οθόνη">✕</button>';
const undoBtn = (g, x) => `<button class="btn" data-undo aria-label="Αναίρεση" style="width:44px;height:44px;padding:0;font-size:22px;flex:none" ${W.canUndo(g, x) ? '' : 'disabled'}>↶</button>`;
/** οι θέσεις αλλάζουν μόνο στις προβλέψεις του 1ου γύρου */
const seats = (g) => !g.done.length && W.draft(g).ph === 'b';
const cards = (n) => (n === 1 ? '1 κάρτα' : `${n} κάρτες`), won = (n) => (n === 1 ? '1 μπάζα' : `${n} μπάζες`);
const the = (x) => `${W.fem(x) ? 'η' : 'ο'} ${esc(x)}`, The = (x) => `${W.fem(x) ? 'Η' : 'Ο'} ${esc(x)}`;
const role = (g, r, i) => (i === W.order(g, r)[0] ? `παίζει ${W.fem(g.names[i]) ? 'πρώτη' : 'πρώτος'}` : i === W.dealer(g, r) ? 'μοιράζει' : '');
const upTo = (x) => [...Array(x.r + 2).keys()];
/** προβλέψεις: οι αριθμοί για όποιον λέει τώρα, ένα πάτημα και πάει στον επόμενο */
function bidNums(g, x, i) {
  const ban = W.banned(g, x, i), now = x.s[i] ? x.b[i] : null;
  const look = (v) => (v === ban ? 'background:#b3261e;color:#fff;opacity:1;text-decoration:line-through;box-shadow:0 0 0 3px #fff' : v === now ? 'background:var(--ink);color:var(--bg);box-shadow:0 0 0 3px #10161c' : 'background:var(--card);color:var(--ink)');
  return `${ban === null ? '' : `<div data-ban class="wz-ban">⛔ Δεν μπορεί να πει ${ban}</div>`}
    <div class="wz-nums">${upTo(x).map((v) => `<button class="btn" data-bid="${i}|${v}" style="${look(v)}" ${v === ban ? 'disabled' : ''}>${v}</button>`).join('')}</div>`;
}
/** μπάζες: χρώμα έχει μόνο η πρόβλεψη. Ό,τι πατήθηκε παίρνει ✓ και οι άλλοι αριθμοί του παίκτη σβήνουν. Πατιούνται με όποια σειρά να 'ναι */
function gotNums(x, i) {
  const max = W.most(x, i);
  return `<div class="wz-nums">${upTo(x).map((v) => { const on = x.k[i] && v === x.w[i], said = v === x.b[i];
    return `<button class="btn${on ? ' on' : x.k[i] || v > max ? ` dim${said ? ' pr' : ''}` : ''}" data-got="${i}|${v}" style="${said ? `background:${COL[i]};color:#10161c` : on ? 'background:var(--ink);color:var(--bg)' : ''}" ${v > max ? 'disabled' : ''}>${v}</button>`; }).join('')}</div>`;
}
/** μπάζες: τι πόντους παίρνει όποιος μπήκε, αλλιώς ο ρόλος του. Την πρόβλεψη τη δείχνει το χρώμα */
const gotText = (g, x, i) => (x.k[i] ? `<b>${sp(W.pts(x.b[i], x.w[i]))} πόντοι</b>` : role(g, x.r, i));
/** σύμβολα από το ίδιο το παιχνίδι: Μάγος για όποιον προηγείται, Γελωτοποιός για τον τελευταίο */
const face = (name, m) => (m > 0 ? (W.fem(name) ? '🧙‍♀️' : '🧙‍♂️') : m < 0 ? '🤡' : '');
const rowName = (g, i, sub) => `<div class="grow"><b style="overflow-wrap:anywhere">${esc(g.names[i])}</b><div class="small muted">${sub}</div></div>`;
/** η γραμμή ενός παίκτη: λέει τώρα / είπε ή περιμένει / μπάζες */
function rowHtml(g, x, i, t, mv) {
  const ro = role(g, x.r, i);
  if (x.ph === 'w') return `<div class="wz-got" data-mv="${i}"><div class="row who">${dot(i)}${rowName(g, i, gotText(g, x, i))}</div>${gotNums(x, i)}</div>`;
  if (i === t) return `<div class="wz-pad" data-mv="${i}" data-pad style="${lit(i)}"><div class="row">${mv ? grip : ''}<b style="width:12px;flex:none">▶</b><div class="grow" style="font-size:24px;font-weight:800;overflow-wrap:anywhere">${esc(g.names[i])}</div><b>πόσες μπάζες;</b></div>${bidNums(g, x, i)}</div>`;
  return `<div class="row" data-mv="${i}" style="margin:0 -8px;padding:7px 8px;border-bottom:1px solid var(--line)">${mv ? grip : ''}${dot(i)}${rowName(g, i, ro)}<button class="btn" style="min-width:60px;height:46px;padding:0;font-size:22px;font-weight:700" data-ed="${i}" aria-label="Πρόβλεψη ${esc(g.names[i])}">${x.s[i] ? x.b[i] : '–'}</button></div>`;
}
const dealPick = (g, r) => `<div class="wz-deal"><span class="small muted">Ποιος μοιράζει πρώτος</span><div class="chips">${g.names.map((x, i) => `<button class="chip ${W.dealer(g, r) === i ? 'on' : ''}" data-deal="${i}">${esc(x)}</button>`).join('')}</div></div>`;
const HINT = 'Πάτα πόσες έκανε όποιος πήρε μπάζες. Οι υπόλοιποι παίρνουν 0. Χρωματιστή είναι η πρόβλεψη.';
/** κάτω από τους παίκτες: σύνολο προβλέψεων ή πόσες μπάζες μένουν */
function footHtml(g, x) {
  const n = x.r + 1, all = x.s.every(Boolean), bad = all && W.clash(g, x.b, n), s = W.sum(x.b), left = W.most(x, -1);
  if (x.ph === 'w') return `<div class="row" style="margin-top:12px"><button class="btn sm" data-prev>‹ Προβλέψεις</button><div class="grow muted" style="font-weight:600;text-align:right">${x.k.some(Boolean) ? `${left === 1 ? 'Μένει' : 'Μένουν'} ${won(left)}` : `Είπαν ${s} για ${won(n)}`}</div></div>`;
  return `<div class="center ${bad ? '' : 'muted'}" style="font-weight:600;margin:12px 0;${bad ? 'background:#b3261e;color:#fff;border-radius:10px;padding:10px;font-size:18px' : ''}">Σύνολο ${s} για ${won(n)}${bad ? '. Με τον κανόνα ±1 δεν επιτρέπεται' : ''}</div>${all ? `<button class="btn primary" style="width:100%" data-next ${bad ? 'disabled' : ''}>Συνέχεια στις μπάζες</button>` : ''}`;
}
const phase = (x) => (x.ph === 'b' ? 'Προβλέψεις' : 'Μπάζες που πήραν');
const fullHead = (g, x) => `<div class="wz-head"><div class="l"><span class="r">Γύρος <b>${x.r + 1}</b><small> από ${g.rounds}</small></span><span class="k">🂠 ${cards(x.r + 1)}</span></div><div class="h">${phase(x)}</div><div class="e">${undoBtn(g, x)}${exitBtn}</div></div>`;
function roundHtml(g) {
  const x = W.draft(g), r = x.r, bid = x.ph === 'b', t = bid ? W.turn(g, x) : null, mv = seats(g);
  return `<div class="card" data-sw>${isFull() ? fullHead(g, x) : `<div class="row"><div class="mid grow">Γύρος ${r + 1} από ${g.rounds}</div><span class="muted">${cards(r + 1)}</span></div>
    <div class="row" style="margin:8px 0 2px"><div class="grow" style="font-weight:600">${phase(x)}</div>${undoBtn(g, x)}</div>`}${bid ? '' : `<div class="small muted">${HINT}</div>`}
    ${bid && !r ? dealPick(g, r) : ''}
    <div ${mv ? 'data-mvs' : ''}>${g.names.map((_, i) => rowHtml(g, x, i, t, mv)).join('')}</div>
    ${footHtml(g, x)}</div>`;
}
/** πλήρης οθόνη σε tablet και υπολογιστή: μία στήλη για κάθε παίκτη, σκορ πάνω και οι αριθμοί του από κάτω */
const wide = window.matchMedia('(min-width: 700px)');
wide.addEventListener('change', () => { if (isFull()) uiRef?.render(); });
function boardHtml(g) {
  const x = W.draft(g), r = x.r, bid = x.ph === 'b', t = bid ? W.turn(g, x) : null, mv = seats(g), tot = W.totals(g), mk = W.marks(g), c = r + 2 <= 4 ? 2 : r + 2 <= 9 ? 3 : 4;
  return `<div class="wz-full wz-board" data-sw>${fullHead(g, x)}${bid ? (r ? '' : dealPick(g, r)) : `<div class="wz-hint">${HINT}</div>`}
    <div class="wz-cols" ${mv ? 'data-mvs' : ''} style="--c:${c};--c2:${Math.min(c, 3)};--r:${Math.ceil((r + 2) / c)};grid-template-columns:repeat(${g.names.length},minmax(0,1fr))">${g.names.map((name, i) => `<section data-mv="${i}" ${i === t ? 'data-pad' : ''} style="border-top-color:${COL[i]};${i === t ? lit(i) : ''}">
      <div class="tp" ${mv ? 'data-grip style="touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab"' : ''}><div class="n">${mk[i] ? `<span data-crown>${face(name, mk[i])}</span> ` : ''}${esc(name)}</div><div class="s" data-tot="${i}">${sg(tot[i])}</div><div class="o">${bid ? role(g, r, i) : gotText(g, x, i)}</div></div>
      ${!bid ? gotNums(x, i) : i === t ? `<div class="q">πόσες μπάζες;</div>${bidNums(g, x, i)}` : `<button class="btn said" data-ed="${i}" aria-label="Πρόβλεψη ${esc(name)}">${x.s[i] ? `<small>είπε</small>${x.b[i]}` : '<span class="muted">–</span>'}</button>`}</section>`).join('')}</div>
    <div class="foot">${footHtml(g, x)}</div></div>`;
}
const NEWS = { all: () => '🎯 Όλοι έπεσαν μέσα!', none: () => '🙈 Κανείς δεν έπεσε μέσα!', lead: (x) => `${face(x, 1)} ${The(x)} περνάει μπροστά!`, run: (x, n) => `🔥 ${The(x)} έχει ${n} σωστές στη σειρά!`, miss: (x, n) => `💥 ${The(x)} έπεσε έξω κατά ${n}!`, last: (x) => `🤡 ${The(x)} πάει ${W.fem(x) ? 'τελευταία' : 'τελευταίος'}!` };
/** τέλος παρτίδας: βάθρο με τη σειρά 2, 1, 3, 4 και τρία πράγματα που ξεχώρισαν */
function endHtml(g) {
  const t = W.totals(g), pl = W.places(g), mk = W.marks(g), f = W.facts(g), w = W.winners(g), by = g.names.map((_, i) => i).sort((a, b) => t[b] - t[a]), ord = [by[1], by[0], ...by.slice(2)], who = (l) => esc(and(l.map((i) => g.names[i])));
  return `<div class="card center wz-end"><div class="mid" data-win>${w.length > 1 ? 'Ισοπαλία: ' : 'Νίκη για: '}${esc(and(w))}</div><div class="muted">${g.done.length === 1 ? '1 γύρος' : `${g.done.length} γύροι`}</div>
    <div class="wz-pod">${ord.map((i) => `<div><div class="f">${face(g.names[i], mk[i]) || ['', '', '🥈', '🥉'][pl[i]] || ''}</div><b class="n">${esc(g.names[i])}</b><div class="b" style="height:${[0, 132, 100, 74, 52][pl[i]]}px;${pl[i] === 1 ? lit(i) : ''}"><b data-tot="${i}">${sg(t[i])}</b><small>${pl[i]}${W.fem(g.names[i]) ? 'η' : 'ος'}</small></div></div>`).join('')}</div>
    <div class="wz-facts">${[f.hits.n && `🔮 Περισσότερες σωστές προβλέψεις: <b>${who(f.hits.who)}</b>, ${f.hits.n} από ${g.done.length}`, f.run.n > 1 && `🔥 Μεγαλύτερο σερί: <b>${who(f.run.who)}</b>, ${f.run.n} στη σειρά`, f.worst.p < 0 && `💥 Χειρότερος γύρος: <b>${esc(g.names[f.worst.i])}</b>, ${sg(f.worst.p)} στον ${f.worst.r + 1}ο`].filter(Boolean).map((x) => `<div>${x}</div>`).join('')}</div>
    <button class="btn primary" style="width:100%" data-again>Νέα παρτίδα, ίδιοι παίκτες</button>${isFull() ? `<div style="margin-top:8px">${exitBtn}</div>` : ''}</div>`;
}
/** κομφετί μόλις γραφτεί ο τελευταίος γύρος: φεύγει μόνο του και δεν πιάνει πατήματα */
function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; const e = document.createElement('div'), R = Math.random; e.className = 'wz-conf'; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = [...Array(70)].map((_, k) => `<i style="left:${R() * 100}%;background:${COL[k % 4]};animation-duration:${2.2 + R() * 1.8}s;animation-delay:${R() * 0.9}s;--x:${R() * 160 - 80}px;--t:${R() * 900 + 360}deg"></i>`).join('');
  const off = () => e.remove(); setTimeout(off, 5000); window.addEventListener('hashchange', () => { if (!here()) off(); }, { once: true }); document.body.append(e);
}
/** ο γύρος γράφτηκε: ποιος μοιράζει τον επόμενο, και τι είπε, τι έκανε και τι πήρε ο καθένας. Μένει μέχρι να πατηθεί οπουδήποτε */
function announce(g) {
  document.querySelector('.wz-next')?.remove(); const r = g.done.length, d = g.done[r - 1], i = W.dealer(g, r), nw = W.news(g), e = document.createElement('div');
  e.className = 'wz-next'; e.setAttribute('role', 'status');
  e.innerHTML = `<div><div class="a" style="${lit(i)}"><div class="c" aria-hidden="true"><i></i><i></i><i></i></div><div class="t">Γύρος ${r + 1}</div><div class="n">${The(g.names[i])}</div><div class="m">μοιράζει ${cards(r + 1)}</div><div class="f">Παίζει ${W.fem(g.names[W.order(g, r)[0]]) ? 'πρώτη' : 'πρώτος'} ${the(g.names[W.order(g, r)[0]])}</div></div>
    ${nw ? `<div class="w">${NEWS[nw.k](g.names[nw.i] || '', nw.n)}</div>` : ''}
    <table><tr><th>Γύρος ${r}</th><th>είπε</th><th>έκανε</th><th>πόντοι</th></tr>${g.names.map((x, k) => { const p = W.pts(d.b[k], d.w[k]); return `<tr><td>${esc(x)}</td><td>${d.b[k]}</td><td>${d.w[k]}</td><td class="${cls(p)}">${sp(p)}</td></tr>`; }).join('')}</table></div>`;
  const off = () => e.remove(); e.addEventListener('click', off); window.addEventListener('hashchange', off, { once: true }); document.body.append(e);
}
function gameHtml(g) {
  const t = W.totals(g), run = g.names.map(() => 0), end = W.over(g), mv = seats(g), mk = W.marks(g);
  if (!end && isFull() && wide.matches) return boardHtml(g);
  const play = end ? endHtml(g) : `<div class="wz-tot" ${mv ? 'data-mvs' : ''} style="display:grid;grid-template-columns:repeat(${g.names.length},minmax(0,1fr));gap:8px;margin-bottom:12px">${g.names.map((x, i) => `<div class="card center" data-mv="${i}" data-sw ${mv ? 'data-grip' : ''} style="touch-action:pan-y;user-select:none;-webkit-user-select:none;margin:0;padding:6px 4px 12px;border-top:5px solid ${COL[i]}"><div style="height:32px;font-size:24px;line-height:32px" data-crown="${i}">${face(x, mk[i])}</div><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x)}</div><div class="big" data-tot="${i}">${sg(t[i])}</div></div>`).join('')}</div>
    ${roundHtml(g)}`;
  if (isFull()) return `<div class="wz-full">${play}</div>`;
  return `${play}
    ${g.done.length ? `<div class="card"><div class="mid">Πίνακας</div><div class="small muted" style="margin-bottom:6px">Πάτα έναν γύρο για διόρθωση. Κάτω από το σύνολο: πρόβλεψη/μπάζες και πόντοι του γύρου.</div>
    <table class="t" style="table-layout:fixed"><tr><th style="width:52px">Γύρος</th>${g.names.map((x, i) => `<th class="center" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-shadow:inset 0 -3px ${COL[i]}">${esc(x)}</th>`).join('')}</tr>
    ${g.done.map((d, r) => `<tr class="click" data-r="${r}"><td><button class="btn sm" data-rb aria-label="Διόρθωση γύρου ${r + 1}">${r + 1}</button></td>${g.names.map((_, i) => { const p = W.pts(d.b[i], d.w[i]); run[i] += p; return `<td class="center"><b>${sg(run[i])}</b><div class="small muted" style="white-space:nowrap">${d.b[i]}/${d.w[i]} <b class="${cls(p)}">${sp(p)}</b></div></td>`; }).join('')}</tr>`).join('')}</table></div>` : ''}
    <div class="grid2"><button class="btn" data-set>⚙️ Ρυθμίσεις</button><button class="btn" data-new>+ Νέα παρτίδα</button></div>`;
}
function editRound(r) {
  hush();
  const g = G(), n = r + 1, e = JSON.parse(JSON.stringify(g.done[r]));
  sheet('', (el, close) => {
    const draw = () => {
      el.innerHTML = `<div class="mid">Διόρθωση γύρου ${n}</div>${g.names.map((x, i) => { const p = W.pts(e.b[i], e.w[i]); return `<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row">${dot(i)}<b class="grow">${esc(x)}</b><b class="${cls(p)}">${sp(p)}</b></div>
        <div class="grid2 center small muted" style="margin-top:4px"><div>Πρόβλεψη<div style="display:flex;justify-content:center">${step('b', i, e.b[i], 0, n, `Πρόβλεψη ${x}`)}</div></div><div>Μπάζες<div style="display:flex;justify-content:center">${step('w', i, e.w[i], 0, n, `Μπάζες ${x}`)}</div></div></div></div>`; }).join('')}
        ${tricks(e.w, n)}<button class="btn primary" data-ok ${W.sum(e.w) !== n ? 'disabled' : ''}>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`;
      el.querySelectorAll('[data-st]').forEach((b) => { b.style.margin = 0; b.style.width = '46px'; });     // .sheet .btn: όλο το πλάτος
    };
    draw();
    el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.st) { const [k, i, d] = b.dataset.st.split('|'); e[k][i] += Number(d); draw(); return; }
      close(); if (b.dataset.ok === undefined) return;
      const now = W.game(g.id); if (!now?.done[r]) return; const old = now.done;
      await store.put(W.SP, g.id, { done: old.map((x, k) => (k === r ? e : x)) });
      uiRef.toast(`Ο γύρος ${n} διορθώθηκε`, 7000, { label: 'Αναίρεση', fn: () => store.put(W.SP, g.id, { done: old }) });
    });
  });
}

// ---- ιστορικό ----
function histHtml() {
  const l = W.games(); if (!l.length) return '<div class="card muted">Καμία παρτίδα ακόμα</div>';
  return l.map((g) => { const t = W.totals(g), end = W.over(g), pl = W.played(g);
    return `<div class="card" data-g="${esc(g.id)}"><div class="row"><b class="grow">${dShort(g.d)}/${g.d.slice(0, 4)}, ${hhmm(g.at)}</b><span class="small muted">${end ? 'Τελείωσε' : `Γύρος ${g.done.length + 1} από ${g.rounds}`}</span></div>
      ${end ? `<div class="mid" style="margin:4px 0">${W.winners(g).length > 1 ? 'Ισοπαλία: ' : `${face(W.winners(g)[0], 1)} `}${esc(and(W.winners(g)))}</div>` : ''}
      ${pl ? `<div class="small muted" data-dur style="margin-bottom:4px">Κράτησε ${long(pl.min)}, τελείωσε ${hhmm(pl.end)}</div>` : ''}
      ${g.names.map((x, i) => ({ x, i, p: t[i] })).sort((a, b) => b.p - a.p).map((o) => `<div class="row" style="padding:3px 0">${dot(o.i)}<span class="grow">${esc(o.x)}</span><b>${sg(o.p)}</b></div>`).join('')}
      <div class="row" style="margin-top:8px"><button class="btn sm grow" data-open>${end ? 'Άνοιγμα' : 'Συνέχεια'}</button><button class="btn sm ghost" style="color:var(--red)" data-del>Διαγραφή</button></div></div>`; }).join('');
}

// ---- οδηγίες (από το φυλλάδιο της Amigo) ----
const li = (a, o) => `<${o ? 'ol' : 'ul'} style="margin:6px 0 0;padding-left:20px;display:grid;gap:6px">${a.map((x) => `<li>${x}</li>`).join('')}</${o ? 'ol' : 'ul'}>`;
const RULES = [
  ['Πόντοι', `<div class="grid2" style="margin-top:6px"><div class="note"><b class="pos">Σωστή πρόβλεψη</b><div class="mid">20 + 10 × μπάζες</div>Είπες 2, πήρες 2: +40<br>Είπες 0, πήρες 0: +20</div><div class="note"><b class="neg">Λάθος πρόβλεψη</b><div class="mid">−10 × διαφορά</div>Είπες 3, πήρες 1: −20<br>Είπες 0, πήρες 1: −10</div></div><p style="margin:8px 0 0">Κερδίζει όποιος έχει τους περισσότερους πόντους μετά τον τελευταίο γύρο. Σε ισοπαλία η νίκη μοιράζεται.</p>`],
  ['Τράπουλα και γύροι', '<p style="margin:6px 0 0">60 φύλλα: τέσσερα χρώματα με αριθμούς 1 έως 13, 4 Μάγοι (Z) και 4 Γελωτοποιοί (N). Στον 1ο γύρο παίρνετε από 1 φύλλο, στον 2ο από 2 και ούτω καθεξής. Με 3 παίκτες είναι 20 γύροι, με 4 είναι 15.</p>'],
  ['Ένας γύρος με τη σειρά', li(['<b>Μοίρασμα.</b> Κάθε γύρο μοιράζει ο επόμενος, δεξιόστροφα.', '<b>Ατού.</b> Γυρίζετε το πάνω φύλλο από όσα περίσσεψαν και το χρώμα του είναι ατού. Γελωτοποιός: χωρίς ατού. Μάγος: διαλέγει χρώμα αυτός που μοίρασε, αφού δει τα φύλλα του. Αν μοιράστηκαν όλα τα φύλλα, δεν υπάρχει ατού.', '<b>Προβλέψεις.</b> Ξεκινά ο επόμενος από αυτόν που μοίρασε. Καθένας λέει πόσες μπάζες θα πάρει.', '<b>Παιχνίδι.</b> Ο ίδιος παίζει πρώτος. Όποιος παίρνει την μπάζα ξεκινά την επόμενη.'], 1)],
  ['Κανόνας ±1', '<p style="margin:6px 0 0">Το σύνολο των προβλέψεων δεν επιτρέπεται να βγαίνει ίσο με τις μπάζες του γύρου, οπότε κάποιος πέφτει σίγουρα έξω. Τον περιορισμό τον έχει ο τελευταίος που προβλέπει. Είναι παραλλαγή του παιχνιδιού: εδώ είναι ανοιχτός από την αρχή και κλείνει από τις Ρυθμίσεις της παρτίδας.</p>'],
  ['Τι φύλλο επιτρέπεται', li(['Ακολουθείς το χρώμα που άνοιξε, αν έχεις. Αλλιώς παίζεις ό,τι θέλεις.', 'Μάγο ή Γελωτοποιό παίζεις πάντα, ακόμη κι αν έχεις το χρώμα.', 'Αν ανοίξει Μάγος, οι υπόλοιποι παίζουν ό,τι θέλουν.', 'Αν ανοίξει Γελωτοποιός, το χρώμα το ορίζει το πρώτο φύλλο με αριθμό. Αν πριν από αυτό πέσει Μάγος, όλοι παίζουν ελεύθερα.'])],
  ['Ποιος παίρνει την μπάζα', li(['Ο πρώτος Μάγος που έπεσε.', 'Αλλιώς, το μεγαλύτερο ατού.', 'Αλλιώς, το μεγαλύτερο φύλλο στο χρώμα που άνοιξε.', 'Αν έπεσαν μόνο Γελωτοποιοί, ο πρώτος.'], 1)],
];
const rulesHtml = () => RULES.map(([t, h]) => `<div class="card" style="line-height:1.5"><div class="mid">${t}</div>${h}</div>`).join('');

export default {
  get live() { return !dragging && (tab !== 'game' || (!F && !!G())); },        // όχι ξανασχεδίαση πάνω σε μισή φόρμα
  keepScroll: true,
  html() {
    const g = G(); if (!F && !g && tab === 'game') F = blank();
    const play = tab === 'game' && !F; if (play && isFull()) return gameHtml(g);
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>🧙 Wizard</h1>${play && !W.over(g) ? '<button class="btn sm" style="margin-left:auto" data-full>⛶ Πλήρης οθόνη</button>' : ''}</div>
      <div class="tabs" data-tabs>${[['game', 'Παρτίδα'], ['rules', 'Οδηγίες'], ['hist', 'Ιστορικό']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      ${tab === 'rules' ? rulesHtml() : tab === 'hist' ? histHtml() : F ? formHtml() : gameHtml(g)}`;
  },
  mount(el, _p, ui) {
    uiRef = ui; awake();
    const top = () => { ui.render(); window.scrollTo(0, 0); };
    const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    const saveDraft = (g, fn) => { hush(); W.setDraft(W.stepTo(W.draft(g), fn)); ui.render(); };
    on('[data-back]', () => ui.go('#/apps'));
    on('[data-tab]', (b) => { tab = b.dataset.tab; top(); });
    // φόρμα
    el.querySelectorAll('[data-nm]').forEach((i) => { i.oninput = () => { F.names[i.dataset.nm] = i.value; const c = el.querySelector(`[data-dl="${i.dataset.nm}"]`); if (c) c.textContent = nm(Number(i.dataset.nm)); }; });
    el.querySelectorAll('label [data-grip]').forEach((h) => { h.onclick = (e) => e.preventDefault(); });
    el.querySelectorAll('[data-mvs]').forEach((box) => movable(box, (p) => { hush();
      if (!F) { const now = G(); if (now) W.reseat(now, p).then(() => ui.render()); return; }
      const at = (l) => l.map((_, k) => l[p[k] ?? k]); F.names = at(F.names); F.ix = at(F.ix || [0, 1, 2, 3]); F.dealer = p.indexOf(F.dealer); ui.render(); }));
    const rule = el.querySelector('[name=wrule]'); if (rule) rule.onchange = () => { F.rule = rule.checked; };
    on('[data-n]', (b) => { F.n = Number(b.dataset.n); F.rounds = W.maxRounds(F.n); if (F.dealer >= F.n) F.dealer = 0; ui.render(); });
    on('[data-dl]', (b) => { F.dealer = Number(b.dataset.dl); ui.render(); });
    on('[data-pick]', (b) => { const x = W.players()[b.dataset.pick], a = F.names.slice(0, F.n).map((y) => y.trim()), i = a.indexOf(x), j = a.indexOf(''); if (i >= 0) F.names[i] = ''; else if (j >= 0) F.names[j] = x; ui.render(); });
    on('[data-tidy]', () => { F.tidy = !F.tidy; ui.render(); });
    on('[data-forget]', async (b) => { await W.setPlayers(W.players().filter((_, i) => i !== Number(b.dataset.forget))); ui.render(); });
    on('[data-cancel]', () => { F = null; top(); });
    on('[data-start]', async () => {
      const f = F, typed = f.names.slice(0, f.n).map((x) => x.trim()), v = { names: typed.map((x, i) => x || `Παίκτης ${i + 1}`), rounds: f.rounds, dealer: f.dealer, rule: f.rule }; if (f.fix) delete v.dealer;      // έχει αρχίσει: η σειρά στο μοίρασμα συνεχίζει μόνη της
      F = null; await W.setPlayers([...new Set([...typed.filter((x) => x && !auto.test(x)), ...W.players()])]);
      if (f.id) await (f.ix ? W.reseat(W.game(f.id), f.ix.slice(0, f.n), v) : store.put(W.SP, f.id, v)); else open(await W.create(v));
      top();
    });
    // παρτίδα
    const g = G(); if (tab === 'hist') {
      on('[data-open]', (b) => { open(b.closest('[data-g]').dataset.g); F = null; tab = 'game'; top(); });
      on('[data-del]', (b) => store.del(W.SP, b.closest('[data-g]').dataset.g)); return;
    }
    on('[data-st]', (b) => { const [k, , d] = b.dataset.st.split('|'); if (k === 'r') { F.rounds += Number(d); ui.render(); } });
    on('[data-deal]', async (b) => { hush(); await store.put(W.SP, g.id, { dealer: W.dealFrom(g, g.done.length, Number(b.dataset.deal)) }); ui.render(); });
    on('[data-bid]', (b) => { const [i, v] = b.dataset.bid.split('|').map(Number); saveDraft(g, (x) => { x.b[i] = v; x.s[i] = true; x.e = null; if (x.s.every(Boolean) && !W.clash(g, x.b, x.r + 1)) W.toTricks(x); }); });      // είπαν όλοι: κατευθείαν στις μπάζες
    on('[data-ed]', (b) => saveDraft(g, (x) => { x.e = Number(b.dataset.ed); }));
    on('[data-next]', () => saveDraft(g, W.toTricks));
    on('[data-full]', () => { came = true; sysFull(true); ui.go('#/wizard/full'); });
    on('[data-unfull]', leaveFull);
    on('[data-undo]', async (b) => { b.disabled = true; hush(); await W.undo(g); ui.render(); });
    on('[data-prev]', () => saveDraft(g, (x) => { x.ph = 'b'; }));
    on('[data-got]', async (b) => { const [i, v] = b.dataset.got.split('|').map(Number), was = W.draft(g); let all = false; if (was.r !== g.done.length || el.querySelector('[data-busy]')) return;
      const x = W.stepTo(was, (y) => { all = W.take(y, i, v); }); if (!all) { hush(); W.setDraft(x); ui.render(); return; }
      b.dataset.busy = ''; hush(); open(g.id); await W.close(g, x, was); top(); const now = W.game(g.id); if (now) (W.over(now) ? confetti : announce)(now); });      // μπήκαν όλες: ο γύρος γράφεται μόνος του
    on('[data-r]', (b) => editRound(Number(b.dataset.r)));
    on('[data-set]', () => { F = { id: g.id, n: g.names.length, names: [...g.names, '', ''].slice(0, 4), rounds: g.rounds, min: g.done.length, fix: !seats(g), dealer: g.dealer, rule: g.rule }; top(); });
    on('[data-new]', () => { F = blank(); top(); });
    on('[data-again]', async (b) => { b.disabled = true; open(await W.create({ names: g.names, rounds: g.rounds, dealer: W.dealer(g, g.done.length), rule: g.rule })); top(); });
  },
};
