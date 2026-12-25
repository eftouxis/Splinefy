// #/duel — ⚔️ 7 Wonders Duel: γρήγορες οδηγίες (βασικό παιχνίδι, χωρίς επεκτάσεις), σκορ στο τέλος, ιστορικό
import { esc, dShort, pad } from '../util.js';
import * as store from '../store.js';
import * as D from '../duel.js';
import * as W from '../wizard.js';
import * as A from './duelart.js';

let tab = 'rules', page = 'play', F = null;
const li = (a, o) => `<${o ? 'ol' : 'ul'} style="margin:6px 0 0;padding-left:20px;display:grid;gap:6px">${a.map((x) => `<li>${x}</li>`).join('')}</${o ? 'ol' : 'ul'}>`;
const p = (x) => `<p style="margin:8px 0 0">${x}</p>`;
const sq = (c) => `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c};margin-right:7px;vertical-align:-1px"></span>`;
/** πίνακας δύο στηλών: όνομα, τι κάνει */
const tbl = (rows, w = '38%') => `<table class="t" style="margin-top:6px;table-layout:fixed">${rows.map(([a, b]) => `<tr><td style="width:${w};vertical-align:top"><b>${a}</b></td><td style="overflow-wrap:anywhere">${b}</td></tr>`).join('')}</table>`;

/** γραμμές με σχέδιο αριστερά */
const icons = (rows, w = 62) => `<div style="display:grid;gap:10px;margin-top:8px">${rows.map(([i, t]) => `<div style="display:grid;grid-template-columns:${w}px minmax(0,1fr);gap:10px;align-items:center"><div style="display:flex;flex-wrap:wrap;gap:3px;justify-content:center">${i}</div><div>${t}</div></div>`).join('')}</div>`;
const en = (gr, e) => `${gr}<div class="small muted" style="font-weight:400" lang="en">${e}</div>`;
const act = (n, t, art, x) => `<div class="note" style="margin-top:8px;font-size:inherit"><b>${n}. ${t}</b><div class="center" style="margin:6px 0;overflow:hidden">${art}</div>${x}</div>`;

