// 💊 «Σταμάτησε η θεραπεία»: τι μετράει ως χαμένη δόση πριν και μετά το σταμάτημα
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo, K } from './setup.js';
const M = await import('../src/meds.js');

const get = (id) => M.all().find((m) => m.id === id);
const t = (s) => new Date(s).getTime();
const TIMES = { type: 'med', who: K, mode: 'times', times: ['08:00', '14:00', '20:00'], start: '2026-05-18T07:00', durN: 7, durU: 'd', track: true };
const EVERY = { type: 'med', who: K, mode: 'every', phases: [{ days: 5, h: 6 }], start: '2026-05-18T08:00', track: true };
/** σιρόπι σε ώρες: όλες ως 19/5 14:00, μία χαμένη στις 18/5 20:00, μετά τίποτα· τώρα 21/5 12:00 */
async function start() {
  const store = await fresh('2026-05-21T12:00:00');
  await store.put('shared', 'a', { ...TIMES, name: 'Σιρόπι', taken: { '2026-05-18T08:00': '2026-05-18T08:00', '2026-05-18T14:00': '2026-05-18T14:05', '2026-05-19T08:00': '2026-05-19T08:00', '2026-05-19T14:00': '2026-05-19T14:10' } });
  await store.put('shared', 'b', { ...EVERY, name: 'Εισπνοές', given: ['2026-05-18T08:00', '2026-05-18T14:00'] });
  await store.put('shared', 'c', { ...TIMES, name: 'Βιταμίνη', times: ['09:00'], durN: null, durU: null });
  return store;
}
test('σταμάτησε μετά την τελευταία δόση: οι επόμενες δεν είναι χαμένες, η παλιά χαμένη μένει', async () => {
  await start(); assert.equal(M.status(get('a')).missed, 5);
  const last = M.lastGiven([get('a'), get('b')]); assert.equal(last, t('2026-05-19T14:10'));
  assert.deepEqual(M.stopCount([get('a')], last), { lost: 1, off: 5 });
  await M.stopAll([get('a')], last, 'πέρασε');
  const s = M.status(get('a')); assert.equal(s.missed, 1); assert.equal(s.done, 4); assert.equal(s.over, true); assert.equal(get('a').stopWhy, 'πέρασε');
  assert.ok(!M.pending().some((x) => x.m.id === 'a'));
  goTo('2026-05-30T12:00:00'); assert.equal(M.status(get('a')).missed, 1);
});
// 5 χαμένες + η σημερινή των 08:00 που εκκρεμούσε
test('σταμάτησε τώρα: ό,τι δεν δόθηκε ως τώρα μένει χαμένο, και τίποτα μετά', async () => {
  await start(); await M.stopAll([get('a')], Date.now());
  assert.equal(M.status(get('a')).missed, 6); assert.ok(M.doses(get('a')).every((d) => d.at < Date.now()));
});
test('κάθε Ν ώρες: το σταμάτημα κόβει τις δόσεις που περίμεναν, και το «✕» που ήταν για μετά', async () => {
  await start(); await M.skipDose(get('b'), t('2026-05-18T20:00'));
  await M.stopAll([get('b')], t('2026-05-18T14:00')); let s = M.status(get('b')); assert.equal(s.done, 2); assert.equal(s.missed, 0);
  await M.stopAll([get('b')], t('2026-05-18T21:00')); s = M.status(get('b')); assert.equal(s.missed, 1);
});
test('η θεραπεία: ίδιο πρόσωπο, ό,τι είναι χωρίς τέλος δεν προτείνεται· αναίρεση και αλλαγή στιγμής για όλα μαζί', async () => {
  const store = await start(); await store.put('shared', 'd', { ...EVERY, name: 'Άλλο', who: 'Λυδία' });
  const on = (m) => M.therapy(m).filter((x) => x.on).map((x) => x.m.id).sort().join('');
  assert.equal(M.therapy(get('a')).length, 3); assert.equal(on(get('a')), 'ab'); assert.equal(M.hasTherapy(get('c')), false);
  await M.stopAll([get('a'), get('b')], t('2026-05-19T14:10')); assert.equal(on(get('a')), 'ab'); assert.equal(M.therapy(get('a')).length, 2);
  await M.unstop([get('a'), get('b')]); assert.equal(M.status(get('a')).missed, 5); assert.equal(M.status(get('b')).over, false);
});
test('τελείωσαν οι μέρες χωρίς να πατηθεί: διορθώνεται και μετά', async () => {
  await start(); goTo('2026-05-27T12:00:00'); assert.equal(M.status(get('a')).over, true); assert.equal(M.looseEnd(get('a')), true);
  await M.stopAll([get('a')], M.lastGiven([get('a')])); assert.equal(M.status(get('a')).missed, 1); assert.equal(M.looseEnd(get('a')), false);
});
