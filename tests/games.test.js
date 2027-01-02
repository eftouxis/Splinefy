// Σκορ: Wizard, Phase 10, 7 Wonders Duel
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh } from './setup.js';

const W = await import('../src/wizard.js'), T = await import('../src/phase10.js'), D = await import('../src/duel.js');
const N = ['Ένα', 'Δύο', 'Τρία'];

test('Wizard: πόντοι, γύροι, κανόνας ±1, ισοπαλία', () => {
  assert.deepEqual([[0, 0], [3, 3], [2, 0], [0, 4]].map(([b, w]) => W.pts(b, w)), [20, 50, -20, -40]);
  assert.deepEqual([3, 4].map(W.maxRounds), [20, 15]);
  const g = { names: N, rounds: 2, dealer: 2, rule: 1, done: [{ b: [1, 0, 0], w: [1, 0, 0] }, { b: [0, 1, 0], w: [1, 1, 0] }] };
  assert.deepEqual(W.totals(g), [20, 50, 40]); assert.deepEqual(W.winners(g), ['Δύο']); assert.ok(W.over(g));
  assert.deepEqual(W.order(g, 0), [0, 1, 2]); assert.deepEqual(W.order(g, 1), [1, 2, 0]);
  for (const r of [0, 1, 7]) for (const i of [0, 1, 2]) { const h = { ...g, dealer: W.dealFrom(g, r, i) }; assert.equal(W.dealer(h, r), i); assert.equal(W.dealer(h, r + 1), (i + 1) % 3); }
  const x = { r: 1, b: [0, 0, 0], s: [false, false, false], k: [false, false, false] }, q = { ...g, dealer: 2 };      // στον 2ο γύρο μοιράζει ο πρώτος, λέει πρώτος ο δεύτερος
  assert.equal(W.turn(q, x), 1); assert.equal(W.banned(q, x, 0), null);
  x.s[1] = true; assert.equal(W.turn(q, x), 2); x.s[2] = true; x.b[2] = 1;                  // και το 0 είναι πρόβλεψη
  assert.equal(W.turn(q, x), 0); assert.equal(W.banned(q, x, 0), 1); assert.equal(W.banned({ ...q, rule: 0 }, x, 0), null);
  assert.equal(W.banned(q, { ...x, b: [0, 2, 1] }, 0), null);
  x.s[0] = true; assert.equal(W.turn(q, x), null); assert.equal(W.turn(q, { ...x, e: 2 }), 2);
  let y = { id: 'q', r: 1, ph: 'b', b: [0, 0, 0], w: [0, 0, 0], s: [false, false, false], k: [false, false, false] };      // αναίρεση: ένα βήμα κάθε φορά
  assert.equal(W.back(q, y), null); assert.equal(W.canUndo({ ...q, done: [] }, y), ''); assert.equal(W.canUndo({ ...q, done: [{}] }, y), 'round'); assert.equal(W.canUndo({ ...q, done: [{}] }, { ...y, re: true }), '');
  y = W.stepTo(y, (z) => { z.b[1] = 2; z.s[1] = true; }); y = W.stepTo(y, (z) => { z.b[1] = 1; }); y = W.stepTo(y, (z) => { z.ph = 'w'; });
  y = W.back(q, y); assert.deepEqual([y.ph, y.b[1]], ['b', 1]); y = W.back(q, y); assert.equal(y.b[1], 2); y = W.back(q, y); assert.deepEqual([y.s[1], y.u.length], [false, 0]);
  assert.deepEqual(W.back(q, { ...y, b: [0, 2, 1], s: [false, true, true] }).s, [false, true, false]);      // πρόχειρο χωρίς βήματα (παλιότερη έκδοση)
  const T0 = (r, b) => { const z = { id: 'q', r, ph: 'b', b, w: [0, 0, 0], s: [true, true, true], k: [false, false, false], e: null }; W.toTricks(z); return z; };      // μπάζες
  let z = T0(7, [2, 3, 4]); assert.deepEqual(z.w, [2, 3, 4]); assert.equal(W.take(z, 0, 1), false); assert.equal(W.most(z, 1), 7);      // 1+3+4 = 8 κατά τύχη: δεν κλείνει μόνο του
  assert.equal(W.take(z, 1, 5), true); assert.deepEqual(z.w, [1, 5, 2]);                     // ο τελευταίος: όσες μένουν
  z = T0(1, [1, 0, 0]); assert.equal(W.take(z, 1, 2), true); assert.deepEqual(z.w, [0, 2, 0]);
  assert.equal(W.canUndo({ ...q, rounds: 2 }, { ...z, r: 2 }), '');                          // τελείωσε: χωρίς αναίρεση
  const M = 60000, o = { at: 100 * M, rounds: 3, names: N }, rd = (...t) => t.map((x) => ({ b: [0, 0, 0], w: [0, 0, 0], ...(x ? { t: x * M } : {}) }));      // διάρκεια
  assert.deepEqual(W.played({ ...o, done: rd(110, 125, 165) }), { end: 165 * M, min: 65 });
  assert.equal(W.played({ ...o, done: rd(110, 800, 820) }).min, 30);                         // διάλειμμα: δεν μετράει
  assert.equal(W.played({ ...o, done: rd(110, 125) }), null);                                // δεν τελείωσε
  assert.equal(W.played({ ...o, done: rd(0, 0, 0) }), null);
  assert.equal(W.played({ ...o, done: rd(0, 0, 0), _t: { done: `${(190 * M).toString(36).padStart(9, '0')}.000.x` } }).min, 90);      // παλιά παρτίδα
  assert.equal(W.played({ ...o, done: rd(0, 0, 160) }).min, 60);
  assert.deepEqual(['Μαρία', 'Ελένη', 'Φρόσω', 'Άρτεμις', 'Anna', 'Νίκος', 'Αντρέας', 'Μαξ', 'Μάριο', 'Παίκτης 1'].map(W.fem), [1, 1, 1, 1, 1, 0, 0, 0, 0, 0].map(Boolean));
  const R = (b, w) => ({ b, w }), v = (...done) => W.news({ names: N, done });                // σχόλιο του γύρου, σύμβολα, τέλος
  assert.deepEqual(v(R([1, 0, 0], [1, 0, 0])), { k: 'all' }); assert.deepEqual(v(R([0, 1, 1], [1, 0, 0])), { k: 'none' });
  assert.deepEqual(v(R([1, 0, 1], [1, 0, 0]), R([0, 2, 1], [0, 2, 0])), { k: 'lead', i: 1 });
  const L = { names: N, done: [R([1, 0, 1], [1, 0, 0]), R([2, 0, 1], [2, 0, 0]), R([3, 1, 0], [3, 0, 0])] };
  assert.deepEqual(W.news(L), { k: 'run', i: 0, n: 3 }); assert.deepEqual(W.marks(L), [1, 0, -1]); assert.deepEqual(W.places(L), [1, 2, 3]);
  assert.deepEqual(W.marks({ names: N, done: [] }), [0, 0, 0]);
  assert.deepEqual(W.facts(L), { hits: { n: 3, who: [0] }, run: { n: 3, who: [0] }, worst: { p: -10, i: 2, r: 0 } });
  const p = W.shift([0, 1, 2], 0, 2), h = { ...g, rounds: 5, ...W.reorder(g, p) };      // ο πρώτος πάει τελευταίος
  assert.deepEqual(p, [1, 2, 0]); assert.deepEqual(h.names, ['Δύο', 'Τρία', 'Ένα']); assert.deepEqual(W.totals(h), [50, 40, 20]);
  assert.equal(h.names[W.dealer(h, 2)], g.names[W.dealer(g, 2)]);
  assert.ok(W.clash(g, [1, 1, 0], 2)); assert.ok(!W.clash({ ...g, rule: 0 }, [1, 1, 0], 2));
});
test('Phase 10: τελειώνει στην πρώτη Φάση 10, λιγότεροι πόντοι κερδίζουν', () => {
  const r = (f, p) => ({ o: 0, f, p }); const ten = Array.from({ length: 9 }, () => r([true, true, false], [0, 10, 50]));
  const g = { names: N, dealer: 0, tb: null, done: ten }; assert.equal(T.winner(g), null); assert.deepEqual(T.phases(g), [9, 9, 0]);
  const e = { ...g, done: [...ten, r([true, true, false], [0, 5, 25]), r([true, true, true], [90, 0, 0])] };
  assert.equal(T.endAt(e), 9); assert.deepEqual(T.totals(e), [0, 95, 475]); assert.equal(T.winner(e), 0); assert.deepEqual(T.rank(e), [0, 1, 2]);
  const tie = { ...g, done: Array.from({ length: 10 }, () => r([true, true, false], [0, 0, 5])) }; assert.equal(T.winner(tie), null); assert.equal(T.winner({ ...tie, tb: 1 }), 1); assert.equal(T.winner({ ...tie, tb: 2 }), null);
});
test('Phase 10: έλεγχος πόντων πριν γραφτεί ο γύρος', () => {
  assert.equal(T.missing({ o: 0, p: [0, 5, 25] }), ''); assert.ok(T.missing({ o: null, p: [0, 5, 5] })); assert.ok(T.missing({ o: 0, p: [0, 7, 5] })); assert.ok(T.missing({ o: 0, p: [0, 0, 5] }));
});
test('7 Wonders Duel: νομίσματα ανά 3, στρατός, ισοπαλία στα μπλε', async () => {
  const s = await fresh(); const g = { names: ['Ένα', 'Δύο'], how: 'pts', win: -1, mil: -5, v: { blue: [10, 6], gold: [8, 2] } };
  assert.deepEqual([D.total(g, 0), D.total(g, 1)], [12, 11]); assert.equal(D.winner(g), 0);
  const t = { ...g, mil: 0, v: { blue: [5, 6], green: [1, 0] } }; assert.equal(D.winner(t), 1); assert.ok(D.byBlue(t));
  assert.equal(D.winner({ ...t, v: { blue: [5, 5] } }), -1); assert.equal(D.winner({ ...g, how: 'sci', win: 1 }), 1);
  await s.put('shared', 'd1', { type: 'duel', at: 1, ...g }); await s.put('shared', 'd2', { type: 'duel', at: 2, ...g, names: ['Δύο', 'Ένα'] });
  assert.deepEqual(D.tally()[0].w, [1, 1]);
});
