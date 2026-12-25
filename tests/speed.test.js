// Ό,τι κρατιέται έτοιμο για ταχύτητα (μαθήματα, γραφείο, δόσεις) πρέπει να αλλάζει αμέσως με κάθε αλλαγή, και τα μεσάνυχτα
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo, tx, B } from './setup.js';

const L = await import('../src/lessons.js'), O = await import('../src/office.js'), M = await import('../src/meds.js'), U = await import('../src/util.js');

test('μαθήματα: τιμή, πρόγραμμα, πληρωμή, άσχετη κίνηση', async () => {
  const s = await fresh(), SP = L.LSP;
  await s.put(SP, 's1', { type: 'student', name: 'Μυρτώ', price: 20, dur: 1, start: '2026-05-01' });
  await s.put(SP, 'k1', { type: 'sched', stu: 's1', wd: 3, time: '17:00', h: 1, from: '2026-05-01', to: '2026-06-15' });
  assert.equal(L.balance('s1'), 40); assert.equal(L.payments('s1').length, 0);
  await tx(s, { a: 9 }); assert.equal(L.balance('s1'), 40);
  await s.put(SP, 'p1', { type: 'tx', kind: 'Έσοδο', cat: 'Ιδιαίτερα', stu: 's1', a: 15, d: '2026-05-13' }); assert.equal(L.balance('s1'), 25);
  await s.put(SP, 's1', { price: 30 }); assert.equal(L.balance('s1'), 45);
  await s.put(SP, 'h1', { type: 'hol', from: '2026-05-06', to: '2026-05-06', name: 'κλειστά', kind: 'αργία' }); assert.equal(L.balance('s1'), 15);
  await s.del(SP, 'p1'); assert.equal(L.balance('s1'), 30); await s.del(SP, 'k1'); assert.equal(L.balance('s1'), 0);
});
test('γραφείο: πληρωμές και καρτέλα πελάτη', async () => {
  const s = await fresh('2026-05-20T12:00:00', B), SP = O.OSP, pay = (id, cl, a, d) => s.put(SP, id, { type: 'oin', cl, a, d });
  await pay('o1', 'Λυδία Δοκιμή', 40, '2026-05-10'); await pay('o2', 'λυδια δοκιμη ', 50, '2026-05-12'); await pay('o3', 'Λυδία Δοκιμή', 60, '2026-05-21');
  assert.deepEqual(O.clientPays('ΛΥΔΙΑ ΔΟΚΙΜΗ').map((r) => r.a), [60, 50, 40]);
  assert.equal(O.incomes().length, 2); assert.equal(O.incomes(true).length, 3); O.incomes().reverse().pop(); assert.equal(O.incomes()[0].a, 50);
  goTo('2026-05-21T00:01:00'); assert.equal(O.incomes().length, 3);
  assert.equal(O.clientCard('Λυδία Δοκιμή'), null); await s.put(SP, 'c1', { type: 'ocl', name: 'Δοκιμή Λυδία' }); assert.equal(O.clientCard('Λυδία Δοκιμή').id, 'c1');
  await s.put(SP, 'c1', { name: 'Άλλη' }); assert.equal(O.clientCard('Λυδία Δοκιμή'), null); await s.del(SP, 'o2'); assert.equal(O.clientPays('Λυδία Δοκιμή').length, 2);
});
test('δόσεις: ✓, ώρα που περνάει, πρόχειρο φόρμας', async () => {
  const s = await fresh('2026-05-20T07:30:00');
  await s.put('shared', 'm1', { type: 'med', name: 'σιρόπι', mode: 'times', times: ['08:00', '20:00'], start: '2026-05-20T07:00', durN: 2, durU: 'd', taken: {} });
  const m = () => M.all()[0], open = () => M.doses(m()).filter((d) => d.given == null && !d.missed).length;
  assert.equal(M.doses(m()).length, 4); assert.equal(M.pending().length, 1);
  await M.giveDose(m(), M.ms('2026-05-20T08:00')); assert.equal(M.pending().length, 0); assert.equal(open(), 3);
  goTo('2026-05-20T19:30:00'); assert.equal(M.pending().length, 1); goTo('2026-05-21T07:30:00'); assert.equal(M.doses(m())[1].missed, true);
  const draft = { ...m(), times: ['09:00'] }; assert.equal(M.doses(draft).length, 2); draft.times = ['09:00', '10:00', '11:00']; assert.equal(M.doses(draft).length, 6); assert.equal(M.doses(m()).length, 4);
});
test('norm: ίδιο αποτέλεσμα κάθε φορά', () => { for (let i = 0; i < 2; i++) { assert.equal(U.norm('Άλλο ΚΕΊΜΕΝΟ'), 'αλλο κειμενο'); assert.equal(U.norm(null), ''); assert.equal(U.norm(0), ''); } });