const PLAY = [
  ['Πώς κερδίζεις', icons([
    [A.shield(32), '<b>Στρατός:</b> το πιόνι φτάνει στην πρωτεύουσα του αντιπάλου. Τέλος αμέσως.'],
    [A.sci('mortar', 32), '<b>Επιστήμη:</b> μαζεύεις 6 διαφορετικά επιστημονικά σύμβολα. Τέλος αμέσως.'],
    [A.laurel('', 32), '<b>Πόντοι:</b> αλλιώς, οι περισσότεροι πόντοι στο τέλος της 3ης Εποχής.']], 40)],
  ['Στον γύρο σου', `${p('Παίρνεις μία κάρτα που δεν τη σκεπάζει άλλη και κάνεις ένα από τα τρία:')}
    ${act(1, 'Χτίζεις το κτίριο', A.actBuild(), 'Πληρώνεις το κόστος που γράφει πάνω αριστερά και η κάρτα μπαίνει στην πόλη σου.')}
    ${act(2, 'Την ξεσκαρτάρεις για νομίσματα', A.actSell(), 'Παίρνεις 2 νομίσματα, συν 1 για κάθε κίτρινη κάρτα στην πόλη σου.')}
    ${act(3, 'Χτίζεις ένα Θαύμα', A.actWonder(), 'Πληρώνεις το κόστος του Θαύματος και βάζεις την κάρτα από κάτω, κλειστή. Το κόστος της κάρτας δεν το πληρώνεις.')}
    ${p('Μετά ανοίγεις όσες κλειστές κάρτες ξεσκεπάστηκαν.')}`],
  ['Εμπόριο', `<div class="note" style="margin-top:6px">Κάθε πρώτη ύλη που σου λείπει<div class="mid">2 + όσες βγάζει ο αντίπαλος</div>Ο αντίπαλος βγάζει 2 πέτρες: η πέτρα σού κοστίζει 4</div>${li([
    'Στον αντίπαλο μετράνε μόνο οι καφέ και οι γκρι κάρτες για την ίδια πρώτη ύλη. Κίτρινες και Θαύματα δεν μετράνε.',
    'Τα νομίσματα πάνε στην Τράπεζα, όχι στον αντίπαλο.',
    'Οι πρώτες ύλες σου δεν ξοδεύονται. Τις έχεις όλες σε κάθε γύρο.',
    'Με Stone, Clay, Wood Reserve ή Customs House η τιμή είναι πάντα 1, από τον επόμενο γύρο σου.',
    '<b>Δωρεάν:</b> αν έχεις την κάρτα με το σύμβολο αλυσίδας που ζητάει, χτίζεις χωρίς να πληρώσεις. Ποια ανοίγει ποια: στις «Κάρτες».'])}`],
  ['Στρατός', `${p('Κάθε ασπίδα πάει το πιόνι 1 θέση προς τον αντίπαλο. Η πρωτεύουσα είναι στην 9η θέση από το κέντρο.')}<div style="margin-top:8px">${A.track()}</div>
    ${p('Στην 3η θέση ο αντίπαλος χάνει 2 νομίσματα και στην 6η χάνει 5, μία φορά το καθένα. Αν δεν φτάνουν, χάνει όσα έχει. Οι πόντοι κάτω από τον δρόμο μετράνε στο τέλος, ανάλογα με το πού έμεινε το πιόνι.')}`],
  ['Επιστήμη', `${icons([
    [A.sci('quill') + A.sci('quill'), '<b>Δύο ίδια:</b> διαλέγεις αμέσως έναν δείκτη Προόδου από τον πίνακα.'],
    ['<b class="mid">6</b>', '<b>Έξι διαφορετικά:</b> κερδίζεις.']])}${p('Υπάρχουν 7 σύμβολα. Τα 6 είναι σε πράσινες κάρτες, από δύο φορές το καθένα, και η ζυγαριά στον δείκτη Law.')}`],
  ['7 Θαύματα', li([
    'Χτίζονται μέχρι 7 συνολικά και από τους δύο. Μόλις χτιστεί το 7ο, αυτό που περίσσεψε γυρίζει στο κουτί.',
    `${A.again(20)} <b>Παίζεις ξανά:</b> παίρνεις αμέσως κι άλλον γύρο. Αν τελείωσαν οι κάρτες της Εποχής, χάνεται.`])],
  ['Ξεκίνημα 2ης και 3ης Εποχής', p('Όταν φύγουν και οι 20 κάρτες, στρώνετε την επόμενη Εποχή. Ποιος παίζει πρώτος το αποφασίζει ο πιο αδύναμος στον στρατό, δηλαδή αυτός που έχει το πιόνι στη μεριά του. Αν το πιόνι είναι στο κέντρο, το αποφασίζει όποιος έπαιξε τελευταίος.')],
  ['Μέτρημα στο τέλος', p('Το «Σκορ» έχει τις ίδιες γραμμές με το μπλοκ του παιχνιδιού. Κάθε 3 νομίσματα δίνουν 1 πόντο. Σε ισοπαλία κερδίζουν οι περισσότεροι πόντοι από μπλε κάρτες, και αν είναι κι εκεί ίσα, η νίκη μοιράζεται.')],
];

const SETUP = [
  ['Στήσιμο', li([
    'Πίνακας ανάμεσά σας, πιόνι στο κέντρο, 4 δείκτες στρατού στις θέσεις τους.',
    'Ανακατεύετε τους 10 δείκτες Προόδου και ανοίγετε 5 στον πίνακα. Οι άλλοι στο κουτί.',
    'Από 7 νομίσματα ο καθένας.',
    'Βγάζετε 3 κάρτες στην τύχη από κάθε Εποχή, χωρίς να τις δείτε. Στην 3η προσθέτετε 3 συντεχνίες (μωβ) στην τύχη.',
    'Διαλέγετε Θαύματα και στρώνετε την 1η Εποχή.'], 1)],
  ['Διάλεγμα Θαυμάτων', li([
    'Ανοίγετε 4. Ο πρώτος παίρνει 1, ο δεύτερος 2, ο πρώτος το τελευταίο.',
    'Ανοίγετε άλλα 4. Τώρα ξεκινά ο δεύτερος, με την ίδια σειρά.',
    'Έχετε από 4. Την 1η Εποχή την ξεκινά ο πρώτος παίκτης.'], 1)],
  ['Διάταξη καρτών', `${p('Ξεκινάτε από την πάνω σειρά. Κάθε σειρά σκεπάζει λίγο την προηγούμενη. Λευκή = ανοιχτή, χρωματιστή = κλειστή.')}
    <div style="display:flex;flex-wrap:wrap;gap:16px;justify-content:center;margin-top:12px">${[1, 2, 3].map((n) => `<div class="center"><b>${n}η Εποχή</b><div style="margin-top:6px">${A.layout(n)}</div></div>`).join('')}</div>`],
];

