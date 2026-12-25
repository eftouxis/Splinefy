// #/duel — ⚔️ 7 Wonders Duel: γρήγορες οδηγίες (βασικό παιχνίδι, χωρίς επεκτάσεις), σκορ στο τέλος, ιστορικό
import { esc, dShort, pad } from '../util.js';
import * as store from '../store.js';
import * as D from '../duel.js';
import * as W from '../wizard.js';

let tab = 'rules', page = 'play', F = null;
const li = (a, o) => `<${o ? 'ol' : 'ul'} style="margin:6px 0 0;padding-left:20px;display:grid;gap:6px">${a.map((x) => `<li>${x}</li>`).join('')}</${o ? 'ol' : 'ul'}>`;
const p = (x) => `<p style="margin:8px 0 0">${x}</p>`;
const sq = (c) => `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c};margin-right:7px;vertical-align:-1px"></span>`;
/** πίνακας δύο στηλών: όνομα, τι κάνει */
const tbl = (rows, w = '38%') => `<table class="t" style="margin-top:6px;table-layout:fixed">${rows.map(([a, b]) => `<tr><td style="width:${w};vertical-align:top"><b>${a}</b></td><td style="overflow-wrap:anywhere">${b}</td></tr>`).join('')}</table>`;

const PLAY = [
  ['Πώς κερδίζεις', li([
    '<b>⚔️ Στρατός:</b> το πιόνι φτάνει στην πρωτεύουσα του αντιπάλου. Τέλος αμέσως.',
    '<b>🔬 Επιστήμη:</b> μαζεύεις 6 διαφορετικά επιστημονικά σύμβολα. Τέλος αμέσως.',
    '<b>🏆 Πόντοι:</b> αλλιώς, οι περισσότεροι πόντοι στο τέλος της 3ης εποχής.'])],
  ['Η σειρά σου', `${p('Παίρνεις ένα φύλλο που δεν το σκεπάζει άλλο και κάνεις ένα από τα τρία:')}${li([
    '<b>Το χτίζεις.</b> Πληρώνεις το κόστος του και μπαίνει στην πόλη σου.',
    '<b>Το πουλάς.</b> Παίρνεις 2 νομίσματα, συν 1 για κάθε κίτρινο φύλλο σου.',
    '<b>Χτίζεις θαύμα.</b> Πληρώνεις το κόστος του θαύματος και βάζεις το φύλλο από κάτω, κλειστό. Του φύλλου το κόστος δεν το πληρώνεις.'], 1)}${p('Μετά ανοίγεις όσα κλειστά φύλλα ξεσκεπάστηκαν.')}`],
  ['Κόστος και αγορά', `<div class="note" style="margin-top:6px">Κάθε πόρος που σου λείπει<div class="mid">2 + όσα βγάζει ο αντίπαλος</div>Ο αντίπαλος βγάζει 2 πέτρες: η πέτρα σού κοστίζει 4</div>${li([
    'Στον αντίπαλο μετράνε μόνο τα καφέ και τα γκρι φύλλα για τον ίδιο πόρο. Κίτρινα και θαύματα δεν μετράνε.',
    'Τα νομίσματα πάνε στην τράπεζα, όχι στον αντίπαλο.',
    'Οι πόροι σου δεν ξοδεύονται. Τους έχεις ολόκληρους σε κάθε γύρο.',
    'Κάποια κίτρινα φύλλα ρίχνουν την τιμή ενός πόρου στο 1.',
    '<b>Δωρεάν:</b> αν έχεις το φύλλο με το λευκό σύμβολο που δείχνει το κόστος, χτίζεις χωρίς να πληρώσεις τίποτα.'])}`],
  ['⚔️ Στρατός', `${p('Κάθε ασπίδα πάει το πιόνι 1 θέση προς τον αντίπαλο. Η πρωτεύουσα είναι στην 9η θέση από το κέντρο.')}
    <table class="t" style="margin-top:6px"><tr><th>Θέση</th><th>Χάνει ο αντίπαλος</th><th class="r">Πόντοι στο τέλος</th></tr>
    ${[['1 έως 2', '–', '2'], ['3 έως 5', '2 νομίσματα', '5'], ['6 έως 8', '5 νομίσματα', '10'], ['9', 'Το παιχνίδι', '']].map(([a, b, c]) => `<tr><td><b>${a}</b></td><td>${b}</td><td class="r"><b>${c}</b></td></tr>`).join('')}</table>
    ${p('Τα νομίσματα χάνονται μία φορά, όταν το πιόνι μπει πρώτη φορά στη ζώνη. Αν δεν φτάνουν, χάνει όσα έχει.')}`],
  ['🔬 Επιστήμη', li([
    'Δύο ίδια σύμβολα: διαλέγεις αμέσως μία πράσινη μάρκα προόδου από τον πίνακα.',
    'Έξι διαφορετικά σύμβολα: κερδίζεις.',
    'Υπάρχουν 7 σύμβολα: 6 στα πράσινα φύλλα και 1 στη μάρκα «Νόμος».'])],
  ['Θαύματα', li([
    'Χτίζονται μέχρι 7 συνολικά και από τους δύο. Μόλις χτιστεί το 7ο, το 8ο βγαίνει από το παιχνίδι.',
    '<b>Παίζεις ξανά:</b> παίρνεις αμέσως κι άλλη σειρά. Αν τελείωσαν τα φύλλα της εποχής, χάνεται.'])],
  ['Τέλος εποχής', p('Όταν φύγουν και τα 20 φύλλα, στήνετε την επόμενη εποχή. Ποιος ξεκινά το διαλέγει ο πιο αδύναμος στον στρατό, δηλαδή αυτός που έχει το πιόνι στη μεριά του. Αν το πιόνι είναι στο κέντρο, διαλέγει όποιος έπαιξε τελευταίος.')],
  ['Μέτρημα στο τέλος', `${li([
    'Στρατός: 0, 2, 5 ή 10, για όποιον έχει το πιόνι στη μεριά του αντιπάλου',
    'Φύλλα: μπλε, πράσινα, κίτρινα, μωβ',
    'Θαύματα που χτίστηκαν',
    'Μάρκες προόδου',
    'Νομίσματα: 1 πόντος για κάθε 3'])}${p('Σε ισοπαλία κερδίζουν οι περισσότεροι πόντοι από μπλε φύλλα. Αν είναι κι εκεί ίσα, η νίκη μοιράζεται.')}`],
];

