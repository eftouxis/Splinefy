// Ακύρωση αγοράς και επιστροφή χρημάτων: ολόκληρη, μερική, κοινή, σε δόσεις
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, tx, goTo, cents, A, B, K } from './setup.js';

const L = await import('../src/ledger.js'), RF = await import('../src/refund.js'), P = await import('../src/people.js'), R = await import('../src/recon.js');
const eq = (a, b, m) => assert.equal(cents(a) + 0, b, m);
const ab = () => L.debt().aMinusShare, get = (s, id) => s.records('tx').find((r) => r.id === id);
const exp = (m, who = A) => L.totals(L.movements(), who, `${m}-01`, `${m}-31`).exp;

test('μετράει μέχρι να έρθουν τα χρήματα, μετά φεύγει από τον μήνα της αγοράς', async () => {
  const s = await fresh(); const id = await tx(s, { a: 45, for: A });
  await RF.cancel(get(s, id), 45); eq(exp('2026-05'), 45); eq(RF.pending()[0].a, 45);
  goTo('2026-06-08T10:00:00'); assert.equal(RF.pending()[0].late, true);
  await RF.arrived(get(s, id), 45); eq(exp('2026-05'), 0); eq(exp('2026-06'), 0); assert.equal(RF.pending().length, 0);
  assert.equal(RF.gone(get(s, id)), true); eq(RF.orig(get(s, id)).a, 45);
});
test('μερική επιστροφή: μένει το υπόλοιπο, στα κοινά μοιράζεται μόνο αυτό', async () => {
  const s = await fresh(); const id = await tx(s, { a: 45 }); eq(ab(), 22.5);
  await RF.cancel(get(s, id), 40); eq(ab(), 22.5);
  await RF.arrived(get(s, id), 40); eq(exp('2026-05'), 2.5); eq(exp('2026-05', B), 2.5); eq(ab(), 2.5);
  await RF.arrived(get(s, id), 30); eq(get(s, id).a, 15, 'διόρθωση: από το αρχικό ποσό, όχι πάνω στην προηγούμενη'); eq(ab(), 7.5);
});
test('όχι μισό-μισό, πλήρωσαν και οι δύο, μέρος άλλου: ίδια αναλογία, και η αναίρεση τα φέρνει όλα πίσω', async () => {
  const s = await fresh(); await s.put('shared', 'p1', { type: 'person', name: 'Θαλής' });
  const a = await tx(s, { a: 100, share: 30 }), b = await tx(s, { a: 100, both: 80 }), c = await tx(s, { a: 90, for: A, oth: [{ p: 'p1', a: 30 }] });
  const before = ab();
  for (const id of [a, b, c]) await RF.arrived(get(s, id), get(s, id).a / 2);
  eq(ab(), before / 2); eq(P.balance('p1'), 15); eq(get(s, a).share, 15); eq(get(s, b).both, 40);
  for (const id of [a, b, c]) { await RF.undo(get(s, id)); assert.equal(RF.waiting(get(s, id)), true); await RF.undo(get(s, id)); assert.equal(get(s, id).rf ?? null, null); }
  eq(ab(), before); eq(P.balance('p1'), 30);
});
test('δόσεις: η ακύρωση πιάνει όλη την αγορά, με άθροισμα στο λεπτό', async () => {
  const s = await fresh(); const parts = L.installments({ type: 'tx', kind: 'Έξοδο', cat: 'Αγορές', desc: 'καναπές', d: '2026-03-10', payer: A, for: A, a: 1000 }, 7);
  const ids = []; for (const x of parts) ids.push(await s.put('shared', null, x));
  await RF.cancel(get(s, ids[3]), 1000); assert.equal(RF.pending().length, 1); eq(RF.pending()[0].a, 1000);
  await RF.arrived(get(s, ids[0]), 333.33); eq(ids.reduce((t, id) => t + get(s, id).a, 0), 666.67);
  await RF.arrived(get(s, ids[0]), 1000); for (const id of ids) eq(get(s, id).a, 0);
});
test('αποθήκευση από τη φόρμα: νέο ποσό, ίδια επιστροφή', async () => {
  eq(RF.keep({ a: 60, kind: 'Έξοδο' }, { d: '2026-05-10', w: 45, g: 40, gd: '2026-05-12' }, {}).a, 20);
  eq(RF.keep({ a: 30, kind: 'Έξοδο' }, { d: '2026-05-10', w: 45, g: 40, gd: '2026-05-12' }, {}).a, 0);
  eq(RF.keep({ a: 50 }, { w: 45 }, { a: 45 }).rf.w, 50); eq(RF.keep({ a: 50 }, { w: 40 }, { a: 45 }).rf.w, 40);
});
test('έλεγχος υπολοίπου: η επιστροφή μπαίνει τη μέρα που ήρθε, και για αγορά πριν από την αφετηρία', async () => {
  const s = await fresh('2026-05-20T12:00:00'); const sp = s.state.spaces.find((x) => x.owner === A && x.members.length === 1).id;
  await s.put(sp, 'balstart', { type: 'pref', d: '2026-05-01', a: 1000 });
  const old = await tx(s, { a: 100, for: A, d: '2026-04-20' }), now = await tx(s, { a: 60, d: '2026-05-10' }); eq(R.expected().total, 940);
  await RF.arrived(get(s, old), 70, '2026-05-15'); eq(R.expected().total, 1010, 'πριν την αφετηρία');
  await RF.arrived(get(s, now), 50, '2026-05-16'); eq(R.expected().total, 1060);
  eq(R.expected(R.base(), '2026-05-12').total, 940, 'δεν είχαν έρθει ακόμα'); eq(R.expected().inc, 0);
});
test('παλιά κίνηση από τα Excel, με έτοιμα μερίδια', async () => {
  const s = await fresh(); const id = await tx(s, { a: 80 }); await s.put('shared', id, { fx: L.fx(get(s, id)) });
  await RF.arrived(get(s, id), 60); eq(ab(), 10); await RF.undo(get(s, id)); eq(ab(), 40);
});