const SYMBOLS = [
  ['Στις κάρτες', icons([
    [['clay', 'wood', 'stone', 'glass', 'papyrus'].map((k) => A.res(k, 25)).join(''), 'Βγάζει αυτή την πρώτη ύλη σε κάθε γύρο: πηλός, ξύλο, πέτρα, γυαλί, πάπυρος.'],
    [`${A.res('wood', 25)}<b>/</b>${A.res('clay', 25)}`, 'Βγάζει <b>μία</b> από αυτές σε κάθε γύρο, όποια θέλεις. Δεν ακριβαίνει το εμπόριο του αντιπάλου.'],
    [A.cheap('stone') + A.cheap('glass'), 'Από τον επόμενο γύρο αγοράζεις αυτή την πρώτη ύλη με 1 νόμισμα το κομμάτι.'],
    [A.laurel(3, 30), 'Πόντοι νίκης.'],
    [A.shield(30), 'Ασπίδες: κάθε μία πάει το πιόνι 1 θέση.'],
    [A.coin(4, 30), 'Παίρνεις τόσα νομίσματα, μία φορά.'],
    [A.cardCoin(A.C.grey, 3) + A.cardCoin(A.C.brown, 2) + A.wonderCoin(2) + A.cardCoin(A.C.yellow, 1) + A.cardCoin(A.C.red, 1), 'Παίρνεις τόσα νομίσματα για κάθε τέτοια κάρτα ή Θαύμα στην πόλη σου. Μία φορά, τη στιγμή που χτίζεται.'],
    [A.chain('mask', A.C.blue) + A.chain('gear', A.C.green), 'Σύμβολο αλυσίδας: σε επόμενη Εποχή χτίζεις δωρεάν την κάρτα που το ζητάει.']], 70)],
  ['Επιστημονικά σύμβολα', `${p('Κάθε σύμβολο υπάρχει σε δύο κάρτες, εκτός από τη ζυγαριά. Αν πάρεις και τις δύο, παίρνεις δείκτη Προόδου.')}${icons([
    ['quill', 'Scriptorium (1η), Library (2η)'], ['mortar', 'Pharmacist (1η), Dispensary (2η)'], ['square', 'Workshop (1η), Laboratory (2η)'], ['wheel', 'Apothecary (1η), School (2η)'],
    ['sundial', 'Academy, Study (3η)'], ['globe', 'University, Observatory (3η)'], ['scales', 'Μόνο ο δείκτης Law']].map(([k, t]) => [A.sci(k, 32), t]), 40)}`],
  ['Στα Θαύματα', icons([
    [A.again(30), 'Παίζεις αμέσως κι άλλον γύρο.'],
    [A.drop(A.C.brown) + A.drop(A.C.grey), 'Διαλέγεις μία καφέ ή μία γκρι κάρτα του αντιπάλου, ό,τι χρώμα δείχνει, και την ξεσκαρτάρεις.'],
    [A.discard(32), 'Χτίζεις δωρεάν μία κάρτα από όσες ξεσκαρταρίστηκαν. Οι κάρτες που βγάλατε στο στήσιμο δεν μετράνε.'],
    [A.token(24).repeat(3), 'Τραβάς 3 δείκτες Προόδου από το κουτί, κρατάς 1 και γυρίζεις τους άλλους 2.']], 78)],
  ['Στον πίνακα', icons([[A.lose(2) + A.lose(5), 'Ο αντίπαλος χάνει τόσα νομίσματα. Αν δεν φτάνουν, χάνει όσα έχει.']], 62)],
];