const SETUP = [
  ['Στήσιμο', li([
    'Πίνακας ανάμεσά σας, πιόνι στο κέντρο, 4 μάρκες στρατού στις θέσεις τους.',
    'Ανακατεύετε τις 10 μάρκες προόδου και ανοίγετε 5 στον πίνακα. Οι άλλες στο κουτί.',
    'Από 7 νομίσματα ο καθένας.',
    'Βγάζετε 3 φύλλα στην τύχη από κάθε εποχή, χωρίς να τα δείτε. Στην 3η προσθέτετε 3 συντεχνίες (μωβ) στην τύχη.',
    'Διαλέγετε θαύματα και στήνετε την 1η εποχή.'], 1)],
  ['Διάλεγμα θαυμάτων', li([
    'Ανοίγετε 4. Ο πρώτος παίρνει 1, ο δεύτερος 2, ο πρώτος το τελευταίο.',
    'Ανοίγετε άλλα 4. Τώρα ξεκινά ο δεύτερος, με την ίδια σειρά.',
    'Έχετε από 4. Την 1η εποχή την ξεκινά ο πρώτος παίκτης.'], 1)],
  ['Πώς στρώνονται τα φύλλα', `${p('Από πάνω προς τα κάτω. Κάθε σειρά σκεπάζει λίγο την προηγούμενη. Οι σειρές με έντονα είναι ανοιχτές, οι άλλες κλειστές.')}${tbl([
    ['1η εποχή', '<b>2</b> · 3 · <b>4</b> · 5 · <b>6</b>'],
    ['2η εποχή', '<b>6</b> · 5 · <b>4</b> · 3 · <b>2</b>'],
    ['3η εποχή', '<b>2</b> · 3 · <b>4</b> · 2 · <b>4</b> · 3 · <b>2</b>']], '32%')}`],
];

