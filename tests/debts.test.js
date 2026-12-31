// Οφειλές ανάμεσα στους δύο, κουμπαράς, άτομα, έλεγχος υπολοίπου
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tx, goTo, cents, A, B, K } from './setup.js';

const eq = (a, b, m) => assert.equal(cents(a) + 0, b, m);
const L = await import('../src/ledger.js'), P = await import('../src/people.js'), R = await import('../src/recon.js'), S = await import('../src/stats.js');
const ab = () => L.debt().aMinusShare, kid = () => L.debt().kid;

test('ποιος χρωστάει σε ποιον: κοινά, για τον άλλον, για τον εαυτό μου, μεταφορές', async () => {
  const s = await fresh();
  await tx(s, { a: 100 }); eq(ab(), 50);
  await tx(s, { a: 30, payer: B }); eq(ab(), 35);
  await tx(s, { a: 20, for: B }); eq(ab(), 55);
  await tx(s, { a: 80, for: A }); eq(ab(), 55);
  await tx(s, { a: 55, kind: 'Μεταφορά', payer: B, for: A }); eq(ab(), 0);
});
test('κοινό έσοδο: όποιος το πήρε χρωστάει το μισό· δικό του έσοδο δεν αλλάζει τίποτα', async () => {
  const s = await fresh();
  await tx(s, { a: 400, kind: 'Έσοδο' }); eq(ab(), -200);
  await tx(s, { a: 900, kind: 'Έσοδο', for: '' }); eq(ab(), -200);
});
test('όχι μισό-μισό, και πληρωμή και από τους δύο', async () => {
  const s = await fresh();
  await tx(s, { a: 100, share: 30 }); eq(ab(), 70);
  await tx(s, { a: 100, both: 80 }); eq(ab(), 100);
  await tx(s, { a: 100, both: 80, share: 90 }); eq(ab(), 90);
});
test('μελλοντική κίνηση δεν μετράει πριν έρθει η μέρα της, όπως κι αν μοιράζεται', async () => {
  const s = await fresh();
  await tx(s, { a: 100, d: '2026-06-10' }); eq(ab(), 0);
  await tx(s, { a: 100, d: '2026-06-10', share: 30 }); eq(ab(), 0, 'share');
  await tx(s, { a: 100, d: '2026-06-10', both: 80 }); eq(ab(), 0, 'both');
  eq(L.totals(L.movements(), A, '2026-01-01', '2026-12-31').exp, 0);
  goTo('2026-06-10T09:00:00'); eq(ab(), 50 + 70 + 30);
});
test('κουμπαράς: δώρα μπαίνουν, αγορές και καταθέσεις βγαίνουν', async () => {
  const s = await fresh();
  await tx(s, { a: 100, kind: 'Έσοδο', for: K }); eq(kid(), 100); eq(ab(), 0);
  await tx(s, { a: 30, for: K }); eq(kid(), 70); eq(ab(), 0);
  await tx(s, { a: 10, for: K, payer: B }); eq(kid(), 60); eq(ab(), -10, 'τα λεφτά τα κρατάει ο Α, άρα επιστρέφει όσα έβαλε ο Β');
  await tx(s, { a: 40, kind: 'Μεταφορά', for: K }); eq(kid(), 20);
  await tx(s, { a: 40, kind: 'Μεταφορά', payer: K, for: A }); eq(kid(), 60);
});
test('έξοδο του γραφείου που το χρωστάει το γραφείο δεν μπαίνει ανάμεσα στους δύο', async () => {
  const s = await fresh();
  await tx(s, { a: 60, for: B, ofc: 1, ooff: 1 }); eq(ab(), 0);
  await tx(s, { a: 60, for: B, ofc: 1 }); eq(ab(), 60);
});
test('τα μερίδια βγάζουν πάντα το ποσό της κίνησης', async () => {
  await fresh();
  for (const kind of ['Έξοδο', 'Έσοδο', 'Μεταφορά']) for (const payer of [A, B]) for (const fo of ['Κοινό', A, B]) for (const x of [{}, { share: 12.34 }, { both: 7.5 }]) {
    const f = L.fx({ kind, payer, for: fo, a: 33.33, d: '2026-05-01', ...x });
    eq(f.P + f.R, cents(f.N), 'πλήρωσαν'); if (!(kind === 'Έσοδο' && fo === '')) eq(f.Q + f.S, cents(f.N), `${kind} ${payer} ${fo}`);
  }
});
test('άτομα: μέρος που μου χρωστάνε, «μου έδωσε», υπόλοιπο από λογαριασμό', async () => {
  const s = await fresh(); await s.put('shared', 'p1', { type: 'person', name: 'Θαλής' });
  await tx(s, { a: 90, for: A, oth: [{ p: 'p1', a: 30 }] }); eq(P.balance('p1'), 30); eq(L.totals(L.movements(), A, '2026-05-01', '2026-05-31').exp, 60);
  await tx(s, { a: 50, for: A, oth: [{ p: 'p1', f: 0.5 }] }); eq(P.balance('p1'), 55);
  await s.put('shared', 'm1', { type: 'pmov', p: 'p1', k: 'got', a: 40, d: '2026-05-12' }); eq(P.balance('p1'), 15);
  await s.put('shared', 'm2', { type: 'pmov', p: 'p1', k: 'set', a: 25, sign: -1, d: '2026-05-13' }); eq(P.balance('p1'), -25);
  await s.put('shared', 'm3', { type: 'pmov', p: 'p1', k: 'gave', a: 25, d: '2026-05-14' }); eq(P.balance('p1'), 0);
});
test('κάρτα άλλου σε δόσεις: όλο το χρέος φαίνεται, χρεωμένο είναι μόνο ό,τι έπεσε', async () => {
  const s = await fresh(); await s.put('shared', 'p1', { type: 'person', name: 'Θάλεια', card: 1 });
  for (const d of ['2026-04-10', '2026-05-10', '2026-06-10']) await tx(s, { a: 40, for: A, via: 'p1', d });
  eq(P.balance('p1'), -80); eq(P.total('p1'), -120);
});
test('έλεγχος υπολοίπου: όσα βγήκαν και μπήκαν στα χέρια μου', async () => {
  const s = await fresh(); const me = 'orestis'; assert.ok(s.state.data[me]);
  await s.put(me, 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 });
  const now = () => R.expected().total;
  await tx(s, { a: 100 }); eq(now(), 900);
  await tx(s, { a: 50, kind: 'Μεταφορά', payer: B, for: A }); eq(now(), 950);
  await tx(s, { a: 20, payer: B }); eq(now(), 950);
});
test('έλεγχος υπολοίπου: με την κάρτα άλλου τα λεφτά φεύγουν μόνο όταν τα δώσω, μία φορά', async () => {
  const s = await fresh(); await s.put('orestis', 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 });
  await s.put('shared', 'p1', { type: 'person', name: 'Θάλεια', card: 1 });
  await tx(s, { a: 100, for: A, via: 'p1' }); eq(R.expected().total, 1000);
  await s.put('shared', 'm1', { type: 'pmov', p: 'p1', k: 'gave', a: 100, d: '2026-05-12' }); eq(R.expected().total, 900);
});
test('έλεγχος υπολοίπου: ενοίκιο με φόρο μπαίνει ολόκληρο, ο φόρος φεύγει όταν πληρωθεί', async () => {
  const s = await fresh(); await s.put('orestis', 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 });
  await s.put('shared', 'tax', { type: 'person', name: 'Εφορία', tax: 1 });
  await s.put('orestis', 'r1', { type: 'rec', name: 'Ενοίκιο', kind: 'Έσοδο', cat: 'Ενοίκιο', a: 400, tax: 0.15, payer: A, for: '', start: '2026-05-05', end: '2026-05-06' });
  eq(R.expected().total, 1400); eq(P.balance('tax'), -60);
  await s.put('shared', 'm1', { type: 'pmov', p: 'tax', k: 'gave', a: 60, d: '2026-05-15' }); eq(R.expected().total, 1340);
});
test('έλεγχος υπολοίπου: πλήρωσα για το γραφείο και μου τα επέστρεψε', async () => {
  const s = await fresh(); await s.put('orestis', 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 });
  await tx(s, { a: 60, for: B, ofc: 1, ooff: 1 }); eq(R.expected().total, 940);
  await s.put('shared', 'o1', { type: 'orep', to: A, a: 60, d: '2026-05-15' }); eq(R.expected().total, 1000);
});
test('στατιστικά = σύνολα περιόδου, και μετά τα μεσάνυχτα χωρίς καμία νέα κίνηση', async () => {
  const s = await fresh('2026-05-20T23:00:00');
  await tx(s, { a: 100 }); await tx(s, { a: 40, d: '2026-05-21' }); await tx(s, { a: 60, for: A, cat: 'Αποταμίευση' });
  const both = () => { const t = L.totals(L.movements(), A, '2026-05-01', '2026-05-31'), m = S.month(A, '2026-05'); eq(m.exp, cents(t.exp)); return t.exp; };
  eq(both(), 50); goTo('2026-05-21T00:10:00'); eq(both(), 70);
});

