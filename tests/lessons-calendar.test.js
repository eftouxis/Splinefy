// Μαθήματα ↔ Google Calendar: ό,τι αλλάζει στην εφαρμογή γράφεται στο ημερολόγιο, και ο έλεγχος δεν το γυρίζει πίσω.
// Ένα ψεύτικο script κρατάει τα γεγονότα στη μνήμη. Επινοημένα ονόματα και ποσά.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';

const [L, G] = await Promise.all([import('../src/lessons.js'), import('../src/gcal.js')]); const SP = L.LSP;
let EV = [], n = 0, down = false, writes = [];
const iso = (d, hm) => new Date(`${d}T${hm}:00`).toISOString();
const add = (d, a, b, s = 'Μυρτώ', id = `e${++n}`) => { EV.push({ i: id, s, l: '', n: '', ad: 0, a: iso(d, a), b: iso(d, b), r: 0, col: '' }); };
const show = () => EV.map((e) => { const a = new Date(e.a), b = new Date(e.b); const p = (x) => String(x).padStart(2, '0'); return `${a.getFullYear()}-${p(a.getMonth() + 1)}-${p(a.getDate())} ${p(a.getHours())}:${p(a.getMinutes())}-${p(b.getHours())}:${p(b.getMinutes())} ${e.s}`; }).sort();
globalThis.fetch = async (url, o) => {
  if (down) throw new TypeError('Failed to fetch'); const ok = (j) => ({ ok: true, text: async () => JSON.stringify(j) });
  if (!o?.body) { const q = new URL(url).searchParams;
    if (q.get('op') === 'cals') return ok({ cals: [{ id: 'c1', name: 'Εργασία', col: '#000', own: 1, def: 1, hid: 0 }] });
    const list = EV.filter((e) => e.a >= iso(q.get('from'), '00:00') && e.a <= iso(q.get('to'), '23:59')); return ok({ ev: q.get('op') === 'ev' ? list.map((e) => ({ ...e, c: 0 })) : list }); }
  const { op, o: x } = JSON.parse(o.body); writes.push(op);
  if (op === 'save') { const e = { i: `e${++n}`, s: x.s, l: x.l, n: x.n, ad: 0, a: x.na, b: x.nb, r: 0, col: '' }; EV.push(e); return ok({ ok: 1, e }); }
  const e = EV.find((y) => y.i === x.id && y.a === x.a); if (!e) return ok({ err: 'notfound' });
  if (op === 'move') { e.a = x.na; e.b = x.nb; } else if (op === 'title') e.s = x.s; else return ok({ err: 'op' });
  return ok({ ok: 1, e });
};
const WED = ['2026-05-06', '2026-05-13', '2026-05-20', '2026-05-27', '2026-06-03', '2026-06-10'];
const setup = async (f = {}, now = '2026-05-20T21:30:00') => {
  const s = await fresh(now); EV = []; writes = []; down = false; for (const d of WED) add(d, '17:00', '18:00');
  await s.put(SP, 's1', { type: 'student', name: 'Μυρτώ', full: 'Μυρτώ Δοκιμή', price: 20, dur: 1, start: '2026-05-01', pay: 'lesson', ...f });
  await s.put(SP, 'k1', { type: 'sched', stu: 's1', wd: 3, time: '17:00–18:00', h: 1, from: '2026-05-01', to: '2026-06-15' });
  await s.put(SP, 'remind', { type: 'pref', url: 'https://script.google.com/macros/s/x/exec', key: 'k' }); await G.setPref({ from: '2026-05-01', cal: 'Εργασία' }); return s;
};
const lx = (s, d, h, time = null) => G.track('s1', () => s.put(SP, `lx:s1:${d}`, { type: 'lx', stu: 's1', d, h, time }));
const later = () => goTo(Date.now() + 5 * 60000);                 // μετά τα 3΄ που το ημερολόγιο μπορεί να δίνει παλιά
const check = async () => { const l = await G.check(); for (const x of l) await G.apply(x); return l.length; };
const at = (d) => L.lessons({ stu: 's1', from: d, to: d })[0];