const CARDS = [
  ['Χρώματα', tbl([
    [`${sq('#8a5a33')}Καφέ`, 'Ξύλο, πέτρα, πηλός'],
    [`${sq('#9aa1a8')}Γκρι`, 'Γυαλί, πάπυρος'],
    [`${sq('#2f6fc4')}Μπλε`, 'Πόντοι'],
    [`${sq('#2e9d5b')}Πράσινα`, 'Επιστημονικά σύμβολα και λίγοι πόντοι'],
    [`${sq('#e5b52c')}Κίτρινα`, 'Νομίσματα, πόροι, φτηνότερη αγορά'],
    [`${sq('#cf4037')}Κόκκινα`, 'Ασπίδες'],
    [`${sq('#7d4bb0')}Μωβ`, 'Συντεχνίες, μόνο στην 3η εποχή']])],
  ['Θαύματα', `${p('🔁 = παίζεις ξανά')}${tbl([
    ['Αππία Οδός', '+3 νομίσματα, ο αντίπαλος χάνει 3, 🔁, 3 πόντοι'],
    ['Circus Maximus', 'Πετάς ένα γκρι φύλλο του αντιπάλου, 1 ασπίδα, 3 πόντοι'],
    ['Κολοσσός', '2 ασπίδες, 3 πόντοι'],
    ['Μεγάλη Βιβλιοθήκη', 'Τραβάς 3 μάρκες προόδου από το κουτί και κρατάς 1, 4 πόντοι'],
    ['Φάρος', '1 ξύλο ή πέτρα ή πηλός σε κάθε γύρο, 4 πόντοι'],
    ['Κρεμαστοί Κήποι', '+6 νομίσματα, 🔁, 3 πόντοι'],
    ['Μαυσωλείο', 'Χτίζεις δωρεάν ένα φύλλο από όσα έχουν πεταχτεί στο παιχνίδι, 2 πόντοι'],
    ['Πειραιάς', '1 γυαλί ή πάπυρος σε κάθε γύρο, 🔁, 2 πόντοι'],
    ['Πυραμίδες', '9 πόντοι'],
    ['Σφίγγα', '🔁, 6 πόντοι'],
    ['Άγαλμα του Δία', 'Πετάς ένα καφέ φύλλο του αντιπάλου, 1 ασπίδα, 3 πόντοι'],
    ['Ναός της Αρτέμιδας', '+12 νομίσματα, 🔁']])}`],
  ['Μάρκες προόδου', tbl([
    ['Γεωργία', '+6 νομίσματα, 4 πόντοι'],
    ['Αρχιτεκτονική', 'Τα επόμενα θαύματά σου θέλουν 2 πόρους λιγότερους'],
    ['Οικονομία', 'Παίρνεις εσύ όσα δίνει ο αντίπαλος για να αγοράσει πόρους'],
    ['Νόμος', 'Μετράει για ένα επιστημονικό σύμβολο'],
    ['Τοιχοποιία', 'Τα επόμενα μπλε φύλλα σου θέλουν 2 πόρους λιγότερους'],
    ['Μαθηματικά', '3 πόντοι για κάθε μάρκα προόδου σου, μαζί με αυτή'],
    ['Φιλοσοφία', '7 πόντοι'],
    ['Στρατηγική', '+1 ασπίδα σε κάθε επόμενο κόκκινο φύλλο. Όχι στα θαύματα'],
    ['Θεολογία', 'Όλα τα επόμενα θαύματά σου έχουν 🔁'],
    ['Πολεοδομία', '+6 νομίσματα, και +4 κάθε φορά που χτίζεις δωρεάν με σύμβολο']])],
  ['Συντεχνίες (μωβ)', `${p('Μετράει η πόλη που έχει τα περισσότερα, όποιου κι αν είναι.')}${tbl([
    ['Εμπόρων', 'Κίτρινα'], ['Εφοπλιστών', 'Καφέ και γκρι μαζί'], ['Δικαστών', 'Μπλε'], ['Επιστημόνων', 'Πράσινα'], ['Τακτικών', 'Κόκκινα']])}
    ${p('Αυτές οι πέντε δίνουν 1 νόμισμα για κάθε τέτοιο φύλλο όταν χτίζονται, και 1 πόντο για το καθένα στο τέλος.')}${tbl([
    ['Οικοδόμων', '2 πόντοι για κάθε χτισμένο θαύμα, στην πόλη με τα περισσότερα'],
    ['Δανειστών', '1 πόντος για κάθε 3 νομίσματα, στην πιο πλούσια πόλη']])}`],
  ['Κίτρινα της 3ης εποχής', `${p('Δίνουν 3 πόντους το καθένα, και νομίσματα μία φορά όταν χτίζονται, για όσα έχεις εσύ:')}${tbl([
    ['Αρένα', '2 για κάθε θαύμα σου'], ['Εμπορικό Επιμελητήριο', '3 για κάθε γκρι'], ['Λιμάνι', '2 για κάθε καφέ'], ['Φάρος', '1 για κάθε κίτρινο, μαζί με αυτό'], ['Οπλοστάσιο', '1 για κάθε κόκκινο']])}`],
];
const PAGES = { play: ['Παιχνίδι', PLAY], setup: ['Στήσιμο', SETUP], cards: ['Φύλλα', CARDS] };
const rulesHtml = () => `<div class="seg" style="margin-bottom:12px">${Object.entries(PAGES).map(([k, [l]]) => `<button class="${page === k ? 'on' : ''}" data-page="${k}">${l}</button>`).join('')}</div>
  ${PAGES[page][1].map(([t, h]) => `<div class="card" style="line-height:1.5"><div class="mid">${t}</div>${h}</div>`).join('')}`;

