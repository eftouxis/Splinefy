// #/phase10 — 🔟 Phase 10: σκορ παρτίδας, οδηγίες, ιστορικό
import { esc, dShort, pad } from '../util.js';
import * as store from '../store.js';
import * as P from '../phase10.js';
import { players, setPlayers } from '../wizard.js';
import { sheet } from './lessons/ui.js';

const COL = ['#e05a4f', '#e9a23b', '#2e9d5b', '#5b8def'];
let tab = 'game', F = null, cur = null, uiRef = null;
try { cur = localStorage.getItem('p10Cur'); } catch (_) { /* */ }
const open = (id) => { cur = id; try { localStorage.setItem('p10Cur', id || ''); } catch (_) { /* */ } };
const G = () => P.game(cur) || P.games().find((g) => !P.over(g)) || null;

// η οθόνη μένει ανοιχτή όσο η σελίδα έχει παρτίδα που παίζεται
let lock = null, want = false, asking = false;
async function wake(on) {
  want = on;
  if (!on) { const l = lock; lock = null; try { await l?.release(); } catch (_) { /* */ } return; }
  if (lock || asking || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  asking = true;
  try { const l = await navigator.wakeLock.request('screen'); l.addEventListener('release', () => { if (lock === l) lock = null; }); lock = l; } catch (_) { lock = null; }
  asking = false; if (!want) wake(false);
}
const here = () => /^#\/phase10/.test(location.hash);
const awake = () => { const g = here() && !F && G(); wake(!!g && !P.over(g)); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && here()) awake(); });
window.addEventListener('hashchange', () => { if (!here()) wake(false); });