test('«Δεν έγινε» και αλλαγή διάρκειας γράφονται στο ημερολόγιο και μένουν', async () => {
  const s = await setup(); assert.equal(await check(), 0);
  await lx(s, '2026-05-20', 0); await lx(s, '2026-05-27', 1.5, '18:00–19:30'); assert.equal(await G.push(), 2);
  assert.ok(show().includes('2026-05-20 17:00-18:00 ❌ Μυρτώ')); assert.ok(show().includes('2026-05-27 18:00-19:30 Μυρτώ')); assert.equal(EV.length, 6);
  later(); assert.equal(await check(), 0); assert.equal(L.balance('s1'), 40); assert.equal(at('2026-05-27').h, 1.5);
  await G.track(null, () => s.del(SP, 'lx:s1:2026-05-20')); await G.push(); assert.ok(show().includes('2026-05-20 17:00-18:00 Μυρτώ'));      // όπως το πρόγραμμα
  later(); assert.equal(await check(), 0); assert.equal(L.balance('s1'), 60);
});
test('χωρίς ίντερνετ: ο έλεγχος δεν γυρίζει πίσω την αλλαγή, γράφεται αργότερα', async () => {
  const s = await setup(); await lx(s, '2026-05-20', 0); down = true; await assert.rejects(G.push()); down = false;
  assert.equal(await check(), 0); assert.equal(at('2026-05-20'), undefined); assert.equal(await G.push(), 1); assert.equal(await G.push(), 0);
});
test('μεταφορά = το ίδιο γεγονός σε άλλη μέρα, και πίσω', async () => {
  const s = await setup(); const mv = () => s.batch(async () => { await s.put(SP, 'lx:s1:2026-05-27', { type: 'lx', stu: 's1', d: '2026-05-27', h: 0, time: null, mvTo: '2026-05-29' }); await s.put(SP, 'lx:s1:2026-05-29', { type: 'lx', stu: 's1', d: '2026-05-29', h: 1, time: '16:00–17:00', mv: '2026-05-27' }); });
  await G.track('s1', mv); await G.push(); assert.deepEqual(writes, ['move']); assert.ok(show().includes('2026-05-29 16:00-17:00 Μυρτώ')); later(); assert.equal(await check(), 0);
  await G.track('s1', async () => { await s.del(SP, 'lx:s1:2026-05-27'); await s.del(SP, 'lx:s1:2026-05-29'); }); await G.push(); assert.ok(show().includes('2026-05-27 17:00-18:00 Μυρτώ')); assert.equal(EV.length, 6);
});
test('νέο μάθημα: νέο γεγονός· άλλη μέρα στο πρόγραμμα: μετακινούνται όλα', async () => {
  const s = await setup(); await lx(s, '2026-05-22', 1, '19:00–20:00'); await G.push(); assert.ok(show().includes('2026-05-22 19:00-20:00 Μυρτώ')); later(); assert.equal(await check(), 0);
  writes = []; await G.track('s1', async () => { await s.put(SP, 'k1', { to: '2026-05-26' }); await s.put(SP, 'k2', { type: 'sched', stu: 's1', wd: 4, time: '18:00–19:00', h: 1, from: '2026-05-27', to: '2026-06-15' }); });
  await G.push(); assert.deepEqual(writes, ['move', 'move', 'move']); assert.ok(show().includes('2026-06-11 18:00-19:00 Μυρτώ')); later(); assert.equal(await check(), 0);
});
test('μάθημα πάνω από έναν μήνα μπροστά που δεν υπάρχει εκεί: γράφεται όταν πλησιάσει', async () => {
  const s = await setup({}, '2026-05-06T21:00:00'); await lx(s, '2026-06-12', 1, '19:00–20:00'); assert.equal(await G.push(), 0); assert.equal(EV.length, 6);
  goTo('2026-05-14T10:00:00'); assert.equal(await G.push(), 1); assert.ok(show().includes('2026-06-12 19:00-20:00 Μυρτώ')); assert.equal(await G.push(), 0);
});
test('μαθητής που δεν γράφεται στο ημερολόγιο: ούτε γράφεται, ούτε ακυρώνεται', async () => {
  const s = await setup(); EV = []; await lx(s, '2026-05-22', 1, '19:00–20:00'); assert.equal(await G.push(), 0); assert.equal(EV.length, 0); later(); assert.equal(await check(), 0); assert.ok(at('2026-05-27'));
});
test('αλλαγή στο ημερολόγιο συνεχίζει να περνάει στην εφαρμογή, χωρίς να γυρίζει πίσω', async () => {
  await setup({}, '2026-05-20T22:30:00'); EV[3].a = iso('2026-05-27', '15:00'); EV[3].b = iso('2026-05-27', '17:00'); assert.equal(await check(), 1); assert.equal(at('2026-05-27').h, 2); assert.equal(await G.push(), 0); assert.equal(writes.length, 0);
});
test('δύο μαθήματα την ίδια μέρα μετράνε και τα δύο', async () => {
  await setup(); add('2026-05-20', '19:00', '20:00'); assert.equal(await check(), 1); assert.equal(await check(), 0);
  assert.equal(at('2026-05-20').h, 2); assert.equal(at('2026-05-20').time, '17:00–18:00 · 19:00–20:00'); assert.equal(L.balance('s1'), 80); assert.equal(L.endAt(at('2026-05-20')), new Date('2026-05-20T20:00').getTime());
});
test('δύο με διάρκεια 1:20: ακριβώς διπλή τιμή', async () => {
  const s = await setup({ price: 40, dur: 4 / 3 }); EV = []; await s.put(SP, 'k1', { h: 4 / 3, time: '17:00–18:20', from: '2026-05-20' }); for (const d of WED.slice(2)) add(d, '17:00', '18:20'); add('2026-05-20', '19:00', '20:20');
  await check(); assert.equal(L.balance('s1'), 80);
});
test('λάθος όνομα στο ημερολόγιο: φαίνεται, και το μάθημα δεν ακυρώνεται', async () => {
  await setup(); EV[2].s = 'Μυρτο'; EV.push({ ...EV[2], s: 'Μρυτώ', i: 'z' }, { ...EV[2], s: 'Γυμναστήριο', i: 'y' }); assert.equal(await check(), 0); assert.deepEqual(G.near.map((x) => x.t).sort(), ['Μρυτώ', 'Μυρτο'].sort());
  assert.equal(L.balance('s1'), 60); await G.dropNear('Μρυτώ'); await G.check(); assert.equal(G.near.length, 1);
});
test('«Όχι ακόμα»: ξαναρωτάει σε 3 μέρες', async () => {
  const s = await setup({ pay: 'lesson' }, '2026-05-28T10:00:00'); const c = L.toConfirm(); assert.equal(c.length, 1);
  for (const k of c[0].ks) await s.put(SP, `la:${k}`, { type: 'lack', k, ans: 'later', at: '2026-05-28' }); assert.equal(L.toConfirm().length, 0);
  goTo('2026-05-30T10:00:00'); assert.equal(L.toConfirm().length, 0); goTo('2026-05-31T10:00:00'); assert.equal(L.toConfirm().length, 1);
});
test('μήνυμα αλλαγής: όχι αφού αρχίσει το μάθημα', async () => {
  const s = await setup({ ph: '1' }, '2026-05-20T15:00:00'); await s.put(SP, 'lx:s1:2026-05-20', { type: 'lx', stu: 's1', d: '2026-05-20', h: 1, time: '16:00–17:00' });
  assert.ok(L.toMessage().some((x) => x.kind === 'change')); goTo('2026-05-20T16:01:00'); assert.ok(!L.toMessage().some((x) => x.kind === 'change'));
});
test('νέα χρονιά: το πρόγραμμα βγαίνει έτοιμο από τα μαθήματα του ημερολογίου', async () => {
  const s = await setup({ price: 40, dur: 4 / 3 }, '2026-09-02T10:00:00'); EV = [];
  for (const d of ['2026-09-01', '2026-09-08', '2026-09-22', '2026-09-29']) add(d, '17:00', '18:20');            // Τρίτες, λείπει η 15/9
  for (const d of ['2026-09-03', '2026-09-17', '2026-10-01']) add(d, '19:00', '20:20');                             // κάθε δεύτερη Πέμπτη: όχι πρόγραμμα
  await check(); const p = L.planFromLessons(); assert.equal(p.length, 1);
  assert.deepEqual([p[0].wd, p[0].time, p[0].h, p[0].from, p[0].to], [2, '17:00–18:20', 4 / 3, '2026-09-01', '2027-06-15']);
  const { n: _, ...x } = p[0]; await s.put(SP, 'k9', { type: 'sched', ...x }); assert.equal(L.planFromLessons().length, 0);
  await check(); assert.equal(at('2026-09-15'), undefined); assert.equal(writes.length, 0); assert.ok(at('2026-09-22').sched); assert.ok(at('2026-11-24'));      // η εβδομάδα που λείπει ακυρώνεται, στο ημερολόγιο δεν γράφεται τίποτα
});
test('πρόγραμμα από το ημερολόγιο: όχι σε όποιον έχει ήδη, ούτε το καλοκαίρι', async () => {
  await setup(); assert.equal(L.planFromLessons().length, 0);
  await setup({}, '2026-07-01T10:00:00'); EV = []; for (const d of ['2026-07-01', '2026-07-08', '2026-07-15', '2026-07-22']) add(d, '17:00', '18:00'); await check(); assert.ok(at('2026-07-08')); assert.equal(L.planFromLessons().length, 0);
});

