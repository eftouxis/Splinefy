// 🧸📅 Φύλαξη παιδιού ↔ κοινό ημερολόγιο, με ένα ψεύτικο script
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';
const S = await import('../src/sitter.js'), C = await import('../src/sitcal.js'), X = await import('../src/calendar.js'), RM = await import('../src/remind.js');

let G = [], calls = [], n = 0;
globalThis.fetch = async (url, o) => {
  let j; const at = (e) => (e.ad ? e.a : new Date(e.a).toISOString());
  if (!o?.body) { const q = new URL(url).searchParams; j = q.get('op') === 'cals' ? { cals: [{ id: 'home', name: 'Σπίτι', own: 1, def: 1 }] } : { ev: G.map((e) => ({ ...e, c: 0 })), bad: [] }; } else {
    const { op, o: x } = JSON.parse(o.body); calls.push(op); let e = x.id && G.find((y) => y.i === x.id && at(y) === x.a); if (x.id && !e) j = { err: 'notfound' };
    else if (op === 'del') { G = G.filter((y) => y !== e); j = { ok: 1 }; } else { if (!e) G.push(e = { i: `g${++n}` }); Object.assign(e, { s: x.s, l: x.l, n: x.n, ad: x.ad, a: x.na, b: x.nb }); j = { ok: 1, e }; }
  }
  return { ok: true, text: async () => JSON.stringify(j) };
};
const ISO = (t) => new Date(t).toISOString(), ev = (i, s, a, b) => ({ i, s, l: '', n: 'σημείωση', ad: 0, a: ISO(a), b: ISO(b) });
async function start(now, events = []) {
  const store = await fresh(now); G = events; calls = []; await RM.setPref({ url: 'https://script.google.com/macros/s/ABC/exec', key: 'k' }); await S.saveConf('Καλλιόπη', 8); await C.setCal('home');
  X.forget(); await X.loadCals(); await X.fetchRange('2026-05-19', '2026-06-10'); return store;
}
const visit = (store, id, d, t1, t2) => store.put('shared', id, { type: 'sv', d, t1, t2, rate: 8 });

