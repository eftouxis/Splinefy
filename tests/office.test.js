// Γραφείο: ταμείο, ΦΠΑ, προμήθειες, συνεργάτες, εκπτώσεις, οφειλές
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tx, cents, goTo, A, B } from './setup.js';

const O = await import('../src/office.js'), L = await import('../src/ledger.js'); const SP = O.OSP; const D = '2026-05-10';
const start = (now) => fresh(now, B);
const inn = (s, id, f) => s.put(SP, id, { type: 'oin', d: D, a: 100, cl: 'Πελάτης Ένα', ...f });
const eq = (a, b, m) => assert.equal(cents(a) + 0, b, m);

test('ταμείο: αρχικό + έσοδα − έξοδα − μισθός', async () => {
  const s = await start(); await s.put(SP, 'office', { type: 'opref', open: 500, asOf: '2026-04-30' });
  await inn(s, 'i0', { d: '2026-04-30', a: 999 }); await inn(s, 'i1'); await inn(s, 'i2', { d: '2026-06-01' });
  await s.put(SP, 'e1', { type: 'oex', d: D, a: 30, cat: 'Αγορές' });
  await s.put(SP, 'r1', { type: 'rec', name: 'Μισθός από γραφείο', kind: 'Έσοδο', cat: 'Μισθός', a: 50, payer: B, for: '', salary: 1, start: '2026-05-05' });
  eq(O.balance(), 520); const m = O.monthTotals('2026-05'); assert.deepEqual([m.inc, m.exp, m.sal, m.res], [100, 30, 50, 20]);
});
test('έξοδο που πλήρωσε άλλος: φεύγει από το ταμείο όταν επιστραφεί', async () => {
  const s = await start(); await inn(s, 'i1'); await tx(s, { a: 60, payer: A, for: B, ofc: 1, ooff: 1 });
  eq(O.balance(), 100); eq(O.officeDebts()[0].owed, 60); eq(O.monthTotals('2026-05').exp, 60);
  await s.put('shared', 'o1', { type: 'orep', to: A, a: 60, d: '2026-05-12' }); eq(O.balance(), 40); eq(O.officeDebts()[0].owed, 0); eq(L.debt().aMinusShare, 0);
});
test('ΦΠΑ: καθαρό + ΦΠΑ = ποσό', () => {
  const x = O.split(124, true, 0.24); eq(x.net, 100); eq(x.vat, 24); assert.deepEqual(O.split(80, false, 0.24), { net: 80, vat: 0 });
  eq(O.invVat({ a: 124 }), 24); eq(O.invVat({ a: 100, ivat: 13 }), 13);
});
test('προμήθειες πληρωμών: με τα ποσοστά που ίσχυαν τότε', async () => {
  const s = await start(); await s.put(SP, 'office', { type: 'opref', pfh: [{ from: '2026-01-01', rates: { POS: { p: 0.01 } } }, { from: '2026-05-11', rates: { POS: { p: 0.02, f: 0.1 } } }] });
  await inn(s, 'i1', { pay: 'POS' }); await inn(s, 'i2', { pay: 'POS', d: '2026-05-12' }); await inn(s, 'i3', { pay: 'Μετρητά' });
  eq(O.expenses().filter((r) => r.comm).reduce((x, r) => x + r.a, 0), 3.1);
});
test('συνεργάτης: αμοιβές − ό,τι του δόθηκε', async () => {
  const s = await start(); await s.put(SP, 'w1', { type: 'opart', name: 'Χώρος Δοκιμή', pct: 0.2 });
  await inn(s, 'i1', { part: 'w1' }); await inn(s, 'i2', { part: 'w1', a: 50, fee: 5 }); await s.put(SP, 'e1', { type: 'oex', d: D, a: 15, part: 'w1' });
  const p = O.partnerStatus('w1'); assert.deepEqual([p.fees, p.paid, p.owed, p.n], [25, 15, 10, 2]);
});
test('έκπτωση 15%: στο πιο κοντινό πεντάευρο, η μέση προς τα κάτω', async () => {
  await start(); assert.deepEqual([40, 45, 50, 70, 80, 150, 155].map((x) => O.discPrice(x, 0.15)), [35, 40, 40, 60, 70, 125, 130]);
  eq(O.discPrice(99, 0.15), 84.15); eq(O.discPrice(50, 0.1), 45); eq(O.discPrice(50, 0), 50);
});
test('υπόλοιπο πελάτη: ό,τι λέει η τελευταία πληρωμή', async () => {
  const s = await start(); await inn(s, 'i1', { due: 20 }); await inn(s, 'i2', { d: '2026-05-12', due: null }); eq(O.clientDue('πελατης ενα'), 0);
  await inn(s, 'i3', { d: '2026-05-13', due: -5 }); eq(O.clientDue('Πελάτης Ένα'), -5); assert.equal(O.clientsWithDue().length, 1);
  await inn(s, 'i4', { d: '2026-05-13', due: null }); eq(O.clientDue('Πελάτης Ένα'), 0, 'δύο την ίδια μέρα: η πιο πρόσφατη'); assert.equal(O.clientsWithDue().length, 0);
});
test('πάγιο που έρχεται η μέρα του: ο υπολογισμός αλλάζει και χωρίς νέα εγγραφή', async () => {
  const s = await start('2027-03-09T22:00:00'); await s.put(SP, 'r1', { type: 'rec', biz: 1, name: 'Δοκιμή', kind: 'Έξοδο', cat: 'Πάγια έξοδα', a: 40, payer: B, for: B, start: '2027-03-10', pay: 'manual' });
  const has = () => O.expenses(true).some((r) => r.d === '2027-03-10'); O.expenses(true); goTo('2027-03-10T08:00:00'); assert.equal(has(), false, 'περιμένει ✓'); assert.equal(O.recDue().length, 1);
});

