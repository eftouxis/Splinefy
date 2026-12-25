// Δεδομένα: ό,τι γράφουν δύο συσκευές μαζί, διαγραφή και ξαναγράψιμο, εισαγωγή αρχείου
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';

const get = (s, id, sp = 'shared') => { const r = s.anyRecord(sp, id); return r && !r._x ? r : null; };
/** αλλαγή που έρχεται από άλλη συσκευή, n χιλιοστά μετά την ώρα του τεστ */
const other = (s, n, op) => ({ i: `${(Date.now() + n).toString(36).padStart(9, '0')}.000.other`, u: 'Δανάη', ...op });

test('σβησμένη εγγραφή που ξαναγράφεται επανέρχεται καθαρή, και μετά από άνοιγμα', async () => {
  const s = await fresh();
  await s.put('shared', 'lx:1:2026-05-20', { type: 'lx', h: 1, mvTo: '2026-05-22' }); await s.del('shared', 'lx:1:2026-05-20');
  await s.put('shared', 'lx:1:2026-05-20', { h: 3 }); assert.equal(get(s, 'lx:1:2026-05-20'), null);      // απλή αλλαγή σε σβησμένη: μένει σβησμένη
  await s.put('shared', 'lx:1:2026-05-20', { type: 'lx', h: 2 }); await s.init();
  assert.equal(get(s, 'lx:1:2026-05-20').h, 2); assert.equal(get(s, 'lx:1:2026-05-20').mvTo, null);
});
test('γύροι παρτίδας από δύο συσκευές: κανένας δεν χάνεται, ίδιο αποτέλεσμα με κάθε σειρά', async () => {
  const r = (n) => ({ b: [n], w: [n] }); const out = [];
  for (const rev of [false, true]) {
    const day = rev ? '2026-05-22' : '2026-05-21', s = await fresh(`${day}T12:00:00`);      // άλλη μέρα: το ρολόι των αλλαγών δεν γυρίζει ποτέ πίσω
    await s.put('shared', 'g', { type: 'wiz', done: [r(1), r(1)] });
    const late = other(s, 5000, { r: 'g', s: { done: [r(1), r(1), r(9)] }, q: { done: { k: { 2: r(9) } } } }), fix = other(s, 4000, { r: 'g', s: { done: [r(7), r(1)] }, q: { done: { k: { 0: r(7) } } } });
    goTo(`${day}T12:00:01`); for (const n of [3, 4, 5]) await s.put('shared', 'g', { done: [...get(s, 'g').done, r(n)] });
    for (const o of rev ? [late, fix] : [fix, late]) await s.applyRemote('shared', [o]);
    await s.markSynced(await s.pendingOps('shared'), 'x'); await s.compact(1); await s.init(); out.push(get(s, 'g').done);
  }
  assert.deepEqual(out[0], [r(7), r(1), r(9), r(4), r(5)]); assert.deepEqual(out[1], out[0]);
});
test('η συμπίεση του ιστορικού κρατά όσα υπήρχαν στα αρχικά δεδομένα', async () => {
  const s = await fresh(); await s.importBase('shared', { created: 'x', records: [{ id: 'm', type: 'med', given: ['2026-01-01T10:00'] }] });
  await s.put('shared', 'm', { given: ['2026-01-01T10:00', '2026-01-02T10:00'] }); await s.markSynced(await s.pendingOps('shared'), 'x'); await s.compact(1); await s.init();
  assert.deepEqual(get(s, 'm').given, ['2026-01-01T10:00', '2026-01-02T10:00']);
});
test('εισαγωγή: δύο φορές δεν διπλογράφει, και τα σβησμένα μπαίνουν μόνο με «ναι»', async () => {
  const s = await fresh(); const ch = () => ['a', 'b'].map((id) => ({ id, set: { type: 'tx', a: 5 } }));
  await s.addFile('shared', ch()); await s.addFile('shared', ch()); assert.equal(s.records('tx').length, 2);
  await s.del('shared', 'a'); assert.equal(await s.addFile('shared', ch()), 1); assert.equal(get(s, 'a'), null);
  let asked = 0; assert.equal(await s.addFile('shared', ch(), async (n) => { asked = n; return true; }), 2); assert.equal(asked, 1); assert.equal(get(s, 'a').a, 5);
});
