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