// το «Αναίρεση» φεύγει με το επόμενο πάτημα, για να μη σκεπάζει κουμπιά
const hush = () => document.querySelectorAll('.toast:not(.undo)').forEach((t) => t.remove());
const dot = (i) => `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${COL[i]};flex:none"></span>`;
const cut = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} και ${a[a.length - 1]}`);
const rounds = (n) => (n === 1 ? '1 γύρος' : `${n} γύροι`);

// ---- νέα παρτίδα / ρυθμίσεις ----
const auto = /^Παίκτης \d$/;
function blank() {
  const g = P.games()[0], names = g ? g.names.map((x) => (auto.test(x) ? '' : x)) : [];
  return { n: g ? names.length : 4, names: [...names, '', '', '', ''].slice(0, 4), dealer: 0 };
}
const nm = (i) => F.names[i].trim() || `Παίκτης ${i + 1}`;
function formHtml() {
  const ix = [...Array(F.n).keys()], pl = players(), used = ix.map((i) => F.names[i].trim()), full = used.every(Boolean);
  return `<div class="card">
    ${F.id ? '' : `<label class="f"><span>Πόσοι παίζουν</span></label><div class="seg" style="margin:-8px 0 12px">${P.NUM.map((n) => `<button data-n="${n}" class="${F.n === n ? 'on' : ''}">${n}</button>`).join('')}</div>`}
    <div class="small muted" style="margin:0 0 8px 2px">Παίκτες με τη σειρά που κάθεστε, δεξιόστροφα</div>
    <div class="grid2">${ix.map((i) => `<label class="f"><span>${dot(i)} Παίκτης ${i + 1}</span><input name="pn${i}" data-nm="${i}" maxlength="16" autocomplete="off" value="${esc(F.names[i])}"></label>`).join('')}</div>
    <label class="f"><span>Ποιος μοιράζει στον 1ο γύρο</span></label><div class="chips" style="margin:-6px 0 12px">${ix.map((i) => `<button class="chip ${F.dealer === i ? 'on' : ''}" data-dl="${i}">${esc(nm(i))}</button>`).join('')}</div>
    ${pl.length ? `<div class="row"><span class="small muted grow" style="font-weight:600">Αποθηκευμένοι παίκτες</span><button class="btn sm ghost" data-tidy>${F.tidy ? 'Τέλος' : 'Αφαίρεση'}</button></div>
    <div class="chips" style="margin-bottom:12px">${pl.map((x, i) => (F.tidy ? `<button class="chip" data-forget="${i}">${esc(x)} ✕</button>` : `<button class="chip ${used.includes(x) ? 'on' : ''}" data-pick="${i}" ${!used.includes(x) && full ? 'disabled style="opacity:.45"' : ''}>${esc(x)}</button>`)).join('')}</div>` : ''}
    <button class="btn primary" style="width:100%" data-start>${F.id ? 'Αποθήκευση' : 'Ξεκινάμε'}</button>
    ${F.id || G() ? `<button class="btn ghost" style="width:100%;margin-top:6px" data-cancel>${F.id ? 'Άκυρο' : 'Πίσω στην παρτίδα'}</button>` : ''}</div>`;
}

// ---- εικόνα της φάσης: μικρά φύλλα, ουδέτερα όπου το χρώμα δεν μετράει ----
const pic = (k) => { const ink = k === P.HUE ? 'background:#a9c8e8;color:#17324d' : 'background:var(--card);color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--muted)';
  return `<div role="img" aria-label="Παράδειγμα: ${P.PHASES[k]}" style="display:flex;align-items:center;gap:3px;margin-top:6px">${P.SHOW[k].map((a) => a.map((n) => `<span aria-hidden="true" style="width:23px;height:32px;border-radius:5px;flex:none;display:flex;align-items:center;justify-content:center;font:700 13px system-ui;${ink}">${n}</span>`).join('')).join('<b aria-hidden="true" class="muted" style="padding:0 4px">+</b>')}</div>`; };

// ---- ένας γύρος (και στην παρτίδα και στη διόρθωση) ----
function entryHtml(g, r, x) {
  const c = P.before(g, r), why = P.missing(x);
  return `${P.order(g, r).map((i) => { const out = x.o === i, ph = Math.min(c[i], P.LAST - 1); return `<div style="padding:10px 0;border-bottom:1px solid var(--line)" data-pl="${i}">
      <div class="row">${dot(i)}<div class="grow" style="min-width:0"><b style="overflow-wrap:anywhere">${esc(g.names[i])}</b><div class="small muted">Φάση ${ph + 1}: ${P.PHASES[ph]}</div></div></div>${pic(ph)}
      <div class="row" style="gap:6px;margin-top:8px"><button class="chip ${out ? 'on' : ''}" style="flex:1;padding:11px 6px" data-out="${i}" aria-pressed="${out}">🏁 Βγήκε</button><button class="chip ${x.f[i] ? 'on' : ''}" style="flex:1;padding:11px 6px" data-ph="${i}" aria-pressed="${!!x.f[i]}" ${out ? 'disabled' : ''}>${x.f[i] ? '✓ Έκανε τη φάση' : 'Έκανε τη φάση;'}</button></div>
      ${out ? '' : `<div class="row" style="gap:6px;margin-top:8px"><input data-pts="${i}" data-nocalc inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Πόντοι ${esc(g.names[i])}" value="${x.p[i] || ''}" style="width:62px;flex:none;text-align:center;font-size:20px;font-weight:700;padding:8px 2px">
        ${P.CARDS.map(([n, t]) => `<button class="btn" style="flex:1;width:auto;min-width:0;margin:0;padding:6px 0;flex-direction:column;gap:0;line-height:1.25" data-add="${i}|${n}" aria-label="${t}: +${n}">+${n}<span class="small muted" style="font-weight:500">${t}</span></button>`).join('')}
        <button class="btn ghost" style="width:34px;flex:none;margin:0;padding:10px 0" data-zero="${i}" aria-label="Μηδενισμός">✕</button></div>`}</div>`; }).join('')}
    <div class="center muted" style="font-weight:600;margin:12px 0;min-height:20px" data-why>${why}</div>`;
}
/** πατήματα του γύρου: change(fn) αλλάζει τον γύρο, draw() τον ξαναδείχνει */
function bindEntry(el, get, put, draw, ok) {
  const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = () => { hush(); const x = get(); fn(x, b); put(x); draw(); }; });
  on('[data-out]', (x, b) => { const i = Number(b.dataset.out); if (x.o === i) { x.o = null; x.f[i] = false; } else { x.o = i; x.f[i] = true; x.p[i] = 0; } });
  on('[data-ph]', (x, b) => { const i = b.dataset.ph; x.f[i] = !x.f[i]; });
  on('[data-add]', (x, b) => { const [i, n] = b.dataset.add.split('|').map(Number); x.p[i] = Math.min(995, (x.p[i] || 0) + n); });
  on('[data-zero]', (x, b) => { x.p[b.dataset.zero] = 0; });
  // όσο γράφει, χωρίς ξανασχεδίαση: δεν κλείνει το πληκτρολόγιο
  el.querySelectorAll('[data-pts]').forEach((n) => { n.oninput = () => { const v = n.value.replace(/\D/g, ''); if (v !== n.value) n.value = v; const x = get(); x.p[n.dataset.pts] = Number(v); put(x);
    const why = P.missing(x); el.querySelector('[data-why]').textContent = why; el.querySelector(ok).disabled = !!why; }; });
}

// ---- παρτίδα ----
function roundHtml(g) {
  const r = g.done.length, x = P.draft(g), o = P.order(g, r);
  return `<div class="card" data-sw><div class="mid">Γύρος ${r + 1}</div><div class="small muted">Μοιράζει: ${esc(g.names[P.dealer(g, r)])}. Ξεκινά: ${esc(g.names[o[0]])}</div>
    ${entryHtml(g, r, x)}<button class="btn primary" style="width:100%" data-save ${P.missing(x) ? 'disabled' : ''}>Γράψε τον γύρο</button></div>`;
}
function endHtml(g) {
  const w = P.winner(g), l = P.leaders(g), t = P.totals(g);
  return `<div class="card center"><div style="font-size:44px;line-height:1.2">🏆</div>${w === null
    ? `<div class="mid" data-tie>Ισοπαλία: ${esc(and(l.map((i) => g.names[i])))}</div><div class="muted" style="margin:4px 0 12px">Ξαναπαίζουν τη Φάση 10. Ποιος βγήκε πρώτος;</div><div class="chips" style="justify-content:center;margin-bottom:12px">${l.map((i) => `<button class="chip" style="padding:11px 16px" data-tb="${i}">${esc(g.names[i])}</button>`).join('')}</div>`
    : `<div class="mid" data-win>Νίκη για: ${esc(g.names[w])}</div><div class="muted" style="margin-bottom:12px">${t[w]} πόντοι, ${rounds(P.played(g).length)}${l.length > 1 ? '. Κρίθηκε στην ισοπαλία' : ''}</div>${l.length > 1 ? '<button class="btn sm ghost" style="margin-bottom:8px" data-tb="">Αλλαγή νικητή</button>' : ''}`}
    <button class="btn primary" style="width:100%" data-again>Νέα παρτίδα, ίδιοι παίκτες</button></div>`;
}
function gameHtml(g) {
  const t = P.totals(g), c = P.phases(g), end = P.endAt(g), w = P.winner(g), lead = w !== null ? [w] : g.done.length ? P.leaders(g) : [], run = g.names.map(() => 0);
  return `<div style="display:grid;grid-template-columns:repeat(${g.names.length},minmax(0,1fr));gap:8px;margin-bottom:12px">${g.names.map((x, i) => `<div class="card center" style="margin:0;padding:10px 4px;border-top:5px solid ${COL[i]}"><div style="font-weight:600;${cut}">${esc(x)}</div><div class="big" data-tot="${i}">${t[i]}</div><div class="small muted" data-phase="${i}">${c[i] >= P.LAST ? '10 στις 10' : `Φάση ${c[i] + 1}`}</div><div style="height:22px">${lead.includes(i) ? '👑' : ''}</div></div>`).join('')}</div>
    ${end >= 0 ? endHtml(g) : roundHtml(g)}
    ${g.done.length ? `<div class="card"><div class="mid">Πίνακας</div><div class="small muted" style="margin-bottom:6px">Πάτα έναν γύρο για διόρθωση. Κάτω από το σύνολο: πόντοι του γύρου και η φάση, με ✓ αν την έκανε.</div>
    <table class="t" style="table-layout:fixed"><tr><th style="width:52px">Γύρος</th>${g.names.map((x, i) => `<th class="center" style="${cut};box-shadow:inset 0 -3px ${COL[i]}">${esc(x)}</th>`).join('')}</tr>
    ${g.done.map((d, r) => { const b = P.before(g, r), off = end >= 0 && r > end; return `<tr class="click" data-r="${r}" ${off ? 'style="opacity:.4"' : ''}><td><button class="btn sm" aria-label="Διόρθωση γύρου ${r + 1}">${r + 1}</button></td>${g.names.map((_, i) => { if (!off) run[i] += d.p[i]; return `<td class="center"><b>${off ? '–' : run[i]}</b><div class="small muted" style="white-space:nowrap">+${d.p[i]}</div><div class="small ${d.f[i] ? 'pos' : 'muted'}" style="white-space:nowrap">Φ${Math.min(b[i] + 1, P.LAST)}${d.f[i] ? ' ✓' : ''}</div></td>`; }).join('')}</tr>`; }).join('')}</table>
    ${end >= 0 && end < g.done.length - 1 ? '<div class="small muted" style="margin-top:8px">Οι αχνοί γύροι δεν μετράνε: μετά τη διόρθωση η παρτίδα τελειώνει νωρίτερα.</div>' : ''}</div>` : ''}
    <div class="grid2"><button class="btn" data-set>⚙️ Ρυθμίσεις</button><button class="btn" data-new>+ Νέα παρτίδα</button></div>`;
}
function editRound(r) {
  hush();
  const g = G(), e = JSON.parse(JSON.stringify(g.done[r]));
  sheet('', (el, close) => {
    const draw = () => {
      el.innerHTML = `<div class="mid">Διόρθωση γύρου ${r + 1}</div>${entryHtml(g, r, e)}<button class="btn primary" data-ok ${P.missing(e) ? 'disabled' : ''}>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`;
      bindEntry(el, () => e, () => {}, draw, '[data-ok]');
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-ok]').onclick = async () => {
        close(); const now = P.game(g.id); if (!now?.done[r]) return; const old = now.done;
        await store.put(P.SP, g.id, { done: old.map((x, k) => (k === r ? e : x)) });
        uiRef.toast(`Ο γύρος ${r + 1} διορθώθηκε`, 7000, { label: 'Αναίρεση', fn: () => store.put(P.SP, g.id, { done: old }) });
      };
    };
    draw();
  });
}

// ---- ιστορικό ----
function histHtml() {
  const l = P.games(); if (!l.length) return '<div class="card muted">Καμία παρτίδα ακόμα</div>';
  return l.map((g) => { const t = P.totals(g), c = P.phases(g), at = new Date(g.at), end = P.over(g), w = P.winner(g);
    return `<div class="card" data-g="${esc(g.id)}"><div class="row"><b class="grow">${dShort(g.d)}/${g.d.slice(0, 4)}, ${pad(at.getHours())}:${pad(at.getMinutes())}</b><span class="small muted">${end ? 'Τελείωσε' : `Γύρος ${g.done.length + 1}`}</span></div>
      ${end ? `<div class="mid" style="margin:4px 0">${w === null ? `Ισοπαλία: ${esc(and(P.leaders(g).map((i) => g.names[i])))}` : `👑 ${esc(g.names[w])}`}</div>` : ''}
      ${P.rank(g).map((i) => `<div class="row" style="padding:3px 0">${dot(i)}<span class="grow">${esc(g.names[i])}</span><span class="small muted">${c[i] === 1 ? '1 φάση' : `${c[i]} φάσεις`}</span><b style="min-width:42px;text-align:right">${t[i]}</b></div>`).join('')}
      <div class="row" style="margin-top:8px"><button class="btn sm grow" data-open>${end ? 'Άνοιγμα' : 'Συνέχεια'}</button><button class="btn sm ghost" style="color:var(--red)" data-del>Διαγραφή</button></div></div>`; }).join('');
}

// ---- οδηγίες (από το φυλλάδιο της Mattel) ----
const li = (a, o) => `<${o ? 'ol' : 'ul'} style="margin:6px 0 0;padding-left:${o ? 26 : 20}px;display:grid;gap:6px">${a.map((x) => `<li>${x}</li>`).join('')}</${o ? 'ol' : 'ul'}>`;
const p = (t) => `<p style="margin:6px 0 0">${t}</p>`;
const RULES = [
  ['Οι 10 φάσεις', `${li(P.PHASES.map((t, k) => `${t}${pic(k)}`), 1)}${p('Τα φύλλα στις εικόνες είναι παράδειγμα. Το χρώμα μετράει μόνο στη Φάση 8, γι’ αυτό μόνο εκεί είναι χρωματιστά. Στις άλλες φάσεις μετράει ο αριθμός, σε όποιο χρώμα.')}${p('Γίνονται με τη σειρά, μία το πολύ σε κάθε γύρο. Όποιος δεν κάνει τη φάση του, την ξαναπροσπαθεί στον επόμενο γύρο.')}`],
  ['Πόντοι', `${p('Όποιος βγει γράφει 0. Οι άλλοι γράφουν πόντους για όσα φύλλα τους έμειναν στο χέρι, είτε έκαναν τη φάση είτε όχι:')}<table class="t" style="margin-top:4px"><tr><td>Κάθε φύλλο 1 έως 9</td><td class="r"><b>5</b></td></tr><tr><td>Κάθε φύλλο 10 έως 12</td><td class="r"><b>10</b></td></tr><tr><td>Κάθε Skip (χάνεις σειρά)</td><td class="r"><b>15</b></td></tr><tr><td>Κάθε Wild (μπαλαντέρ)</td><td class="r"><b>25</b></td></tr></table>${p('Οι πόντοι είναι ποινή: όσο λιγότεροι, τόσο καλύτερα.')}`],
  ['Ποιος κερδίζει', p('Όποιος κάνει πρώτος τη Φάση 10, στο τέλος του γύρου. Αν την κάνουν περισσότεροι στον ίδιο γύρο, κερδίζει όποιος από αυτούς έχει τους λιγότερους πόντους. Αν είναι ίσοι και εκεί, ξαναπαίζουν τη Φάση 10 και κερδίζει όποιος βγει πρώτος.')],
  ['Τι σημαίνει το καθένα', li(['<b>Τριάδα, τετράδα, πεντάδα, ζευγάρι:</b> φύλλα με τον ίδιο αριθμό, σε όποιο χρώμα.', '<b>Κέντα:</b> συνεχόμενοι αριθμοί, σε όποιο χρώμα. Κέντα 4 είναι π.χ. 3, 4, 5, 6.', '<b>Ίδιο χρώμα:</b> όποιοι αριθμοί θέλεις, αρκεί να έχουν το ίδιο χρώμα.'])],
  ['Ένας γύρος με τη σειρά', li(['<b>Μοίρασμα.</b> Από 10 φύλλα στον καθένα. Τα υπόλοιπα γίνονται στοίβα και το πάνω φύλλο ανοίγει τα πεταμένα. Κάθε γύρο μοιράζει ο επόμενος, δεξιόστροφα.', '<b>Τραβάς</b> ένα φύλλο, από τη στοίβα ή το πάνω από τα πεταμένα.', '<b>Κατεβάζεις</b> τη φάση σου, αν την έχεις ολόκληρη.', '<b>Κολλάς</b> φύλλα που ταιριάζουν σε φάσεις που έχουν κατέβει, δικές σου ή των άλλων. Μόνο αφού έχεις κατεβάσει τη δική σου.', '<b>Πετάς</b> ένα φύλλο και παίζει ο επόμενος.', '<b>Βγαίνεις</b> όταν δεν σου μείνει κανένα φύλλο, και ο γύρος τελειώνει.'], 1)],
  ['Wild (μπαλαντέρ)', li(['Μπαίνει στη θέση όποιου αριθμού ή χρώματος θέλεις.', 'Κάθε φάση θέλει τουλάχιστον ένα κανονικό φύλλο με αριθμό.', 'Αφού κατέβει σε φάση, μένει εκεί μέχρι να τελειώσει ο γύρος.'])],
  ['Skip (χάνεις σειρά)', li(['Το πετάς και διαλέγεις ποιος θα χάσει τη σειρά του.', 'Όχι στον ίδιο παίκτη δύο σειρές συνεχόμενα.', 'Δεν μπαίνει σε φάση και δεν το παίρνει κανείς από τα πεταμένα.', 'Αν ανοίξει πρώτο στα πεταμένα, χάνει τη σειρά του ο πρώτος παίκτης.'])],
  ['Τράπουλα', p('108 φύλλα για παιχνίδι: 96 με αριθμούς 1 έως 12 σε τέσσερα χρώματα, 8 Wild και 4 Skip. Παίζουν 2 έως 6.')],
];
const rulesHtml = () => RULES.map(([t, h]) => `<div class="card" style="line-height:1.5"><div class="mid">${t}</div>${h}</div>`).join('');

export default {
  get live() { return tab !== 'game' || (!F && !!G()); },        // όχι ξανασχεδίαση πάνω σε μισή φόρμα
  keepScroll: true,
  html() {
    const g = G(); if (!F && !g && tab === 'game') F = blank();
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>🔟 Phase 10</h1></div>
      <div class="tabs" data-tabs>${[['game', 'Παρτίδα'], ['rules', 'Οδηγίες'], ['hist', 'Ιστορικό']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      ${tab === 'rules' ? rulesHtml() : tab === 'hist' ? histHtml() : F ? formHtml() : gameHtml(g)}`;
  },
  mount(el, _p, ui) {
    uiRef = ui; awake();
    const top = () => { ui.render(); window.scrollTo(0, 0); };
    const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    on('[data-back]', () => ui.go('#/apps'));
    on('[data-tab]', (b) => { tab = b.dataset.tab; top(); });
    if (tab === 'hist') {
      on('[data-open]', (b) => { open(b.closest('[data-g]').dataset.g); F = null; tab = 'game'; top(); });
      on('[data-del]', (b) => store.del(P.SP, b.closest('[data-g]').dataset.g)); return;
    }
    if (tab === 'rules') return;
    if (F) {
      el.querySelectorAll('[data-nm]').forEach((i) => { i.oninput = () => { F.names[i.dataset.nm] = i.value; el.querySelector(`[data-dl="${i.dataset.nm}"]`).textContent = nm(Number(i.dataset.nm)); }; });
      on('[data-n]', (b) => { F.n = Number(b.dataset.n); if (F.dealer >= F.n) F.dealer = 0; ui.render(); });
      on('[data-dl]', (b) => { F.dealer = Number(b.dataset.dl); ui.render(); });
      on('[data-pick]', (b) => { const x = players()[b.dataset.pick], a = F.names.slice(0, F.n).map((y) => y.trim()), i = a.indexOf(x), j = a.indexOf(''); if (i >= 0) F.names[i] = ''; else if (j >= 0) F.names[j] = x; ui.render(); });
      on('[data-tidy]', () => { F.tidy = !F.tidy; ui.render(); });
      on('[data-forget]', async (b) => { await setPlayers(players().filter((_, i) => i !== Number(b.dataset.forget))); ui.render(); });
      on('[data-cancel]', () => { F = null; top(); });
      on('[data-start]', async () => {
        const f = F, typed = f.names.slice(0, f.n).map((x) => x.trim()), v = { names: typed.map((x, i) => x || `Παίκτης ${i + 1}`), dealer: f.dealer };
        F = null; await setPlayers([...new Set([...typed.filter((x) => x && !auto.test(x)), ...players()])]);
        if (f.id) await store.put(P.SP, f.id, v); else open(await P.create(v));
        top();
      });
      return;
    }
    const g = G(); if (!g) return;
    if (!P.over(g)) bindEntry(el, () => P.draft(g), P.setDraft, () => ui.render(), '[data-save]');
    on('[data-save]', async (b) => { b.disabled = true; const x = P.draft(g), old = g.done; await store.put(P.SP, g.id, { done: [...old, { o: x.o, f: x.f, p: x.p }] }); top();
      ui.toast(`Ο γύρος ${x.r + 1} γράφτηκε`, 7000, { label: 'Αναίρεση', fn: async () => { P.setDraft(x); await store.put(P.SP, g.id, { done: old }); } }); });
    on('[data-tb]', async (b) => { await store.put(P.SP, g.id, { tb: b.dataset.tb === '' ? null : Number(b.dataset.tb) }); ui.render(); });
    on('[data-r]', (b) => editRound(Number(b.dataset.r)));
    on('[data-set]', () => { F = { id: g.id, n: g.names.length, names: [...g.names, '', ''].slice(0, 4), dealer: g.dealer }; top(); });
    on('[data-new]', () => { F = blank(); top(); });
    on('[data-again]', async (b) => { b.disabled = true; open(await P.create({ names: g.names, dealer: P.dealer(g, P.played(g).length) })); top(); });
  },
};
