// 🧸 Ώρες και πληρωμές: τι βγαίνει από την ώρα, τι χρωστάμε, τι περνάει στα κοινά έξοδα
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo, tx, A, B } from './setup.js';
const S = await import('../src/sitter.js'), L = await import('../src/ledger.js');

let n = 0;
const visit = (store, t1, t2, f = {}) => store.put('shared', `v${++n}`, { type: 'sv', d: '2026-05-20', t1, t2, rate: 8, ...f });
const start = async (now) => { const store = await fresh(now); await S.saveConf('Καλλιόπη', 8); return store; };
const all = () => S.unpaid();

test('ώρες και ποσό, και μετά τα μεσάνυχτα', async () => {
  await start();
  assert.equal(S.value({ t1: '17:00', t2: '20:30', rate: 8 }), 28); assert.equal(S.value({ t1: '17:05', t2: '17:15', rate: 8 }), 1.33);
  assert.equal(S.minutes({ t1: '21:30', t2: '00:45' }), 195); assert.equal(S.minutes({ t1: '17:00', t2: null }), 0);
});
test('όσο είναι εδώ δεν χρωστάμε τίποτα ακόμα· ο χρόνος περνάει και τα μεσάνυχτα', async () => {
  const store = await start('2026-05-20T22:30:00'); const id = await visit(store, '22:30', null);
  assert.equal(S.balance(), 0); assert.equal(S.openVisits().length, 1);
  goTo('2026-05-21T00:10:00'); assert.equal(S.since(S.openVisits()[0]), 100);
  await store.put('shared', id, { t2: '00:10' }); assert.equal(S.balance(), 13.33);
});
test('πληρωμή με στρογγυλοποίηση: κοινό έξοδο με το τελικό ποσό, κανένα υπόλοιπο', async () => {
  const store = await start(); await visit(store, '17:00', '20:20');            // 26,67
  await S.pay({ list: all(), a: 25, payer: A });
  const [p] = S.payments(); assert.equal(p._sp, 'shared'); assert.equal(p.for, 'Κοινό'); assert.equal(p.a, 25); assert.equal(S.rounding(p), -1.67);
  assert.equal(S.balance(), 0); assert.equal(S.unpaid().length, 0); assert.equal(L.debt().aMinusShare, 12.5);
  await store.put('shared', p.id, { a: 27 }); assert.equal(S.balance(), 0);      // διόρθωση ποσού από τις Κινήσεις: πάλι στρογγυλοποίηση
});
test('η διαφορά μένει στο υπόλοιπο όταν το ζητήσει, και μπαίνει στην επόμενη πληρωμή', async () => {
  const store = await start(); await visit(store, '10:00', '15:00');           // 40
  await S.pay({ list: all(), a: 30, payer: B, keep: true }); assert.equal(S.balance(), 10); assert.equal(S.carry(), 10);
  await visit(store, '17:00', '18:00', { d: '2026-05-19' }); assert.equal(S.dueFor(all()), 18);
  await S.pay({ list: all(), a: 18, payer: B }); assert.equal(S.balance(), 0);
});
test('πληρωμή μόνο κάποιων από τις φορές', async () => {
  const store = await start(); const a = await visit(store, '10:00', '12:00'); await visit(store, '17:00', '20:00');
  await S.pay({ list: all().filter((v) => v.id === a), a: 16, payer: A });
  assert.equal(S.balance(), 24); assert.deepEqual(S.unpaid().map((v) => v.t1), ['17:00']); assert.equal(S.carry(), 0);
});
test('προπληρωμή: καλύπτει την επόμενη φορά χωρίς νέο έξοδο', async () => {
  const store = await start(); await S.pay({ list: [], a: 50, payer: A, keep: true }); assert.equal(S.balance(), -50);
  await visit(store, '17:00', '19:00'); assert.equal(S.dueFor(all()), -34); await S.cover(all());
  assert.equal(S.unpaid().length, 0); assert.equal(S.balance(), -34); assert.equal(S.payments().length, 1);
});
test('αν σβηστεί το έξοδο, η φορά μένει πάλι απλήρωτη', async () => {
  const store = await start(); await visit(store, '17:00', '19:00'); const id = await S.pay({ list: all(), a: 15, payer: A });
  await store.del('shared', id); assert.equal(S.balance(), 16); assert.equal(S.unpaid().length, 1);
});
test('νέα τιμή: οι παλιές ώρες κρατάνε τη δική τους', async () => {
  const store = await start(); await visit(store, '17:00', '19:00'); await S.saveConf('Καλλιόπη', 10);
  assert.equal(S.balance(), 16); assert.equal(S.conf().rate, 10);
});
test('παλιές πληρωμές: στο ιστορικό, χωρίς να αλλάξουν έξοδα και υπόλοιπο', async () => {
  const store = await start(); await tx(store, { desc: 'Καλλιόπη', a: 30 }); await tx(store, { desc: 'Πληρωμή Καλλιόπης', a: 20 }); await tx(store, { desc: 'kalliopi', a: 5 }); await tx(store, { desc: 'Καλλυντικά', a: 9 });
  const before = L.debt().aMinusShare; assert.deepEqual(S.oldOnes().map((r) => r.a).sort((a, b) => a - b), [5, 20, 30]);
  assert.deepEqual(S.oldOnes('καλλυν').map((r) => r.a), [9]);
  await S.adopt(S.oldOnes()); assert.equal(S.balance(), 0); assert.equal(S.oldOnes().length, 0); assert.equal(S.totals('2026-01-01', '2026-12-31').paid, 55); assert.equal(L.debt().aMinusShare, before);
  assert.deepEqual(S.olds().map((p) => S.guess(p)).sort((a, b) => a - b), [30, 150, 240]);      // 5, 20 και 30 € με 8 € την ώρα, στο μισάωρο
  const t = S.totals('2026-01-01', '2026-12-31'); assert.equal(t.est, 420); assert.equal(t.min, 420); assert.equal(t.val, 55);
  await S.saveConf('Καλλιόπη', 10); assert.equal(S.totals('2026-01-01', '2026-12-31').est, 420); await S.saveConf('Καλλιόπη', 8);
  await S.unadopt(S.payments()[0]); assert.equal(S.payments().length, 2);
});
test('ώρες που πέφτουν πάνω σε άλλες', async () => {
  const store = await start(); await visit(store, '22:00', '01:00');
  assert.ok(S.overlap({ d: '2026-05-21', t1: '00:30', t2: '02:00' })); assert.equal(S.overlap({ d: '2026-05-21', t1: '01:00', t2: '02:00' }), null);
});
test('στρογγυλά ποσά και μεγάλη διαφορά', () => {
  assert.deepEqual(S.rounds(24.5), [20, 24, 24.5, 25]); assert.deepEqual(S.rounds(20), [20]);
  assert.equal(S.keepDiff(25, 24.5), false); assert.equal(S.keepDiff(20, 50), true); assert.equal(S.keepDiff(10, 0), true);
});
test('widget: ο ίδιος σύνδεσμος «Ήρθε» ξεκινάει μία μόνο φορά, και όσο είναι εδώ δεν ξεκινάει δεύτερη', async () => {
  const store = await fresh('2026-05-20T17:05:00'); assert.deepEqual(S.widget(), {}); assert.equal(await S.arrive(), null);
  await S.saveConf('Καλλιόπη', 8); const w = S.widget(), id = w.hin.match(/^#\/sitter\/in\/(\w+)~/)[1]; assert.equal(w.in, 'Ήρθε η Καλλιόπη'); assert.equal(S.widget().hin, w.hin);
  assert.equal(await S.arrive(id), id); const o = S.widget(); assert.equal(o.hin, undefined); assert.equal(o.open.at, new Date('2026-05-20T17:05:00').getTime());
  assert.equal(await S.arrive(), null); await store.put('shared', id, { t2: '18:05' });
  assert.equal(await S.arrive(id), null); assert.notEqual(S.widget().hin, w.hin);
  await store.del('shared', id); assert.equal(await S.arrive(id), null);
});
test('η λίστα δείχνει το ποσό που δόθηκε· πολλές φορές μαζί ή απλήρωτη: την αξία των ωρών', async () => {
  const store = await start(); await visit(store, '17:00', '20:20'); const one = S.closed()[0];      // 26,67
  assert.equal(S.given(one), null); assert.equal(S.shown(one), 26.67);
  await S.pay({ list: all(), a: 30, payer: A }); assert.equal(S.given(one).a, 30); assert.equal(S.shown(one), 30);
  await visit(store, '10:00', '12:00', { d: '2026-05-18' }); await visit(store, '10:00', '13:00', { d: '2026-05-19' });
  const two = all(); await S.pay({ list: two, a: 45, payer: A });
  assert.deepEqual(two.map((v) => [S.given(v).a, S.given(v).n]), [[45, 2], [45, 2]]); assert.deepEqual(two.map((v) => S.shown(v)).sort((a, b) => a - b), [16, 24]);
  await store.del('shared', S.payments().find((p) => p.a === 30).id); assert.equal(S.shown(one), 26.67);
});
