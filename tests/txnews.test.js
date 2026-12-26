// Ειδοποίηση για νέο έξοδο του άλλου: μία φορά, από τη στιγμή που έφτασε εδώ. Όλα τα στοιχεία είναι επινοημένα.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo, A, B } from './setup.js';
import { txNews } from '../src/txnews.js';

let n = 0;
/** ό,τι έγραψε ο άλλος στη δική του συσκευή στην ώρα at, όπως έρχεται με τον συγχρονισμό */
const from = (store, u, at, s, sp = 'shared') => { const id = `n${++n}`; return store.applyRemote(sp, [{ i: `${new Date(at).getTime().toString(36).padStart(9, '0')}.000.dev${n}`, r: id, u, s: { type: 'tx', kind: 'Έξοδο', cat: 'Διάφορα', d: at.slice(0, 10), payer: u, for: 'Κοινό', ...s } }]).then(() => id); };
const start = async (now) => { localStorage.removeItem('splinefy.txnews'); return fresh(now); };

test('ό,τι υπήρχε από πριν δεν ειδοποιεί· το νέο ειδοποιεί μία φορά, και όταν γράφτηκε ώρες πριν', async () => {
  const s = await start('2026-05-20T08:00:00');
  await from(s, B, '2026-05-20T07:30:00', { a: 5, desc: 'παλιό' });
  assert.deepEqual(txNews(), []);
  goTo('2026-05-20T20:00:00'); const id = await from(s, B, '2026-05-20T10:00:00', { a: 45.2, desc: 'Σούπερ μάρκετ' });
  const [x, ...more] = txNews(); assert.equal(more.length, 0);
  assert.equal(x.id, `tx:${id}`); assert.equal(x.at, Date.now()); assert.equal(x.hash, `#/edit/shared/${id}`); assert.match(x.title, /Δανάη: 45,20 €/); assert.equal(x.text, 'Σούπερ μάρκετ · 20/05');
  const at = x.at; goTo('2026-05-20T21:00:00'); assert.equal(txNews()[0].at, at);          // ίδια ειδοποίηση, δεν ξαναβγαίνει
  goTo('2026-05-20T23:30:00'); assert.deepEqual(txNews(), []);
});
test('όχι τα δικά μου, τα έσοδα και όσα σβήστηκαν', async () => {
  const s = await start('2026-05-20T08:00:00'); txNews(); goTo('2026-05-20T09:00:00');
  await from(s, A, '2026-05-20T08:30:00', { a: 5 }); await from(s, B, '2026-05-20T08:30:00', { a: 5, kind: 'Έσοδο' });
  const id = await from(s, B, '2026-05-20T08:30:00', { a: 5 }); await s.del('shared', id);
  assert.deepEqual(txNews(), []);
});
test('δόσεις: μία ειδοποίηση με όλο το ποσό· πολλά μαζί: μία για όλα', async () => {
  const s = await start('2026-05-20T08:00:00'); txNews(); goTo('2026-05-20T09:00:00');
  for (const i of [1, 2, 3]) await from(s, B, '2026-05-20T08:30:00', { a: 100, desc: `Πλυντήριο (δόση ${i}/3)`, inst: { g: 'i1', i, n: 3, total: 300 } });
  const l = txNews(); assert.equal(l.length, 1); assert.match(l[0].title, /300,00 €/); assert.equal(l[0].text, 'Πλυντήριο · 3 δόσεις · 20/05');
  goTo('2026-05-20T15:00:00'); for (let k = 0; k < 5; k++) await from(s, B, '2026-05-20T14:00:00', { a: 10 });
  const m = txNews(); assert.equal(m.length, 1); assert.match(m[0].title, /5 νέα έξοδα/); assert.match(m[0].text, /50,00 €/); assert.equal(m[0].hash, '#/');
});