// ---- επαναλαμβανόμενο συμβάν = πρόγραμμα ----
const rep = (from, n, a, b, s = 'Μυρτώ', id = 'r1') => { for (let i = 0; i < n; i++) { const d = new Date(`${from}T12:00`); d.setDate(d.getDate() + 7 * i); add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, a, b, s, id); EV[EV.length - 1].r = 1; } };
const ev = (d) => EV.find((e) => new Date(e.a).toDateString() === new Date(`${d}T12:00`).toDateString());
const sl = () => L.slots('s1').map((s) => `${s.wd} ${s.time} ${s.from}..${s.to}`).sort();
const run = async () => { const p = await G.syncPlan(); await check(); return p.map((x) => x.kind); };
const start = async (now, slot) => { const s = await setup({}, now); EV = []; if (slot) await s.put(SP, 'k1', slot); else await s.del(SP, 'k1'); return s; };
const TUE = { wd: 2, time: '17:00–18:00', h: 1, from: '2026-09-01', to: '2027-06-15' };

test('επαναλαμβανόμενο → νέο πρόγραμμα από σήμερα, μία φορά, χωρίς να γραφτεί τίποτα στο ημερολόγιο', async () => {
  await start('2027-01-11T10:00:00'); rep('2026-12-08', 26, '17:00', '18:00'); await check(); const b = L.balance('s1');
  assert.deepEqual(await run(), ['new']); assert.deepEqual(sl(), ['2 17:00–18:00 2027-01-12..2027-06-15']); assert.ok(at('2027-02-02').sched); assert.ok(!at('2027-02-02').ov);
  assert.equal(L.balance('s1'), b); assert.deepEqual(await run(), []); assert.equal(await check(), 0); assert.equal(writes.length, 0);
});
test('μία μέρα με άλλη ώρα δεν αλλάζει το πρόγραμμα· αλλαγή όλων από μια μέρα το αλλάζει από εκεί', async () => {
  await start('2027-01-11T10:00:00', TUE); rep('2026-12-08', 26, '17:00', '18:00'); ev('2027-01-19').a = iso('2027-01-19', '18:00'); ev('2027-01-19').b = iso('2027-01-19', '19:00');
  assert.deepEqual(await run(), []); assert.equal(at('2027-01-19').time, '18:00–19:00');
  for (const e of EV) if (e.a > iso('2027-02-01', '00:00')) { e.b = e.b.replace(/T.*/, 'T17:30:00.000Z'); e.a = e.a.replace(/T.*/, 'T16:00:00.000Z'); }
  assert.deepEqual(await run(), ['change']); assert.deepEqual(sl().slice(0, 2).map((x) => x.slice(2)), ['17:00–18:00 2026-09-01..2027-02-01', '18:00–19:30 2027-02-02..2027-06-15']);
  assert.equal(at('2027-02-02').h, 1.5); assert.deepEqual(await run(), []); assert.equal(writes.length, 0);
});
test('άλλη μέρα της εβδομάδας: η παλιά σταματάει, η νέα μπαίνει, τα παλιά μαθήματα και το υπόλοιπο μένουν', async () => {
  await start('2027-01-25T10:00:00', TUE); rep('2026-12-29', 5, '17:00', '18:00'); rep('2027-02-04', 17, '19:00', '20:00', 'Μυρτώ', 'r2'); await check(); const b = L.balance('s1');
  assert.deepEqual((await run()).sort(), ['new', 'stop']); assert.deepEqual(sl(), ['2 17:00–18:00 2026-09-01..2027-01-26', '4 19:00–20:00 2027-02-04..2027-06-15']);
  assert.equal(L.balance('s1'), b); assert.equal(at('2027-02-09'), undefined); assert.ok(!at('2027-02-04').mv); assert.deepEqual(await run(), []);
});
test('κάθε τρίτη εβδομάδα, μεμονωμένα συμβάντα ή κενό ημερολόγιο: το πρόγραμμα δεν αλλάζει', async () => {
  await start('2027-01-11T10:00:00');
  for (const d of ['2027-01-12', '2027-02-02', '2027-02-23', '2027-03-16']) rep(d, 1, '17:00', '18:00'); assert.deepEqual(await run(), []); assert.equal(sl().length, 0);
  await start('2027-01-11T10:00:00'); for (const d of ['2027-01-12', '2027-01-19', '2027-01-26', '2027-02-02']) add(d, '17:00', '18:00'); assert.deepEqual(await run(), []);
  await start('2027-01-11T10:00:00', TUE); assert.deepEqual(await run(), []); assert.equal(sl().length, 1);
});
test('διακοπές και «ΑΚΥΡΩΘΗΚΕ:» δεν σταματάνε το πρόγραμμα', async () => {
  await start('2026-12-18T10:00:00', TUE); rep('2026-12-01', 26, '17:00', '18:00'); EV = EV.filter((e) => !(e.a > iso('2026-12-23', '00:00') && e.a < iso('2027-01-08', '00:00'))); ev('2027-01-12').s = 'ΑΚΥΡΩΘΗΚΕ: Μυρτώ';
  assert.deepEqual(await run(), []); assert.equal(at('2027-01-12'), undefined); assert.ok(at('2027-01-19'));
});
test('δική σου αλλαγή που δεν γράφτηκε ακόμα: το πρόγραμμα περιμένει', async () => {
  const s = await start('2027-01-11T10:00:00', TUE); rep('2026-12-08', 26, '17:00', '18:00'); await G.track('s1', () => s.put(SP, 'k1', { time: '19:00–20:00' }));
  assert.deepEqual(await G.syncPlan(), []); await G.push(); later(); assert.deepEqual(await run(), []); assert.ok(sl()[0].includes('19:00–20:00'));
});
test('το ίδιο πρόγραμμα από δύο συσκευές: ένα μάθημα, και μένει ένα', async () => {
  const s = await start('2027-01-11T11:00:00', TUE); rep('2026-12-08', 26, '17:00', '18:00'); await s.put(SP, 'sc:s1:2:2027-01-12', { type: 'sched', stu: 's1', ...TUE, from: '2027-01-12' });
  assert.equal(at('2027-01-19').h, 1); assert.deepEqual(await run(), ['change']); assert.equal(L.slots('s1').filter((x) => x.to > '2027-01-12').length, 1); assert.equal(at('2027-01-19').h, 1); assert.deepEqual(await run(), []);
});

