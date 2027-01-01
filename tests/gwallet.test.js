// 💳 Έξοδα από το Πορτοφόλι Google: πρώτη φορά ρωτάει, μετά μόνο του, όχι διπλά. Όλα τα στοιχεία είναι επινοημένα.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo, tx, A, B } from './setup.js';
import * as G from '../src/gwallet.js';

/** το κινητό: η λίστα των πληρωμών και οι ειδοποιήσεις, όπως στο PayListener.java */
const phone = () => { const p = { l: [], notes: [], conf: null, pay: (id, shop, c, at, cur = '€') => p.l.push({ id, shop, c, at: new Date(at).getTime(), cur }) };
  window.SplinefyApp = { pays: () => JSON.stringify(p.l.filter((x) => !x.x)), payMark: (id, d) => { const x = p.l.find((y) => y.id === id); if (x) x.x = d ? 1 : undefined; }, payNote: (s) => p.notes.push(JSON.parse(s)), payConf: (s) => { p.conf = JSON.parse(s); } }; return p; };
const start = async () => { localStorage.removeItem('splinefy.gwnoted'); const s = await fresh('2026-05-20T12:00:00'); await s.put('shared', 'settings', { type: 'settings', cats: [{ name: 'Έτοιμο φαγητό', kind: 'Έξοδο' }, { name: 'Ρούχα', kind: 'Έξοδο' }] }); return [s, phone()]; };
const SHOP = 'KAFENEIO CENTRAL', rule = { desc: 'Καφές', cat: 'Έτοιμο φαγητό', for: 'Κοινό', payer: A };

test('πρώτη φορά περιμένει· αφού το συμπληρώσεις, το επόμενο μπαίνει μόνο του μία φορά', async () => {
  const [s, p] = await start(); p.pay('a1', SHOP, 340, '2026-05-20T11:00:00');
  assert.deepEqual(await G.run(true), []); assert.equal(G.waiting().length, 1); assert.equal(G.waiting()[0].auto, false);
  const q = new URLSearchParams(G.formHash(G.waiting()[0]).split('?')[1]); assert.equal(q.get('desc'), SHOP); assert.equal(q.get('a'), '3,4'); assert.equal(q.get('d'), '2026-05-20');
  await tx(s, { ...rule, a: 3.4, d: '2026-05-20', gw: 'a1', gws: SHOP }); await G.learn(SHOP, rule); G.mark('a1');
  p.pay('a2', 'Kafeneio  Central', 340, '2026-05-20T11:30:00');                         // ίδιο ποσό, ίδια μέρα, αλλά και τα δύο από το κινητό: δύο καφέδες
  const [r, ...more] = await G.run(true); assert.equal(more.length, 0);
  assert.equal(r.desc, 'Καφές'); assert.equal(r.cat, 'Έτοιμο φαγητό'); assert.equal(r.a, 3.4); assert.equal(r.for, 'Κοινό'); assert.equal(r.payer, A); assert.equal(r._sp, 'shared');
  assert.match(p.notes[0].title, /Καφές 3,40/); assert.deepEqual(p.notes[0].actions.map((x) => x.label), ['Αλλαγή', 'Αναίρεση']);
  G.mark('a2', false); assert.deepEqual(await G.run(true), []); assert.equal(s.records('tx').length, 2);
});
test('υπάρχει ήδη ίδιο ποσό την ίδια μέρα: ρωτάει μία φορά και περιμένει', async () => {
  const [s, p] = await start(); await G.learn(SHOP, rule); await tx(s, { a: 5, d: '2026-05-20', desc: 'κάτι', payer: B }); await tx(s, { a: 6, d: '2026-05-19' });
  p.pay('b1', SHOP, 500, '2026-05-20T11:00:00'); p.pay('b2', SHOP, 600, '2026-05-20T11:05:00');
  assert.deepEqual((await G.run(true)).map((r) => r.a), [6]); await G.run(true);
  assert.equal(p.notes.filter((x) => /ήδη γράψει/.test(x.title)).length, 1); assert.equal(G.waiting()[0].dup.desc, 'κάτι');
  assert.equal((await G.enter(G.waiting()[0])).a, 5); assert.equal(G.waiting().length, 0);
});
test('αναίρεση: φεύγει και δεν ξαναμπαίνει', async () => {
  const [s, p] = await start(); await G.learn(SHOP, rule); p.pay('c1', SHOP, 340, '2026-05-20T11:00:00'); await G.run();
  assert.equal(await G.undo('c1'), true); assert.equal(s.records('tx').length, 0);
  G.mark('c1', false); assert.deepEqual(await G.run(), []); assert.equal(s.records('tx').length, 0);
});
test('μόνο για μένα → προσωπικά· διόρθωση μιας κίνησης δεν αλλάζει ό,τι θυμάται', async () => {
  const [s, p] = await start(); await G.learn(SHOP, { ...rule, for: A }); p.pay('d1', SHOP, 340, '2026-05-20T11:00:00'); const [r] = await G.run();
  assert.notEqual(r._sp, 'shared'); await s.put(r._sp, r.id, { cat: 'Ρούχα' }); assert.equal(G.shopOf(SHOP).c, 'Έτοιμο φαγητό');
});
test('ρωτάει πάντα: ξένο νόμισμα, «Να ρωτάει», μοιρασμένο αλλιώς, κατηγορία που δεν υπάρχει πια', async () => {
  const [, p] = await start(); await G.learn(SHOP, rule); p.pay('e1', SHOP, 340, '2026-05-20T11:00:00', '$'); assert.deepEqual(await G.run(), []); assert.equal(new URLSearchParams(G.formHash(G.find('e1')).split('?')[1]).get('a'), null); G.mark('e1');
  p.pay('e2', SHOP, 340, '2026-05-20T11:00:00'); await G.setAsk(G.key(SHOP), true); G.conf(); assert.deepEqual(await G.run(), []); assert.equal(p.conf.known[G.key(SHOP)].ask, 1);
  await G.learn(SHOP, { ...rule, share: 2 }); assert.deepEqual(await G.run(), []); await G.learn(SHOP, { ...rule, cat: 'Παλιά' }); assert.deepEqual(await G.run(), []);
  await G.setAsk(G.key(SHOP), false); await G.learn(SHOP, rule); assert.equal((await G.run()).length, 1);
});
test('πρόταση για πρώτη φορά από παλιό έξοδο, και με λατινικά', async () => {
  const [s] = await start(); await tx(s, { desc: 'Σκλαβενίτης', cat: 'Σούπερ μάρκετ', a: 20 }); assert.equal(G.guess('SKLAVENITIS 123 ATHINA').n, 'Σκλαβενίτης'); assert.equal(G.guess('MIKRO MAGAZI'), null);
});