const CHAINS = [
  ['yellow', [['amphora', 'Tavern', 1, 'Lighthouse', 3], ['barrel', 'Brewery', 2, 'Arena', 3]]],
  ['blue', [['mask', 'Theater', 1, 'Statue', 2], ['column', 'Statue', 2, 'Gardens', 3], ['moon', 'Altar', 1, 'Temple', 2], ['sun', 'Temple', 2, 'Pantheon', 3], ['drop', 'Baths', 1, 'Aqueduct', 2], ['temple', 'Rostrum', 2, 'Senate', 3]]],
  ['red', [['horseshoe', 'Stable', 1, 'Horse Breeders', 2], ['sword', 'Garrison', 1, 'Barracks', 2], ['tower', 'Palisade', 1, 'Fortifications', 3], ['target', 'Archery Range', 2, 'Siege Workshop', 3], ['helmet', 'Parade Ground', 2, 'Circus', 3]]],
  ['green', [['book', 'Scriptorium', 1, 'Library', 2], ['gear', 'Pharmacist', 1, 'Dispensary', 2], ['lyre', 'School', 2, 'University', 3], ['lamp', 'Laboratory', 2, 'Observatory', 3]]],
];
const age = (n) => ` <span class="small muted" style="white-space:nowrap">${n}η</span>`;
const CARDS = [
  ['Χρώματα', tbl([
    [`${sq(A.C.brown)}Καφέ`, 'Ξύλο, πέτρα, πηλός'],
    [`${sq(A.C.grey)}Γκρι`, 'Γυαλί, πάπυρος'],
    [`${sq(A.C.blue)}Μπλε`, 'Πόντοι'],
    [`${sq(A.C.green)}Πράσινες`, 'Επιστημονικά σύμβολα και λίγοι πόντοι'],
    [`${sq(A.C.yellow)}Κίτρινες`, 'Νομίσματα, πρώτες ύλες, φτηνότερο εμπόριο'],
    [`${sq(A.C.red)}Κόκκινες`, 'Ασπίδες'],
    [`${sq(A.C.purple)}Μωβ`, 'Συντεχνίες, μόνο στην 3η Εποχή']])],
  ['Αλυσίδες', `${p('Έχεις την αριστερή, χτίζεις δωρεάν τη δεξιά. Ο αριθμός είναι η Εποχή.')}<table class="t" style="margin-top:6px;table-layout:fixed">${CHAINS.map(([c, l]) => l.map(([k, a, x, b, y]) => `<tr><td style="width:40px">${A.chain(k, c === 'yellow' ? '#b98500' : A.C[c])}</td><td>${a}${age(x)}</td><td>${b}${age(y)}</td></tr>`).join('')).join('')}</table>`],
  ['Θαύματα', tbl([
    [en('Αππία Οδός', 'The Appian Way'), `+3 νομίσματα, ο αντίπαλος χάνει 3, ${A.again(18)}, 3 πόντοι`],
    [en('Ιππόδρομος', 'Circus Maximus'), 'Ξεσκαρτάρεις μία γκρι κάρτα του αντιπάλου, 1 ασπίδα, 3 πόντοι'],
    [en('Κολοσσός', 'The Colossus'), '2 ασπίδες, 3 πόντοι'],
    [en('Μεγάλη Βιβλιοθήκη', 'The Great Library'), 'Τραβάς 3 δείκτες Προόδου από το κουτί και κρατάς 1, 4 πόντοι'],
    [en('Φάρος', 'The Great Lighthouse'), '1 ξύλο ή πέτρα ή πηλός σε κάθε γύρο, 4 πόντοι'],
    [en('Κρεμαστοί Κήποι', 'The Hanging Gardens'), `+6 νομίσματα, ${A.again(18)}, 3 πόντοι`],
    [en('Μαυσωλείο', 'The Mausoleum'), 'Χτίζεις δωρεάν μία κάρτα από όσες ξεσκαρταρίστηκαν, 2 πόντοι'],
    [en('Πειραιάς', 'Piraeus'), `1 γυαλί ή πάπυρος σε κάθε γύρο, ${A.again(18)}, 2 πόντοι`],
    [en('Πυραμίδες', 'The Pyramids'), '9 πόντοι'],
    [en('Σφίγγα', 'The Sphinx'), `${A.again(18)}, 6 πόντοι`],
    [en('Άγαλμα του Δία', 'The Statue of Zeus'), 'Ξεσκαρτάρεις μία καφέ κάρτα του αντιπάλου, 1 ασπίδα, 3 πόντοι'],
    [en('Ναός της Αρτέμιδας', 'The Temple of Artemis'), `+12 νομίσματα, ${A.again(18)}`]])],
  ['Δείκτες Προόδου', tbl([
    [en('Γεωργία', 'Agriculture'), '+6 νομίσματα, 4 πόντοι'],
    [en('Αρχιτεκτονική', 'Architecture'), 'Τα επόμενα Θαύματά σου θέλουν 2 πρώτες ύλες λιγότερες. Διαλέγεις εσύ ποιες'],
    [en('Οικονομία', 'Economy'), 'Παίρνεις εσύ όσα δίνει ο αντίπαλος στο εμπόριο. Όχι τα νομίσματα που γράφει το κόστος μιας κάρτας'],
    [en('Νόμος', 'Law'), 'Μετράει για ένα επιστημονικό σύμβολο'],
    [en('Τοιχοποιία', 'Masonry'), 'Οι επόμενες μπλε κάρτες σου θέλουν 2 πρώτες ύλες λιγότερες. Διαλέγεις εσύ ποιες'],
    [en('Μαθηματικά', 'Mathematics'), '3 πόντοι για κάθε δείκτη Προόδου σου, μαζί με αυτόν'],
    [en('Φιλοσοφία', 'Philosophy'), '7 πόντοι'],
    [en('Στρατηγική', 'Strategy'), '+1 ασπίδα σε κάθε επόμενη κόκκινη κάρτα. Όχι στα Θαύματα, ούτε σε όσες έχεις ήδη χτίσει'],
    [en('Θεολογία', 'Theology'), `Όλα τα επόμενα Θαύματά σου έχουν ${A.again(18)}. Όσα το έχουν ήδη δεν το παίρνουν δεύτερη φορά`],
    [en('Πολεοδομία', 'Urbanism'), '+6 νομίσματα, και +4 κάθε φορά που χτίζεις δωρεάν με αλυσίδα']])],
  ['Συντεχνίες (μωβ)', `${p('Μετράει η πόλη που έχει τις περισσότερες, όποιου κι αν είναι.')}${tbl([
    [en('Εμπόρων', 'Merchants'), `${sq(A.C.yellow)}Κίτρινες`], [en('Εφοπλιστών', 'Shipowners'), `${sq(A.C.brown)}${sq(A.C.grey)}Καφέ και γκρι μαζί, στην ίδια πόλη`], [en('Δικαστών', 'Magistrates'), `${sq(A.C.blue)}Μπλε`], [en('Επιστημόνων', 'Scientists'), `${sq(A.C.green)}Πράσινες`], [en('Τακτικών', 'Tacticians'), `${sq(A.C.red)}Κόκκινες`]])}
    ${p('Αυτές οι πέντε δίνουν 1 νόμισμα για κάθε τέτοια κάρτα τη στιγμή που χτίζονται, και 1 πόντο για την καθεμία στο τέλος. Η πόλη με τις περισσότερες μπορεί στο τέλος να είναι άλλη.')}${tbl([
    [en('Οικοδόμων', 'Builders'), '2 πόντοι για κάθε χτισμένο Θαύμα, στην πόλη με τα περισσότερα'],
    [en('Δανειστών', 'Moneylenders'), '1 πόντος για κάθε 3 νομίσματα, στην πιο πλούσια πόλη']])}`],
  ['Κίτρινες της 3ης Εποχής', `${p('Δίνουν 3 πόντους η καθεμία, και νομίσματα μία φορά όταν χτίζονται, για όσα έχεις εσύ:')}${tbl([
    [en('Αρένα', 'Arena'), '2 για κάθε Θαύμα σου'], [en('Εμπορικό Επιμελητήριο', 'Chamber of Commerce'), '3 για κάθε γκρι'], [en('Λιμάνι', 'Port'), '2 για κάθε καφέ'], [en('Φάρος', 'Lighthouse'), '1 για κάθε κίτρινη, μαζί με αυτή'], [en('Οπλοστάσιο', 'Armory'), '1 για κάθε κόκκινη']])}`],
];
const PAGES = { play: ['Παιχνίδι', PLAY], setup: ['Στήσιμο', SETUP], sym: ['Σύμβολα', SYMBOLS], cards: ['Κάρτες', CARDS] };
const rulesHtml = () => `<div class="seg" style="margin-bottom:12px">${Object.entries(PAGES).map(([k, [l]]) => `<button class="${page === k ? 'on' : ''}" data-page="${k}">${l}</button>`).join('')}</div>
  ${PAGES[page][1].map(([t, h]) => `<div class="card" style="line-height:1.5"><div class="mid">${t}</div>${h}</div>`).join('')}`;