test('φορά που έκλεισε: νέο γεγονός, μία φορά· διόρθωση ωρών: το ίδιο γεγονός', async () => {
  const store = await start('2026-05-20T21:00:00'); await visit(store, 'a', '2026-05-20', '17:00', null); await C.push(); assert.equal(G.length, 0);
  await store.put('shared', 'a', { t2: '20:30' }); await C.push(); await C.push();
  assert.equal(G.length, 1); assert.equal(G[0].s, 'Καλλιόπη'); assert.equal(G[0].b, ISO('2026-05-20T20:30')); assert.equal(calls.length, 1);
  await store.put('shared', 'a', { t2: '00:15' }); await C.push(); assert.equal(G.length, 1); assert.equal(G[0].b, ISO('2026-05-21T00:15'));
  await C.drop(S.visits()[0]); assert.equal(G.length, 0); assert.equal(C.todo().length, 1);
});
test('υπάρχει ήδη γεγονός με το όνομα: διορθώνεται αυτό και κρατάει τίτλο και σημειώσεις· τα άλλα δεν πειράζονται', async () => {
  const store = await start('2026-05-20T21:00:00', [ev('x', 'Καλλιόπη βράδυ', '2026-05-20T17:00', '2026-05-20T20:00'), ev('y', 'Οδοντίατρος', '2026-05-20T17:00', '2026-05-20T18:00'), ev('z', '❌ Καλλιόπη', '2026-05-20T18:00', '2026-05-20T19:00')]);
  const rest = JSON.stringify(G.slice(1)); await visit(store, 'a', '2026-05-20', '17:20', '20:45'); await C.push();
  assert.equal(G.length, 3); assert.equal(G[0].s, 'Καλλιόπη βράδυ'); assert.equal(G[0].n, 'σημείωση'); assert.equal(G[0].a, ISO('2026-05-20T17:20')); assert.equal(JSON.stringify(G.slice(1)), rest);
  await C.drop(S.visits()[0]); assert.equal(G.length, 3);                       // δικό του γεγονός: δεν σβήνεται
});
test('δύο φορές την ίδια μέρα: το πρωινό γεγονός δεν γίνεται βραδινό', async () => {
  const store = await start('2026-05-20T22:00:00', [ev('x', 'Καλλιόπη', '2026-05-20T09:00', '2026-05-20T11:00')]);
  await visit(store, 'a', '2026-05-20', '18:00', '21:00'); await C.push(); assert.equal(G.length, 2); assert.equal(G[0].a, ISO('2026-05-20T09:00'));
});
test('χωρίς ημερολόγιο δεν γράφει τίποτα', async () => {
  const store = await start('2026-05-20T22:00:00'); await C.setCal(''); await visit(store, 'a', '2026-05-20', '18:00', '21:00'); await C.push(); assert.equal(calls.length, 0); assert.equal(C.next(), null);
});
test('ο χρόνος ξεκινάει μόνος του από την ώρα του γεγονότος, και με το «Έφυγε» διορθώνεται η λήξη του', async () => {
  const store = await start('2026-05-21T16:50:00', [ev('x', 'Καλλιόπη', '2026-05-21T17:00', '2026-05-21T20:00')]);
  await C.auto(); assert.equal(S.openVisits().length, 0); assert.equal(C.widget().next.at, new Date('2026-05-21T17:00').getTime());
  goTo('2026-05-21T18:10:00'); await C.auto(); const v = S.openVisits()[0]; assert.equal(v.t1, '17:00'); assert.equal(S.since(v), 70); assert.equal(S.payments().length, 0); assert.deepEqual(C.widget(), {});
  await store.put('shared', v.id, { t2: '20:40' }); await C.push(); assert.equal(G.length, 1); assert.equal(G[0].b, ISO('2026-05-21T20:40')); assert.equal(G[0].a, ISO('2026-05-21T17:00'));
  await X.fetchRange('2026-05-21', '2026-05-22'); goTo('2026-05-21T20:50:00'); await C.auto(); assert.equal(S.visits().length, 1); assert.equal(C.next(), null);
});
test('«Δεν ήρθε»: δεν ξαναξεκινάει', async () => {
  const store = await start('2026-05-22T17:10:00', [ev('x', 'Καλλιόπη', '2026-05-22T17:00', '2026-05-22T20:00')]); await C.auto();
  await store.del('shared', S.openVisits()[0].id); goTo('2026-05-22T17:20:00'); await C.auto(); assert.equal(S.visits().length, 0);
});
test('το γεγονός σβήστηκε πριν ξεκινήσει, ή άλλαξε ώρα όσο μετρούσε', async () => {
  await start('2026-05-23T17:10:00', [ev('x', 'Καλλιόπη', '2026-05-23T17:00', '2026-05-23T20:00')]); G = []; await C.auto(); assert.equal(S.visits().length, 0);
  await start('2026-05-24T17:40:00', [ev('x', 'Καλλιόπη', '2026-05-24T17:00', '2026-05-24T20:00')]); await C.auto(); assert.equal(S.openVisits().length, 1);
  G[0].a = ISO('2026-05-24T17:30'); goTo('2026-05-24T17:43:00'); await C.auto(); assert.equal(S.openVisits().length, 0); await C.auto(); assert.equal(S.openVisits()[0].t1, '17:30');
});
test('πατήθηκε «Ήρθε» νωρίτερα: το γεγονός δεν ξεκινάει δεύτερη φορά', async () => {
  const store = await start('2026-05-25T16:45:00', [ev('x', 'Καλλιόπη', '2026-05-25T17:00', '2026-05-25T20:00')]); await S.arrive(); goTo('2026-05-25T17:05:00'); await C.auto(); assert.equal(S.visits().length, 1);
  await store.put('shared', S.openVisits()[0].id, { t2: '19:00' }); goTo('2026-05-25T19:01:00'); await C.auto(); assert.equal(S.visits().length, 1);
});
test('η εφαρμογή δεν άνοιξε εκείνη τη μέρα: ρωτάει, δεν γράφει μόνη της', async () => {
  await start('2026-05-26T17:00:00', [ev('x', 'Καλλιόπη', '2026-05-20T17:00', '2026-05-20T20:00')]); await C.auto(); assert.equal(S.visits().length, 0);
  assert.equal(C.missed().length, 1); await C.past(C.missed()[0]); assert.equal(S.balance(), 24); assert.equal(C.missed().length, 0);
});
test('widget: «Έφυγε» πριν ανοίξει η εφαρμογή', async () => {
  await start('2026-05-27T19:00:00', [ev('x', 'Καλλιόπη', '2026-05-27T17:00', '2026-05-27T20:00')]); const id = C.widget().next.hout.match(/out\/(.+)~/)[1];
  await C.ensure(id); assert.equal(S.openVisits()[0].t1, '17:00'); await C.ensure(id); assert.equal(S.visits().length, 1);
});
test('διαγραφή πληρωμένης φοράς: φεύγουν μαζί ώρες, έξοδο και γεγονός, και με μία «Αναίρεση» γυρίζουν', async () => {
  const store = await start('2026-05-20T21:00:00'); let g = null; store.onDeleted((x) => { g = x; });
  await visit(store, 'a', '2026-05-20', '20:00', '20:30'); await S.pay({ list: S.unpaid(), a: 5, payer: 'x' }); await C.push(); assert.equal(G.length, 1);
  const v = S.closed()[0]; await C.remove([v], S.ownPay(v)); assert.equal(S.closed().length, 0); assert.equal(S.payments().length, 0); assert.equal(S.balance(), 0); assert.equal(G.length, 0); assert.deepEqual(g.items.slice(-2).map((x) => store.anyRecord(x.sp, x.id).type), ['sv', 'tx']);
  await store.restore(store.trashOf(g)); assert.equal(S.payments().length, 1); assert.equal(S.unpaid().length, 0); assert.equal(S.balance(), 0); await C.push(); assert.equal(G.length, 1);
});
test('πληρωμή για πολλές φορές: το έξοδο μένει όσο υπάρχει άλλη φορά του', async () => {
  const store = await start('2026-05-20T21:00:00'); await visit(store, 'a', '2026-05-18', '10:00', '12:00'); await visit(store, 'b', '2026-05-19', '10:00', '13:00'); await S.pay({ list: S.unpaid(), a: 40, payer: 'x' });
  const [b, a] = S.closed(); assert.equal(S.ownPay(a), null); await C.remove([a], S.ownPay(a)); assert.equal(S.payments().length, 1); assert.equal(S.balance(), -16);
  assert.equal(S.ownPay(b).a, 40); await C.remove([b], S.ownPay(b)); assert.equal(S.payments().length, 0); assert.equal(S.balance(), 0);
});
test('σβήστηκε φορά πάνω σε δικό του γεγονός: ο χρόνος δεν ξαναξεκινάει μόνος του', async () => {
  const store = await start('2026-05-20T19:30:00', [ev('x', 'Καλλιόπη', '2026-05-20T19:00', '2026-05-20T21:00')]); await visit(store, 'a', '2026-05-20', '19:10', '19:11'); await C.push(); assert.equal(G.length, 1);
  await C.remove([S.closed()[0]]); goTo('2026-05-20T19:40:00'); await C.auto(); assert.equal(S.openVisits().length, 0); assert.equal(G.length, 1);
});
test('σβήστηκε όσο γραφόταν στο ημερολόγιο: το γεγονός δεν μένει, και ο χρόνος δεν ξαναξεκινάει', async () => {
  const store = await start('2026-05-20T18:20:00'); await visit(store, 'a', '2026-05-20', '18:14', '18:17'); await S.pay({ list: S.unpaid(), a: 0.4, payer: 'x' });
  const real = globalThis.fetch; let hit = false;
  globalThis.fetch = async (u, o) => { const r = await real(u, o); if (o?.body && JSON.parse(o.body).op === 'save' && !hit) { hit = true; const v = S.closed()[0]; await C.remove([v], S.ownPay(v)); } return r; };
  try { await C.push(); } finally { globalThis.fetch = real; }
  assert.equal(hit, true); assert.equal(S.visits().length, 0); assert.equal(G.length, 0); assert.equal(C.gone().length, 0); await C.auto(); assert.equal(S.openVisits().length, 0);
});
test('ό,τι είχε μείνει από παλιά διαγραφή καθαρίζεται μόνο του· χωρίς ίντερνετ ξαναδοκιμάζει', async () => {
  const store = await start('2026-05-20T18:20:00'); await visit(store, 'a', '2026-05-20', '18:14', '18:17'); await C.push(); assert.equal(G.length, 1);
  await store.del('shared', 'a'); await X.fetchRange('2026-05-19', '2026-06-10'); assert.equal(C.gone().length, 1); assert.equal(C.plans(0).length, 0); await C.auto(); assert.equal(S.openVisits().length, 0);
  const real = globalThis.fetch; globalThis.fetch = async () => { throw new TypeError('offline'); };
  try { await C.push(); await C.push(); } finally { globalThis.fetch = real; }
  assert.equal(G.length, 1); assert.equal(C.gone().length, 1); await C.push(); assert.equal(G.length, 0); assert.equal(C.gone().length, 0);
});
test('δοκιμή πριν από το πραγματικό γεγονός: με τη διαγραφή παίρνει πίσω τις ώρες του, και ο χρόνος ξεκινάει κανονικά', async () => {
  const store = await start('2026-06-05T15:05:00', [ev('x', 'Καλλιόπη', '2026-06-05T17:00', '2026-06-05T20:00')]); await visit(store, 'a', '2026-06-05', '15:00', '15:04'); await C.push(); assert.equal(G[0].a, ISO('2026-06-05T15:00'));
  await C.remove([S.closed()[0]]); assert.equal(G.length, 1); assert.equal(G[0].a, ISO('2026-06-05T17:00')); assert.equal(G[0].b, ISO('2026-06-05T20:00'));
  goTo('2026-06-05T17:03:00'); await C.auto(); assert.equal(S.openVisits()[0]?.t1, '17:00');
});
test('τα έξοδα από το ημερολόγιο δεν ρωτούν «ποιος πλήρωσε» για τη φύλαξη', async () => {
  const store = await start('2026-05-20T21:00:00', [ev('x', 'Καλλιόπη', '2026-05-20T17:00', '2026-05-20T20:00'), ev('y', 'Κούρεμα', '2026-05-20T17:00', '2026-05-20T18:00')]);
  const E = await import('../src/calexp.js'); await store.put('shared', 'old', { type: 'tx', kind: 'Έξοδο', d: '2026-04-01', a: 20, desc: 'Καλλιόπη', payer: 'x', for: 'Κοινό' }); await E.setCals(['home']);
  assert.deepEqual(X.inRange('2026-05-20', '2026-05-20', true).filter((e) => E.judge(e)).map((e) => e.s), ['Κούρεμα']);
});