// ---- σκορ ----
const nm = (g, i) => g.names[i].trim() || `Παίκτης ${i + 1}`;
const ROW = 'display:grid;grid-template-columns:minmax(0,1fr) 84px 84px;gap:8px;align-items:center';
const ell = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
const milBtn = (n) => `<button class="${F.mil === n ? 'on' : ''}" data-mil="${n}" aria-label="${n ? `${Math.abs(n)} για ${esc(nm(F, n > 0 ? 0 : 1))}` : 'Κέντρο'}">${Math.abs(n)}</button>`;
const filled = () => F.how !== 'pts' ? F.win >= 0 : F.mil !== 0 || Object.values(F.v).some((a) => a.some((x) => x != null));
function verdict() {
  if (!filled()) return '';
  const w = D.winner(F);
  return w < 0 ? 'Ισοπαλία, η νίκη μοιράζεται' : `👑 ${esc(nm(F, w))}${D.byBlue(F) ? ', από τα μπλε φύλλα' : ''}`;
}
function scoreHtml() {
  const pl = W.players(), used = F.names.map((x) => x.trim());
  return `<div class="card">
    <div class="grid2">${[0, 1].map((i) => `<label class="f"><span>Παίκτης ${i + 1}</span><input data-nm="${i}" maxlength="16" autocomplete="off" value="${esc(F.names[i])}"></label>`).join('')}</div>
    ${pl.length ? `<div class="chips" style="margin-bottom:12px">${pl.map((x, i) => `<button class="chip ${used.includes(x) ? 'on' : ''}" data-pick="${i}" ${!used.includes(x) && used.every(Boolean) ? 'disabled style="opacity:.45"' : ''}>${esc(x)}</button>`).join('')}</div>` : ''}
    <label class="f"><span>Πώς τελείωσε</span></label><div class="seg" style="margin:-6px 0 14px">${Object.entries(D.HOW).map(([k, l]) => `<button class="${F.how === k ? 'on' : ''}" data-how="${k}">${l}</button>`).join('')}</div>
    ${F.how !== 'pts' ? `<label class="f"><span>Ποιος κέρδισε</span></label><div class="seg" style="margin:-6px 0 14px">${[0, 1].map((i) => `<button class="${F.win === i ? 'on' : ''}" data-win="${i}" data-nl="${i}" style="${ell}">${esc(nm(F, i))}</button>`).join('')}</div>`
    : `<div class="center small" style="${ROW};font-weight:700"><span></span>${[0, 1].map((i) => `<span data-nl="${i}" style="${ell}">${esc(nm(F, i))}</span>`).join('')}</div>
      ${D.CATS.map(([k, l, c]) => `<div style="${ROW};padding:5px 0"><span>${c ? sq(c) : ''}<b>${l}</b>${k === 'gold' ? '<div class="small muted">1 πόντος ανά 3</div>' : ''}</span>${[0, 1].map((i) => `<input type="text" inputmode="numeric" maxlength="3" autocomplete="off" class="center" style="padding:9px 4px" data-v="${k}|${i}" aria-label="${l}, ${esc(nm(F, i))}" value="${F.v[k]?.[i] ?? ''}">`).join('')}</div>`).join('')}
      <div style="padding:8px 0"><b>⚔️ Στρατός</b><div class="row small muted" style="margin:2px 0 4px"><span class="grow" style="${ell}">Πόντοι: <b data-nl="0">${esc(nm(F, 0))}</b></span><span class="grow right" style="${ell}">Πόντοι: <b data-nl="1">${esc(nm(F, 1))}</b></span></div><div class="seg">${[10, 5, 2, 0, -2, -5, -10].map(milBtn).join('')}</div></div>
      <div style="${ROW};border-top:1px solid var(--line);padding-top:10px"><b>Σύνολο</b>${[0, 1].map((i) => `<div class="big center" data-tot="${i}">${D.total(F, i)}</div>`).join('')}</div>`}
    <div class="mid center" data-verdict style="min-height:26px;margin:12px 0;overflow-wrap:anywhere">${verdict()}</div>
    <button class="btn primary" style="width:100%" data-save ${filled() ? '' : 'disabled'}>Αποθήκευση</button>
    <button class="btn ghost" style="width:100%;margin-top:6px" data-clear>${F.id ? 'Άκυρο' : 'Καθάρισμα'}</button></div>`;
}

