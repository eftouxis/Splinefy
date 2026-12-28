// Μαθήματα: πρόγραμμα, αργίες, αξία, υπόλοιπο, «πλήρωσε;»
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, cents, goTo } from './setup.js';

const L = await import('../src/lessons.js'); const SP = L.LSP;
const setup = async (f = {}, now) => { const s = await fresh(now); await s.put(SP, 's1', { type: 'student', name: 'Μυρτώ', full: 'Μυρτώ Δοκιμή', price: 20, dur: 1, start: '2026-05-01', pay: 'lesson', ...f });
  await s.put(SP, 'k1', { type: 'sched', stu: 's1', wd: 3, time: '17:00', h: 1, from: '2026-05-01', to: '2026-06-15' }); return s; };   // Τετάρτες
const pay = (s, a, d, id) => s.put(SP, id, { type: 'tx', kind: 'Έσοδο', cat: 'Ιδιαίτερα', stu: 's1', a, d });

test('Πάσχα και αργίες', () => {
  assert.equal(L.easter(2024), '2024-05-05'); assert.equal(L.easter(2025), '2025-04-20'); assert.equal(L.easter(2026), '2026-04-12'); assert.equal(L.easter(2027), '2027-05-02');
  assert.ok(L.autoHolidays(2025).some((h) => h.name === 'Καθαρά Δευτέρα' && h.from === '2026-02-23'));
});
test('το μάθημα χρεώνεται όταν αρχίσει, όχι νωρίτερα', async () => {
  await setup(); assert.equal(L.balance('s1'), 40);                       // 6/5, 13/5 · σήμερα 20/5 στις 12:00
  goTo('2026-05-20T17:01:00'); assert.equal(L.balance('s1'), 60);
});
test('πληρωμές, ακύρωση, έκτακτο, μεταφορά', async () => {
  const s = await setup(); await pay(s, 30, '2026-05-13', 'p1'); assert.equal(L.balance('s1'), 10);
  await s.put(SP, 'lx:s1:2026-05-13', { type: 'lx', stu: 's1', d: '2026-05-13', h: 0 }); assert.equal(L.balance('s1'), -10);
  await s.put(SP, 'lx:s1:2026-05-15', { type: 'lx', stu: 's1', d: '2026-05-15', h: 1.5, time: '18:00' }); assert.equal(L.balance('s1'), 20);
  assert.equal(L.lessons({ stu: 's1' }).find((l) => l.d === '2026-05-15').mv, '2026-05-13');
});
test('αργία: δεν γίνεται μάθημα', async () => {
  const s = await setup({ start: '2026-03-01' }); await s.put(SP, 'k1', { from: '2026-03-01' });
  const d = L.lessons({ stu: 's1' }).map((l) => l.d); for (const x of ['2026-03-25', '2026-04-08', '2026-04-15']) assert.ok(!d.includes(x), x); assert.ok(d.includes('2026-04-22'));
});
test('αξία: ακριβώς η τιμή για κανονική διάρκεια, αναλογικά αλλιώς, νέα τιμή από την ημέρα της', () => {
  const st = { price: 40, dur: 4 / 3, rates: [{ from: '2026-05-10', price: 45, dur: 1.5 }] };
  assert.equal(L.valueOf(st, '2026-05-01', 1.333333), 40); assert.equal(L.valueOf(st, '2026-05-01', 2), 60); assert.equal(L.valueOf(st, '2026-05-10', 1.5), 45); assert.equal(L.valueOf(st, '2026-05-10', 1), 30);
});
test('«πλήρωσε;»: μία ερώτηση για όλο το χρέος, με τα κομμάτια του να βγάζουν το σύνολο', async () => {
  const s = await setup({}, '2026-06-04T12:00:00'); await pay(s, 30, '2026-05-13', 'p1');
  const c = L.toConfirm(); assert.equal(c.length, 1); assert.equal(c[0].a, L.balance('s1')); assert.equal(c[0].a, 70);
  assert.equal(cents(c[0].parts.reduce((x, p) => x + p.a, 0)), 70); assert.deepEqual(c[0].parts.map((p) => p.m), ['2026-06', '2026-05']);
});
test('προπληρωμή: ποια επόμενα μαθήματα καλύπτει', async () => {
  const s = await setup(); await pay(s, 90, '2026-05-13', 'p1'); const p = L.prepaid('s1');
  assert.deepEqual([p.credit, p.n, p.until, p.rest], [50, 2, '2026-05-27', 10]); assert.equal(L.toConfirm().length, 0);
});
test('διπλή πληρωμή: ίδια μέρα και ποσό', async () => {
  const s = await setup(); await pay(s, 20, '2026-05-13', 'p1'); assert.ok(L.samePay('s1', 20, '2026-05-13')); assert.equal(L.dupPays().length, 0);
  await pay(s, 20, '2026-05-13', 'p2'); assert.equal(L.dupPays().length, 1);
});
test('σχολική χρονιά: σύνολο = μαθήματα + μισθοί', async () => {
  const s = await setup(); await s.put(SP, 'w1', { type: 'tx', kind: 'Έσοδο', cat: 'Μισθός', a: 900, d: '2026-05-01', md: '2026-04-30' });
  const y = L.yearStats(2025); assert.equal(y.sal, 900); assert.equal(y.les, 20 * L.lessons({ from: L.yStart(2025), to: L.yEnd(2025) }).length); assert.equal(y.total, y.les + 900);
});
test('φόρμα μαθητή: νέα τιμή μόνο όταν άλλαξε τιμή ή διάρκεια', () => {
  const pr = { price: 40, dur: 4 / 3 }, was = { price: 40, dur: 1.33 };                                 // «1:20» όπως το διαβάζει η φόρμα
  assert.equal(L.rateChange(pr, was, { price: 40, dur: 1.33 }), null);
  assert.equal(L.rateChange({ price: 26.6667, dur: 1 }, { price: 26.67, dur: 1 }, { price: 26.67, dur: 1 }), null);
  assert.deepEqual(L.rateChange(pr, was, { price: 45, dur: 1.33 }), { price: 45, dur: 4 / 3 });         // η διάρκεια μένει ακριβής
  assert.deepEqual(L.rateChange(pr, was, { price: 40, dur: 1.5 }), { price: 40, dur: 1.5 });
  assert.deepEqual(L.rateChange({}, { price: null, dur: 1 }, { price: 20, dur: 1 }), { price: 20, dur: 1 });   // δεν είχε τιμή
});
test('σύρσιμο στις καρτέλες: μόνο οι ενεργοί, με τη σειρά της αρχικής', async () => {
  const s = await setup();                                                                             // s1 χρωστάει 40
  const add = (id, name, f) => s.put(SP, id, { type: 'student', name, full: name, price: 20, dur: 1, start: '2026-05-01', ...f });
  await add('s2', 'Βασίλης'); await add('s3', 'Άννα'); await add('a1', 'Ηρώ', { archived: 2022 }); await add('a2', 'Νίκη', { archived: 2022 });
  await add('o1', 'Λήδα', { start: '2025-10-01', end: '2026-01-30', open: 50 }); await add('o2', 'Φοίβος', { start: '2025-10-01', end: '2026-01-30' });
  assert.equal(L.balance('o1'), 50);                                                                   // σταμάτησε και χρωστάει: όχι στη σειρά
  assert.deepEqual(L.peers('s2'), ['s1', 's3', 's2']); for (const x of ['o1', 'o2', 'a1', 'x']) assert.deepEqual(L.peers(x), [], x);
  await pay(s, 40, '2026-05-13', 'p1'); assert.deepEqual(L.peers('s2'), ['s3', 's2', 's1']);           // κανείς δεν χρωστάει: αλφαβητικά
  await s.put(SP, 's3', { end: '2026-05-10' }); assert.deepEqual(L.peers('s2'), ['s2', 's1']);          // σταμάτησε: βγαίνει μόνος του
});
test('επόμενο μάθημα: αύριο, μεθαύριο ή σκέτη ημέρα (και στην αλλαγή χρόνου)', async () => {
  const { dNear, dLong } = await import('../src/util.js');
  await fresh('2026-12-30T23:30:00');
  assert.equal(dLong('2026-12-30'), 'Τετάρτη 30 Δεκεμβρίου');
  assert.equal(dNear('2026-12-31'), 'αύριο, Πέμ 31/12'); assert.equal(dNear('2027-01-01'), 'μεθαύριο, Παρ 01/01'); assert.equal(dNear('2027-01-02'), 'Σάβ 02/01');
});