test('ταμείο: την ίδια μέρα μετράει μόνο ό,τι γράφτηκε μετά το μέτρημα', async () => {
  const s = await start('2026-05-20T10:00:00'); await inn(s, 'i1', { d: '2026-05-20', a: 40, pay: 'POS' });
  goTo('2026-05-20T12:00:00'); await s.put(SP, 'office', { type: 'opref', open: 500, asOf: '2026-05-20', asAt: Date.now(), pfh: [{ from: '2026-01-01', rates: { POS: { p: 0.01 } } }] });
  goTo('2026-05-20T17:00:00'); await inn(s, 'i2', { d: '2026-05-20', a: 100, pay: 'POS' }); eq(O.balance(), 599);
  goTo('2026-05-22T10:00:00'); eq(O.balance(), 599); await inn(s, 'i3', { d: '2026-05-19', a: 7 }); eq(O.balance(), 599);
});
test('ταμείο: έξοδο γραφείου με προσωπικά χρήματα δεν το αλλάζει, μένει όμως στα έξοδα', async () => {
  const s = await start(); await inn(s, 'i1'); await tx(s, { a: 60, payer: A, for: B, ofc: 1 }); await tx(s, { a: 10, payer: B, for: B, ofc: 1 });
  eq(O.balance(), 100); eq(O.monthTotals('2026-05').exp, 70);
});
test('νέο ποσοστό συνεργάτη: οι παλιές πληρωμές κρατάνε την αμοιβή που είχαν', async () => {
  const s = await start(); await s.put(SP, 'w1', { type: 'opart', name: 'Χώρος', pct: 0 }); await inn(s, 'i1', { part: 'w1', fee: null });
  await O.freezeFees('w1'); await s.put(SP, 'w1', { type: 'opart', pct: 0.2 }); eq(O.partnerStatus('w1').owed, 0);
  await inn(s, 'i2', { part: 'w1', fee: null }); await O.freezeFees('w1'); await s.put(SP, 'w1', { type: 'opart', pct: 0.5 }); eq(O.partnerStatus('w1').owed, 20);
});
test('παλιά πληρωμή: αλλαγή σημείωσης δεν αλλάζει ποσό, αμοιβή, ΦΠΑ', async () => {
  const s = await start(); await s.put(SP, 'w1', { type: 'opart', name: 'Χώρος', pct: 0.2, disc: 0.15 }); await s.put(SP, 'office', { type: 'opref', vat: 0.13 });
  const was = { a: 68, list: 80, disc: 12, fee: 10, part: 'w1', rcpt: true, vr: 0.24 }, c = (x) => O.payCalc({ typed: 80, part: 'w1', dsc: true, svc: '', rcpt: true, was, ...x });
  assert.deepEqual(c(), { a: 68, list: 80, disc: 12, fee: 10, vr: 0.24 });
  assert.deepEqual(c({ was: undefined }), { a: 70, list: 80, disc: 10, fee: 14, vr: 0.13 });
  assert.deepEqual(c({ dsc: false }), { a: 80, list: null, disc: null, fee: 11.76, vr: 0.24 });
  await s.put(SP, 'w1', { type: 'opart', disc: null }); eq(c({ dsc: undefined }).a, 68, 'ο συνεργάτης δεν έχει πια έκπτωση');
});
test('επαναλαμβανόμενο με τιμολόγιο: ΦΠΑ και συνεργάτης μετράνε κάθε φορά', async () => {
  const s = await start(); await s.put(SP, 'w1', { type: 'opart', name: 'Χώρος', pct: 0.2 });
  await s.put(SP, 'r1', { type: 'rec', biz: 1, name: 'Ενοίκιο', kind: 'Έξοδο', cat: 'Πάγια έξοδα', a: 124, payer: B, for: B, start: '2026-04-05', pay: 'auto', inv: 1, part: 'w1' });
  const m = O.monthTotals('2026-05'); eq(m.inv, 124); eq(m.ivat, 24); eq(O.partnerStatus('w1').paid, 248);
  await s.put(SP, 'r1', { type: 'rec', ivat: 10 }); await s.put(SP, 'r1@2026-05-05', { type: 'recx', a: 62 }); eq(O.monthTotals('2026-05').ivat, 5); eq(O.monthTotals('2026-04').ivat, 10);
});
test('πελάτης: ανάποδο όνομα = ίδιος, μετονομασία και ένωση', async () => {
  const s = await start(); await inn(s, 'i1', { cl: 'Ρέα Δοκιμή', svc: 'Μεμονωμένη' }); await inn(s, 'i2', { cl: 'Δοκιμή Ρέα', d: '2026-05-11' }); await s.put(SP, 'c1', { type: 'ocl', name: 'Ρέα Δοκιμή', phone: '1' });
  await s.put(SP, 'c2', { type: 'ocl', name: 'Άλλος', src: 'Σύσταση από πελάτη', srcWho: 'Ρέα Δοκιμή' }); await s.put(SP, 'office', { type: 'opref', ...O.cpUpdate('Ρέα Δοκιμή', 'Μεμονωμένη', 33) });
  assert.equal(O.clients().filter((c) => c.n).length, 1); assert.equal(O.clientPays('Ρέα Δοκιμή').length, 2); eq(O.clientPrice('Δοκιμή Ρέα', 'Μεμονωμένη'), 33);
  await O.renameClient('Ρέα Δοκιμή', 'Ρέα Δοκιμάκη'); assert.equal(O.clientPays('Ρέα Δοκιμή').length, 0); assert.equal(O.clientPays('Ρέα Δοκιμάκη').length, 2);
  assert.equal(O.clientCard('Ρέα Δοκιμάκη').phone, '1'); eq(O.clientPrice('Ρέα Δοκιμάκη', 'Μεμονωμένη'), 33); assert.equal(O.clientCard('Άλλος').srcWho, 'Ρέα Δοκιμάκη');
  await s.put(SP, 'c3', { type: 'ocl', name: 'Ρέα Νέα', email: 'x' }); await inn(s, 'i3', { cl: 'Ρέα Νέα' }); await O.renameClient('Ρέα Δοκιμάκη', 'Ρέα Νέα');
  const c = O.clientCard('Ρέα Νέα'); assert.deepEqual([c.id, c.phone, c.email, O.clientPays('Ρέα Νέα').length], ['c3', '1', 'x', 3]); assert.equal(O.clientCard('Ρέα Δοκιμάκη'), null);
});