// ---- ιστορικό ----
function histHtml() {
  const l = D.games(); if (!l.length) return '<div class="card muted">Καμία παρτίδα ακόμα</div>';
  return `<div class="card"><div class="mid">Νίκες</div>${D.tally().map((t) => `<div class="row" style="padding:5px 0"><span class="grow" style="${ell}">${esc(t.names[0])}</span><b class="mid">${t.w[0]} – ${t.w[1]}</b><span class="grow right" style="${ell}">${esc(t.names[1])}</span></div>${t.tie ? `<div class="small muted center">${t.tie === 1 ? '1 ισοπαλία' : `${t.tie} ισοπαλίες`}</div>` : ''}`).join('')}</div>
    ${l.map((g) => { const at = new Date(g.at), w = D.winner(g), pts = g.how === 'pts', row = (a, x, y) => `<tr><td>${a}</td><td class="r">${x}</td><td class="r">${y}</td></tr>`;
    return `<div class="card" data-g="${esc(g.id)}"><div class="row"><b class="grow">${dShort(g.d)}/${g.d.slice(0, 4)}, ${pad(at.getHours())}:${pad(at.getMinutes())}</b><span class="small muted">${D.HOW[g.how]}</span></div>
      <div class="mid" style="margin:4px 0;overflow-wrap:anywhere">${w < 0 ? 'Ισοπαλία' : `👑 ${esc(g.names[w])}`}</div>
      ${pts ? '' : `<div class="muted">Αντίπαλος: ${esc(g.names[1 - w])}</div>`}
      ${pts ? `<details><summary style="cursor:pointer;padding:4px 0">${esc(g.names[0])} <b>${D.total(g, 0)}</b> – <b>${D.total(g, 1)}</b> ${esc(g.names[1])}</summary><table class="t"><tr><th></th>${g.names.map((x) => `<th class="r">${esc(x)}</th>`).join('')}</tr>${D.CATS.map(([k, n]) => row(n, D.catPts(g, k, 0), D.catPts(g, k, 1))).join('')}${row('Στρατός', D.milPts(g, 0), D.milPts(g, 1))}</table></details>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm grow" data-edit>Διόρθωση</button><button class="btn sm ghost" style="color:var(--red)" data-del>Διαγραφή</button></div></div>`; }).join('')}`;
}

export default {
  get live() { return tab !== 'score'; },        // όχι ξανασχεδίαση πάνω σε μισή φόρμα
  keepScroll: true,
  html() {
    if (!F) F = D.draft() || D.blank();
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>⚔️ 7 Wonders Duel</h1></div>
      <div class="tabs" data-tabs>${[['rules', 'Οδηγίες'], ['score', 'Σκορ'], ['hist', 'Ιστορικό']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      ${tab === 'rules' ? rulesHtml() : tab === 'hist' ? histHtml() : scoreHtml()}`;
  },
  mount(el, _p, ui) {
    const top = () => { ui.render(); window.scrollTo(0, 0); };
    const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    const change = (fn) => { fn(); D.setDraft(F); ui.render(); };
    on('[data-back]', () => ui.go('#/apps'));
    on('[data-tab]', (b) => { tab = b.dataset.tab; top(); });
    on('[data-page]', (b) => { page = b.dataset.page; top(); });
    // ιστορικό
    const rec = (b) => D.games().find((g) => g.id === b.closest('[data-g]').dataset.g);
    on('[data-edit]', (b) => { const { id, names, how, win, v, mil } = rec(b); F = JSON.parse(JSON.stringify({ id, names, how, win, v, mil })); D.setDraft(F); tab = 'score'; top(); });
    on('[data-del]', (b) => { const { id } = rec(b); if (F?.id === id) { F = null; D.setDraft(null); } store.del(D.SP, id); });
    // σκορ
    el.querySelectorAll('[data-nm]').forEach((i) => {
      i.oninput = () => { F.names[i.dataset.nm] = i.value; D.setDraft(F); el.querySelectorAll(`[data-nl="${i.dataset.nm}"]`).forEach((x) => { x.textContent = nm(F, Number(i.dataset.nm)); }); el.querySelector('[data-verdict]').innerHTML = verdict(); };
    });
    el.querySelectorAll('[data-v]').forEach((i) => {
      i.oninput = () => {
        const [k, n] = i.dataset.v.split('|'), t = i.value.replace(/\D/g, ''); if (t !== i.value) i.value = t;
        (F.v[k] ||= [null, null])[n] = t === '' ? null : Number(t); D.setDraft(F);
        el.querySelectorAll('[data-tot]').forEach((x) => { x.textContent = D.total(F, Number(x.dataset.tot)); });
        el.querySelector('[data-verdict]').innerHTML = verdict(); el.querySelector('[data-save]').disabled = !filled();
      };
    });
    on('[data-pick]', (b) => change(() => { const x = W.players()[b.dataset.pick], a = F.names.map((y) => y.trim()), i = a.indexOf(x), j = a.indexOf(''); if (i >= 0) F.names[i] = ''; else if (j >= 0) F.names[j] = x; }));
    on('[data-how]', (b) => change(() => { F.how = b.dataset.how; }));
    on('[data-win]', (b) => change(() => { F.win = Number(b.dataset.win); }));
    on('[data-mil]', (b) => change(() => { F.mil = Number(b.dataset.mil); }));
    on('[data-clear]', () => { const back = !!F.id; F = D.blank(back ? undefined : F.names); D.setDraft(null); if (back) tab = 'hist'; top(); });
    on('[data-save]', async (b) => {
      b.disabled = true; const f = F, typed = f.names.map((x) => x.trim()).filter(Boolean), names = [nm(f, 0), nm(f, 1)];
      if (names[0] === names[1]) { b.disabled = false; ui.toast('Τα δύο ονόματα είναι ίδια'); return; }
      await D.save({ ...f, names }); await W.setPlayers([...new Set([...typed, ...W.players()])]);
      F = null; D.setDraft(null); tab = 'hist'; top(); ui.toast('Η παρτίδα γράφτηκε');
    });
  },
};