const two = (from, n, a = '17:00', b = '18:00') => { for (let i = 0; i < n; i++) { const d = new Date(`${from}T12:00`); d.setDate(d.getDate() + 14 * i); rep(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, 1, a, b); } };
const shift = (d, to, a = '17:00', b = '18:00') => { const e = ev(d); e.a = iso(to, a); e.b = iso(to, b); };
test('κάθε δεύτερη εβδομάδα: πρόγραμμα, όχι έκτακτα, και καμία χρέωση στις ενδιάμεσες', async () => {
  await start('2027-01-11T12:00:00'); two('2027-01-12', 11); await check(); assert.equal(at('2027-01-26').sched, 0);      // πριν: έκτακτο
  assert.deepEqual(await run(), ['new']); assert.equal(L.slots('s1')[0].nw, 2); assert.ok(at('2027-01-26').sched); assert.ok(!at('2027-01-26').ov); assert.equal(at('2027-01-19'), undefined); assert.ok(at('2027-05-18')); assert.equal(at('2027-05-11'), undefined);
  assert.deepEqual(await run(), []); assert.equal(await check(), 0); assert.equal(writes.length, 0);
  goTo('2027-01-19T12:00:00'); assert.deepEqual(await run(), []); goTo('2027-03-20T12:00:00'); assert.deepEqual(await run(), []);
});
test('κάθε δεύτερη: μετακίνηση στην ενδιάμεση εβδομάδα ή σε άλλη μέρα = μεταφορά, το πρόγραμμα μένει', async () => {
  await start('2027-01-11T12:00:00'); two('2027-01-12', 11); await run(); shift('2027-01-26', '2027-02-02'); shift('2027-02-09', '2027-02-11');
  assert.deepEqual(await run(), []); assert.equal(at('2027-02-02').mv, '2027-01-26'); assert.equal(at('2027-02-11').mv, '2027-02-09'); assert.equal(at('2027-01-26'), undefined); assert.ok(at('2027-02-23').sched);
  await start('2027-01-11T12:30:00'); two('2027-01-12', 11); shift('2027-01-26', '2027-02-02'); assert.deepEqual(await run(), ['new']); assert.equal(at('2027-02-02').mv, '2027-01-26'); assert.equal(at('2027-02-02').h, 1);      // μετακινήθηκε πριν γίνει πρόγραμμα
});
test('κάθε εβδομάδα: μετακίνηση ως 7 μέρες = μεταφορά', async () => {
  await start('2027-01-11T12:00:00', TUE); rep('2026-12-08', 26, '17:00', '18:00'); shift('2027-01-19', '2027-01-21'); assert.deepEqual(await run(), []); assert.equal(at('2027-01-21').mv, '2027-01-19');
});
test('από κάθε εβδομάδα σε κάθε δεύτερη και πίσω, και σταμάτημα', async () => {
  await start('2027-01-11T12:00:00', TUE); two('2027-01-12', 11); await check(); const b = L.balance('s1'); assert.deepEqual(await run(), ['change']); assert.equal(L.balance('s1'), b); assert.equal(at('2027-01-19'), undefined); assert.ok(at('2027-01-26').sched); assert.deepEqual(await run(), []);
  EV = []; rep('2027-01-12', 20, '17:00', '18:00'); assert.deepEqual(await run(), ['change']); assert.ok(at('2027-01-19').sched); assert.deepEqual(await run(), []);
  await start('2027-01-11T13:00:00'); two('2027-01-12', 11); await run(); EV = EV.filter((e) => e.a < iso('2027-01-28', '00:00')); assert.deepEqual(await run(), ['stop']); assert.equal(L.slots('s1')[0].to, '2027-01-26');
});
test('κάθε δεύτερη: αλλαγή ώρας από μια μέρα και πέρα', async () => {
  await start('2027-01-11T12:00:00'); two('2027-01-12', 2); two('2027-02-09', 9, '18:00', '19:00'); assert.deepEqual(await run(), ['new']); await run(); assert.equal(at('2027-01-26').time, '17:00–18:00'); assert.equal(at('2027-02-23').time, '18:00–19:00'); assert.equal(at('2027-02-16'), undefined);
});
test('όλη τη χρονιά, κάθε εβδομάδα που ανοίγει: το πρόγραμμα δεν αλλάζει χωρίς λόγο (διακοπές, Πάσχα, τέλος χρονιάς)', async () => {
  for (const [n, f] of [[1, () => rep('2027-09-14', 38, '17:00', '18:00')], [2, () => two('2027-09-14', 19)]]) for (const gaps of [false, true]) {
    await start('2027-09-13T10:00:00'); f(); if (gaps) EV = EV.filter((e) => L.holidayOn(e.a.slice(0, 10))?.kind !== 'αργία'); assert.deepEqual(await run(), ['new']);
    for (let i = 1; i < 36; i++) { const d = new Date('2027-09-13T10:00:00'); d.setDate(d.getDate() + 7 * i); goTo(d); assert.deepEqual(await run(), [], `${n} ${gaps} ${d.toDateString()}`); }
    assert.equal(L.slots('s1').length, 1);
  }
});
