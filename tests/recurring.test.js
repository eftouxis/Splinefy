// Επαναλαμβανόμενα και δόσεις
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tx, cents, A, B } from './setup.js';
import { addMonths, addDays, parseAmount } from '../src/util.js';

const L = await import('../src/ledger.js'), RO = await import('../src/recops.js'), P = await import('../src/people.js');
const rec = (s, f, id = 'r1') => s.put('shared', id, { type: 'rec', name: 'Συνδρομή', kind: 'Έξοδο', cat: 'Πάγια έξοδα', a: 10, payer: A, for: 'Κοινό', unit: 'm', every: 1, start: '2026-01-15', ...f });
const sum = (l, k = 'a') => cents(l.reduce((x, r) => x + (r[k] || 0), 0));

test('ημερομηνίες: τέλος μήνα, δίσεκτα, αλλαγή ώρας', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28'); assert.equal(addMonths('2027-11-30', 3), '2028-02-29'); assert.equal(addMonths('2026-01-15', -1), '2025-12-15');
  assert.equal(addDays('2026-03-28', 2), '2026-03-30'); assert.equal(addDays('2026-10-24', 2), '2026-10-26');
});
test('ποσά όπως τα γράφουμε', () => {
  assert.equal(parseAmount('12,50+8'), 20.5); assert.equal(parseAmount('3×(2,5−1)'), 4.5); assert.equal(parseAmount('45 €'), 45); assert.equal(parseAmount('αβγ'), null);
  assert.equal(parseAmount('1.234,56'), 1234.56); assert.equal(parseAmount('1.234,56 + 10'), 1244.56); assert.equal(parseAmount('12.5'), 12.5);
});
test('κάθε φορά μία, ως σήμερα μετράει, «μόνο αυτή τη φορά» αλλάζει μόνο αυτήν', async () => {
  const s = await fresh(); await rec(s);
  assert.equal(cents(L.debt().aMinusShare), 25);
  await s.put('shared', 'r1@2026-03-15', { type: 'recx', a: 30 }); assert.equal(cents(L.debt().aMinusShare), 35);
  await s.put('shared', 'r1@2026-02-15', { type: 'recx', skip: 1 }); assert.equal(cents(L.debt().aMinusShare), 30);
});
test('από εδώ και πέρα: τα παλιά μένουν, κανένα δεν διπλασιάζεται', async () => {
  const s = await fresh(); await rec(s);
  await RO.fromHere(s.records('rec')[0], '2026-04-15', { a: 20 });
  const l = L.movements().filter((r) => r.d <= '2026-05-20'); assert.deepEqual(l.map((r) => r.a).sort((a, b) => a - b), [10, 10, 10, 20, 20]);
});
test('κάθε μέρα: δεν σταματάει μετά από 1000 φορές', async () => {
  const s = await fresh(); await rec(s, { unit: 'd', start: '2023-01-01', a: 1 });
  assert.ok(L.movements().some((r) => r.d === '2026-05-20'));
});
test('ενοίκιο με φόρο: καθαρό + φόρος = μικτό, στο λεπτό', async () => {
  const s = await fresh();
  for (const [i, a] of [500.1, 333.35, 410.7, 99.99].entries()) await rec(s, { kind: 'Έσοδο', cat: 'Ενοίκιο', a, tax: 0.15, start: '2026-05-01', end: '2026-05-02' }, `q${i}`);
  for (const r of L.movements()) assert.equal(cents(r.a + r.taxA), r.gross);
});
test('«Πληρώνω εγώ»: μετράει μόνο μετά το ✓', async () => {
  const s = await fresh('2027-02-20T12:00:00'); await rec(s, { pay: 'manual', payFrom: '2027-02-01', start: '2027-02-10' });
  assert.equal(L.debt().aMinusShare, 0); assert.equal(L.dueList().length, 1);
  await s.put('shared', 'r1@2027-02-10', { type: 'recx', ok: 1 }); assert.equal(L.debt().aMinusShare, 5); assert.equal(L.dueList().length, 0);
});
test('έξοδο που έγινε επαναλαμβανόμενο: δεν χάνεται η δική του μοιρασιά ή η κάρτα', async () => {
  for (const [f, want] of [[{ share: 30 }, 70], [{ via: 'p1' }, 50]]) {
    const s = await fresh(); await s.put('shared', 'p1', { type: 'person', name: 'Θάλεια', card: 1 });
    await tx(s, { a: 100, desc: 'Συνδρομή', cat: 'Πάγια έξοδα', d: '2026-05-15', ...f }); await rec(s, { a: 100, start: '2026-06-15' });
    await RO.adoptFirst(); assert.equal(cents(L.debt().aMinusShare), want); if (f.via) assert.equal(P.balance('p1'), -100);
  }
});
test('απλό έξοδο που έγινε επαναλαμβανόμενο: η πρώτη φορά μετράει μία φορά', async () => {
  const s = await fresh(); await tx(s, { a: 100, desc: 'Συνδρομή', cat: 'Πάγια έξοδα', d: '2026-05-15' }); await rec(s, { a: 100, start: '2026-06-15' });
  assert.equal(await RO.adoptFirst(), 1); assert.equal(cents(L.debt().aMinusShare), 50);
});
test('δόσεις: το άθροισμα είναι πάντα το αρχικό ποσό, σε όλα τα μερίδια', () => {
  for (const n of [2, 3, 7, 12, 24]) for (const a of [100, 250.01, 999.99]) {
    const l = L.installments({ d: '2026-01-31', a, both: 60.05, share: 33.33, credA: 50, ivat: 19.36, oth: [{ p: 'p1', a: 45.5 }, { p: 'p2', f: 0.25 }] }, n);
    assert.equal(l.length, n); assert.equal(sum(l), a);
    for (const [k, v] of [['both', 60.05], ['share', 33.33], ['credA', 50], ['ivat', 19.36]]) assert.equal(sum(l, k), v, `${k} ${n} ${a}`);
    assert.equal(cents(l.reduce((x, r) => x + r.oth[0].a, 0)), 45.5); assert.ok(l.every((r) => r.oth[1].f === 0.25));
    assert.equal(l[1].d, '2026-02-28'); assert.deepEqual([l[1].inst.i, l[1].inst.n, l[1].inst.total], [2, n, a]);
  }
});
test('δόσεις με μέρος που χρωστάει άλλος: χρωστάει το μέρος του, όχι επί τις δόσεις', async () => {
  const s = await fresh('2027-06-01T12:00:00'); await s.put('shared', 'p1', { type: 'person', name: 'Θαλής' });
  for (const r of L.installments({ type: 'tx', kind: 'Έξοδο', cat: 'Αγορές', desc: 'x', payer: A, for: A, d: '2026-05-10', a: 600, oth: [{ p: 'p1', a: 300 }] }, 12)) await s.put('shared', null, r);
  assert.equal(cents(P.balance('p1')), 300);
  assert.equal(cents(L.totals(L.movements(), A, '2026-01-01', '2027-12-31').exp), 300); void B;
});
