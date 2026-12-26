import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';

const { cleanPhone } = await import('../src/util.js');

test('κινητό από τις επαφές: μόνο ψηφία, τα ελληνικά χωρίς +30, τα ξένα με το +', () => {
  for (const v of ['6900000000', '690 000 0000', '+30 690 000 0000', '0030 690-000-0000', '30 6900000000', '(690) 000.0000']) assert.equal(cleanPhone(v), '6900000000', v);
  assert.equal(cleanPhone('+30 210 000 0000'), '2100000000');
  assert.equal(cleanPhone('+44 7000 000000'), '+447000000000');
  assert.equal(cleanPhone('0044 7000 000000'), '+447000000000');
  assert.equal(cleanPhone('3000000000'), '3000000000');
  assert.equal(cleanPhone(''), ''); assert.equal(cleanPhone(null), '');
});

const { readCard, compare } = await import('../src/contacts.js');
const M = (n, l = '') => ({ n, t: 2, l });
const go = (c, st) => { const r = readCard(c, st); const o = { ...r.v }; for (const p of r.phones) if (p.to) o[p.to] = p.n; return o; };

test('επαφή: όλα μέσα στο όνομα', () => {
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής μαμά Εύα 3ος Ερμού 5', phones: [M('690 000 0001')] }), { full: 'Ιάσων Δοκιμής', phpn: 'Μαμά Εύα', floor: '3ος', addr: 'Ερμού 5', php: '6900000001' });
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής, Εύα, 2ος όροφος, Αγίου Μάρκου 12', phones: [M('6900000001')] }), { full: 'Ιάσων Δοκιμής', phpn: 'Εύα', floor: '2ος', addr: 'Αγίου Μάρκου 12', php: '6900000001' });
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής Εύα 3ος Ερμού 5', phones: [M('6900000001')] }), { full: 'Ιάσων Δοκιμής', phpn: 'Εύα', floor: '3ος', addr: 'Ερμού 5', php: '6900000001' });
  assert.deepEqual(go({ name: 'Ιάσων Νίκος' }, { name: 'Ιάσων', full: 'Ιάσων Νίκος' }), { full: 'Ιάσων Νίκος' });
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής', phones: [M('6900000001')] }), { full: 'Ιάσων Δοκιμής', ph: '6900000001' });
});
test('επαφή: είναι του γονιού', () => {
  assert.deepEqual(go({ name: 'Εύα μαμά Ορέστη Δοκιμή', phones: [M('6900000001')], ev: [{ d: '1980-02-03', t: 3 }] }, { name: 'Ορέστης' }), { phpn: 'Μαμά Εύα', php: '6900000001' });
  assert.deepEqual(go({ name: 'Εύα μαμά του Ορέστη', phones: [M('6900000001')] }), { phpn: 'Μαμά Εύα', php: '6900000001' });
  assert.deepEqual(go({ name: 'Εύα Δοκιμή', phones: [M('6900000001')] }, { name: 'Ορέστης', full: 'Ορέστης Δοκιμής' }), { phpn: 'Εύα Δοκιμή', php: '6900000001' });
});
test('επαφή: σημειώσεις με σύσταση, γονείς και ό,τι άλλο', () => {
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής', phones: [M('6900000001')], addr: [{ street: 'Ερμού 5, 3ος όροφος', city: 'Πόλη', all: '' }], notes: ['Σύσταση από τον Γιώργο Παράδειγμα\nΜαμά: Εύα, μπαμπάς Νίκος\nΓ΄ Λυκείου, κουδούνι 4'], ev: [{ d: '--03-15', t: 3 }] }),
    { full: 'Ιάσων Δοκιμής', ph: '6900000001', addr: 'Ερμού 5', floor: '3ος', ref: 'Γιώργος Παράδειγμας', phpn: 'Μαμά Εύα', php2n: 'Μπαμπάς Νίκος', bday: '--03-15', note: 'Γ΄ Λυκείου, κουδούνι 4' });
  const n = (t) => go({ name: 'Ιάσων', notes: [t] });
  assert.equal(n('με σύστησε η Δανάη').ref, 'Δανάη'); assert.equal(n('Σύσταση: Δανάη Τάδε').ref, 'Δανάη Τάδε'); assert.equal(n('από τη Δανάη').ref, 'Δανάη');
  assert.equal(n('Σύσταση από μαμά Ορέστη').phpn, undefined); assert.equal(n('Σύσταση: Δανάη\nμαμά Εύα').phpn, 'Μαμά Εύα');
  assert.deepEqual([n('γονείς Εύα και Νίκος').phpn, n('γονείς: Εύα, Νίκος').php2n], ['Εύα', 'Νίκος']);
  assert.deepEqual([n('Εύα (μαμά)').phpn, n('μπαμπάς Νίκος 6900000007').php], ['Μαμά Εύα', '6900000007']);
  assert.equal(n('ξέρει τη μαμά του Νίκου').note, 'ξέρει τη μαμά του Νίκου');
  assert.equal(n('γενέθλια 15/3/2010').bday, '2010-03-15'); assert.equal(n('3ο Λύκειο').floor, undefined); assert.equal(n('3ο Λύκειο').note, '3ο Λύκειο');
  for (const t of ['Τάξη 2', '2 ώρες', 'Τρίτη 17:00', 'μάθημα 20 €']) assert.deepEqual(n(t), { full: 'Ιάσων', note: t }, t);
});
test('επαφή: ετικέτες στα κινητά και πεδία σχέσεων', () => {
  assert.deepEqual(go({ name: 'Ιάσων Δοκιμής', phones: [M('6900000002', 'Μαμά'), M('6900000001'), M('6900000003', 'μπαμπάς')], rel: [{ n: 'Εύα', t: 8, l: '' }, { n: 'Δανάη', t: 11, l: '' }] }),
    { full: 'Ιάσων Δοκιμής', phpn: 'Μαμά Εύα', php2n: 'Μπαμπάς', ref: 'Δανάη', ph: '6900000001', php: '6900000002', php2: '6900000003' });
});
test('επαφή: άδειο ή άγνωστο δεν σκάει, και ό,τι υπάρχει ήδη δεν ξαναπροτείνεται', () => {
  assert.deepEqual(go({}), {}); assert.deepEqual(go({ name: '6900000001' }), { ph: '6900000001' });
  const c = readCard({ name: 'Ιάσων Δοκιμής', phones: [M('+30 690 000 0001')], notes: ['2ος όροφος'] });
  assert.deepEqual(compare(c, { full: 'Ιασων Δοκιμης', ph: '690 0000001', floor: '4ος' }), [{ k: 'floor', val: '2ος', now: '4ος' }]);
});
