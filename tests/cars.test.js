// 📝 Σημειώσεις για το συνεργείο: ποιες είναι ανοιχτές, ποιες βγαίνουν στην αρχική
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';
const K = await import('../src/cars.js');
const ids = (l) => l.map((x) => x.id);

test('σημειώσεις για το συνεργείο: με μέρα πρώτες, στην αρχική από τη μέρα τους, όχι όσες έγιναν ή πουλημένου', async () => {
  const store = await fresh('2026-05-20T12:00:00'); const put = (id, f) => store.put('shared', id, f);
  await put('c1', { type: 'car', name: 'Κόκκινο' }); await put('c2', { type: 'car', name: 'Παλιό', sold: true });
  await put('n1', { type: 'cnote', car: 'c1', text: 'τρίζει' }); await put('n2', { type: 'cnote', car: 'c1', text: 'φρένα', rem: '2026-05-25' });
  await put('n3', { type: 'cnote', car: 'c2', text: 'λάδια', rem: '2026-05-01' });
  assert.deepEqual(ids(K.notes('c1')), ['n2', 'n1']); assert.deepEqual(ids(K.notesDue()), []);
  goTo('2026-05-25T08:00:00'); assert.deepEqual(ids(K.notesDue()), ['n2']);
  await put('n2', { done: '2026-05-25' });
  assert.deepEqual(ids(K.notesDue()), []); assert.deepEqual(ids(K.notes('c1')), ['n1']); assert.deepEqual(ids(K.notesDone('c1')), ['n2']);
});
test('οι σημειώσεις φαίνονται δίπλα σε σέρβις και ΚΤΕΟ, όχι σε ασφάλεια', () => {
  assert.equal(K.isVisit({ what: 'Σέρβις', km: 10000 }), true); assert.equal(K.isVisit({ what: 'ΚΤΕΟ', kind: 'period' }), true); assert.equal(K.isVisit({ what: 'Ασφάλεια', kind: 'period' }), false);
});
test('τίτλος σημείωσης: δικός της, αλλιώς βγαίνει από το κείμενο χωρίς να χάνεται τίποτα', () => {
  assert.deepEqual(K.noteParts({ title: 'Τιμόνι', text: 'βαρύ' }), { title: 'Τιμόνι', body: 'βαρύ' });
  assert.deepEqual(K.noteParts({ text: 'Έλεγχος τιμονιού (1.000 χλμ.) • Σύμπτωμα: βαρύ • Τεστ: ναι' }), { title: 'Έλεγχος τιμονιού (1.000 χλμ.)', body: '• Σύμπτωμα: βαρύ • Τεστ: ναι' });
  assert.deepEqual(K.noteParts({ text: 'Φρένα\nπίσω' }), { title: 'Φρένα', body: 'πίσω' });
  assert.deepEqual(K.noteParts({ text: 'τρίζει' }), { title: 'τρίζει', body: '' });
  const long = 'λέξη '.repeat(40).trim(); const p = K.noteParts({ text: long }); assert.equal(p.body, long); assert.ok(p.title.length <= 61);
});
test('πιέσεις λάστιχων: πάντα σε psi, το 2,3 το καταλαβαίνει ως bar', () => {
  assert.equal(K.tyres({ name: 'Κόκκινο' }), null);
  assert.deepEqual(K.tyres({ tf: 2.3, tr: 30, tfl: 2.5 }), { f: { v: '33', bar: '2,3', max: false, load: '36', top: '' }, r: { v: '30', bar: '2,1', max: false, load: '', top: '' } });
  assert.deepEqual(K.tyres({ tf: 50, tfm: 65, trm: 65 }), { f: { v: '50', bar: '3,4', max: false, load: '', top: '65' }, r: { v: '65', bar: '4,5', max: true, load: '', top: '' } });
  assert.equal(K.tyres({ tfl: 40 }).f.load, '40');
});
test('στοιχεία & ανταλλακτικά: μόνο όσα έχει το είδος', () => {
  const f = (vk) => K.specs({ vk }).map((x) => x[0]);
  assert.ok(f('bike').includes('ztube') && !f('bike').includes('zoil')); assert.ok(f().includes('zwip') && !f().includes('ztube')); for (const k of [undefined, 'moto', 'bike', 'scoot']) assert.ok(f(k).includes('zvin'));
});
test('φωτογραφίες: του οχήματος χωριστά από του προβλήματος, κύρια η πρώτη ή όποια διάλεξε', async () => {
  const store = await fresh('2026-05-20T12:00:00'); const put = (id, f) => store.put('shared', id, f);
  await put('c1', { type: 'car', name: 'Μπλε', vk: 'scoot' }); assert.equal(K.cover(K.car('c1')), null);
  await put('p1', { type: 'cph', car: 'c1', file: 'a.jpg', at: 1 }); await put('p2', { type: 'cph', car: 'c1', file: 'b.jpg', at: 2 }); await put('p3', { type: 'cph', car: 'c1', note: 'n1', file: 'c.jpg', at: 3 });
  assert.deepEqual(ids(K.photos('c1')), ['p2', 'p1']); assert.deepEqual(ids(K.photos('c1', 'n1')), ['p3']);
  assert.equal(K.cover(K.car('c1')).id, 'p1'); await put('c1', { photo: 'p2' }); assert.equal(K.cover(K.car('c1')).id, 'p2');
});
test('έξοδο δίτροχου: από το κείμενο βρίσκει ποδήλατο ή πατίνι, με δύο ίδια ρωτάει', async () => {
  const store = await fresh('2026-05-20T12:00:00'); const put = (id, f) => store.put('shared', id, f);
  await put('b1', { type: 'car', name: 'Μπλε', vk: 'bike' }); await put('s1', { type: 'car', name: 'Γκρι', vk: 'scoot' });
  assert.equal(K.carFromText('Λάστιχο ποδηλάτου', 'Δίτροχα'), 'b1'); assert.equal(K.carFromText('Φρένα πατίνι', 'Δίτροχα'), 's1'); assert.equal(K.carFromText('Σαμπρέλα', 'Δίτροχα'), null);
  await put('b2', { type: 'car', name: 'Άσπρο', vk: 'bike' }); assert.equal(K.carFromText('Λάστιχο ποδηλάτου', 'Δίτροχα'), null);
});