test('ο Β παίρνει χρήματα από τον λογαριασμό του παιδιού: τα χρωστάει στον Α, που κρατάει τον κουμπαρά', async () => {
  const s = await fresh(); await s.put('orestis', 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 }); await s.put('danai', 'balstart', { type: 'pref', d: '2026-05-01', a: 500 });
  await tx(s, { a: 40, kind: 'Μεταφορά', payer: K, for: B }); eq(kid(), 40); eq(ab(), 40); eq(R.expected().total, 1000, 'ο Α δεν πήρε τίποτα');
  await s.setUser(B); eq(R.expected().total, 540, 'ο Β τα έχει στα χέρια του'); await s.setUser(A);
  await tx(s, { a: 40, kind: 'Μεταφορά', payer: B, for: A }); eq(ab(), 0); eq(R.expected().total, 1040);
  await tx(s, { a: 10, kind: 'Μεταφορά', payer: K, for: A }); eq(ab(), 0); eq(kid(), 50);
  await tx(s, { a: 70, kind: 'Μεταφορά', payer: K, for: B, d: '2026-06-10' }); eq(ab(), 0, 'μελλοντική');
});

test('κινήσεις κατηγορίας: βγάζουν το ίδιο ποσό με το σύνολο της κατηγορίας', async () => {
  const s = await fresh();
  await tx(s, { a: 100, cat: 'Σπίτι' }); await tx(s, { a: 30, cat: 'Σπίτι', for: A }); await tx(s, { a: 20, cat: 'Σπίτι', for: B }); await tx(s, { a: 9, cat: 'Σπίτι', d: '2026-04-30' });
  await tx(s, { a: 60, cat: 'Σπίτι', trip: 'Χωριό' }); await tx(s, { a: 50, cat: 'Επενδύσεις', for: A });
  await tx(s, { a: 900, kind: 'Έσοδο', cat: 'Μισθός', for: A, d: '2026-04-29', md: '2026-05-01' });
  const M = L.movements(), f = '2026-05-01', t = '2026-05-31';
  for (const v of [A, 'Κοινά']) {
    const T = L.totals(M, v, f, t);
    for (const [k, by] of [['Έξοδο', T.byCat], ['Έσοδο', T.byInc]]) for (const [c, sum] of by) eq(L.catMoves(M, v, f, t, k, c).reduce((x, y) => x + y.v, 0), cents(sum), `${v} ${c}`);
  }
  assert.deepEqual(L.catMoves(M, A, f, t, 'Έξοδο', 'Σπίτι').map((x) => x.v).sort((x, y) => x - y), [30, 50]);
  assert.equal(L.catMoves(M, A, f, t, 'Έξοδο', 'Ταξίδι').length, 1); assert.equal(L.catMoves(M, A, f, t, 'Έξοδο', 'Επενδύσεις').length, 0);
});