// ---- σκορ ----
const nm = (g, i) => g.names[i].trim() || `Παίκτης ${i + 1}`;
const ell = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
/** οι γραμμές του χάρτινου μπλοκ, με την ίδια σειρά και τα ίδια χρώματα */
const PAD = { blue: [A.C.blue, A.card(A.C.blue)], green: [A.C.green, A.card(A.C.green)], yellow: [A.C.yellow, A.card(A.C.yellow)], purple: [A.C.purple, A.card(A.C.purple)], wonder: [A.C.grey, A.wonder()], prog: [A.C.green, A.token()], gold: [A.C.yellow, A.coin()] };
const padRow = (c, icon, name, cells, dim) => `<div class="duel-r" style="--c:${c}${dim ? ';opacity:.4' : ''}"><div class="duel-n">${icon}<span>${name}</span></div>${cells.join('')}</div>`;
const winRow = (how, c, name) => padRow(c, A.laurel('', 26, '#f3dc9a'), name, [0, 1].map((i) => { const on = F.how === how && F.win === i; return `<button class="duel-w" role="checkbox" aria-checked="${on}" aria-label="${name}, ${esc(nm(F, i))}" data-win="${how}|${i}"><i>${on ? '✓' : ''}</i></button>`; })).replace('duel-r', 'duel-r duel-v');
const filled = () => F.how !== 'pts' ? F.win >= 0 : F.mil !== 0 || Object.values(F.v).some((a) => a.some((x) => x != null));
function verdict() {
  if (!filled()) return '';
  const w = D.winner(F);
  return w < 0 ? 'Ισοπαλία, η νίκη μοιράζεται' : `👑 ${esc(nm(F, w))}${D.byBlue(F) ? ', από τις μπλε κάρτες' : ''}`;
}
function scoreHtml() {
  const pl = W.players(), used = F.names.map((x) => x.trim());
  return `<div class="card">
    <div class="grid2">${[0, 1].map((i) => `<label class="f"><span>Παίκτης ${i + 1}</span><input data-nm="${i}" maxlength="16" autocomplete="off" value="${esc(F.names[i])}"></label>`).join('')}</div>
    ${pl.length ? `<div class="chips" style="margin-bottom:12px">${pl.map((x, i) => `<button class="chip ${used.includes(x) ? 'on' : ''}" data-pick="${i}" ${!used.includes(x) && used.every(Boolean) ? 'disabled style="opacity:.45"' : ''}>${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="duel-pad">
      <div class="duel-r duel-h"><div class="duel-n"></div>${[0, 1].map((i) => `<b data-nl="${i}">${esc(nm(F, i))}</b>`).join('')}</div>
      ${D.CATS.map(([k, l]) => padRow(PAD[k][0], PAD[k][1], k === 'gold' ? `${l}<small>3 = 1 πόντος</small>` : l, [0, 1].map((i) => `<input type="text" inputmode="numeric" maxlength="3" autocomplete="off" data-v="${k}|${i}" aria-label="${l}, ${esc(nm(F, i))}" value="${F.v[k]?.[i] ?? ''}">`), F.how !== 'pts')).join('')}
      ${padRow(A.C.red, A.shield(26), 'Στρατός', [0, 1].map((i) => `<select data-mil="${i}" aria-label="Στρατός, ${esc(nm(F, i))}">${[0, 2, 5, 10].map((n) => `<option value="${n}" ${D.milPts(F, i) === n ? 'selected' : ''}>${n || ''}</option>`).join('')}</select>`), F.how !== 'pts')}
      <div class="duel-r duel-s"${F.how !== 'pts' ? ' style="opacity:.4"' : ''}><div class="duel-n"><b class="mid">Σ</b><span>Σύνολο</span></div>${[0, 1].map((i) => `<b class="big" data-tot="${i}">${D.total(F, i)}</b>`).join('')}</div>
      ${winRow('mil', A.C.red, 'Νίκη με στρατό')}${winRow('sci', A.C.green, 'Νίκη με επιστήμη')}
    </div>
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
    on('[data-win]', (b) => change(() => { const [how, i] = b.dataset.win.split('|'), off = F.how === how && F.win === Number(i); F.how = off ? 'pts' : how; F.win = off ? -1 : Number(i); }));
    el.querySelectorAll('select[data-mil]').forEach((b) => { b.onchange = () => change(() => { F.mil = Number(b.value) * (b.dataset.mil === '1' ? -1 : 1); }); });
    on('[data-clear]', () => { const back = !!F.id; F = D.blank(back ? undefined : F.names); D.setDraft(null); if (back) tab = 'hist'; top(); });
    on('[data-save]', async (b) => {
      b.disabled = true; const f = F, typed = f.names.map((x) => x.trim()).filter(Boolean), names = [nm(f, 0), nm(f, 1)];
      if (names[0] === names[1]) { b.disabled = false; ui.toast('Τα δύο ονόματα είναι ίδια'); return; }
      await D.save({ ...f, names }); await W.setPlayers([...new Set([...typed, ...W.players()])]);
      F = null; D.setDraft(null); tab = 'hist'; top(); ui.toast('Η παρτίδα γράφτηκε');
    });
  },
};