test('κοινόχρηστα: μονάδες από τον μετρητή, τελευταία ένδειξη, μήνας, και μόνο το πιστωτικό της πολυκατοικίας', async () => {
  const s = await fresh('2026-05-31T12:00:00'); const b = (f) => tx(s, { desc: 'Κοινόχρηστα', bill: 'Κοινόχρηστα', a: 50, ...f });
  eq(L.meterUnits(100.5, 120.25), 19.75); assert.equal(L.meterUnits(null, 5), null); assert.equal(L.lastMeter(), null);
  assert.equal(L.bldPeriod(), 'Απρίλιος 2026');
  await b({ d: '2026-04-05', period: 'Μάρτιος 2026', m0: 90, m1: 100.5 }); await b({ d: '2026-05-03', period: 'Απρίλιος 2026' });
  assert.equal(L.lastMeter(), 100.5); assert.equal(L.lastMeter('2026-04-01'), null);
  assert.equal(L.bldPeriod(), 'Μάιος 2026');
  await s.put('shared', 'p1', { type: 'person', name: 'Πολυκατοικία' }); await s.put('shared', 'p2', { type: 'person', name: 'Φίλος' });
  await s.put('shared', 'm2', { type: 'pmov', p: 'p2', k: 'owesme', a: 20, d: '2026-05-01' });
  await s.put('shared', 'm3', { type: 'pmov', p: 'p1', k: 'owesme', a: 300, d: '2026-05-01' });
  const ids = (...a) => P.bldCredits(...a).map((c) => c.id).sort();
  assert.deepEqual(ids(), ['p1', 'p2']);                       // τίποτα δεν δείχνει ποιο είναι της πολυκατοικίας
  await b({ d: '2026-05-04', cred: 'p1', credA: 50 }); assert.deepEqual(ids(), ['p1']); assert.deepEqual(ids(null, 'p2'), ['p1', 'p2']);
});

test('θέρμανση: μετράει στον μήνα που αφορά, όχι στον μήνα που πληρώθηκε', () => {
  assert.equal(L.periodMonth('Δεκέμβριος 2025', '2026-03-10'), '2025-12'); assert.equal(L.periodMonth('Ιούλιος + Αύγουστος 2022', '2022-08-31'), '2022-08');
  assert.equal(L.periodMonth('Μάιος 2026', '2026-07-20'), '2026-05'); assert.equal(L.periodMonth('', '2026-01-05'), '2025-12');
});
