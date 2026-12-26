// Γιορτές και γενέθλια μαθητών και γονιών. Τα ονόματα εδώ είναι επινοημένα παραδείγματα.
import { fresh } from './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const N = await import('../src/namedays.js');
const L = await import('../src/lessons.js');
const days = (full, t) => N.about({ full }, t).days;
const par = (phpn, full = 'Ιάσονας Δοκιμής', phpv) => N.parentKeys(phpn, phpv, { full });

test('σταθερές γιορτές: πλήρες όνομα, υποκοριστικό, χωρίς τόνους, greeklish', () => {
  for (const n of ['Δημήτρης Τάδε', 'Δημήτριος', 'δημητρης', 'ΔΗΜΗΤΡΗΣ ΤΑΔΕ', 'Dimitris Tade']) assert.deepEqual(days(n, '2026-10-20'), ['2026-10-26'], n);
  assert.deepEqual(days('Στέφανος', '2026-12-28'), ['2027-12-27']);      // πέρασε: του χρόνου
  assert.deepEqual(days('Ηλιάνα', '2027-01-01'), ['2027-07-20']); assert.deepEqual(days('Ιλιάνα', '2027-01-01'), ['2027-03-09']);
  assert.deepEqual(days('Έφη', '2027-01-01'), []); assert.deepEqual(days('', '2027-01-01'), []);
});
test('κινητές: Πάσχα 12/4/2026, 2/5/2027, 16/4/2028', () => {
  assert.deepEqual(['2026-01-01', '2027-01-01', '2028-01-01'].map((t) => days('Γιώργος', t)[0]), ['2026-04-23', '2027-05-03', '2028-04-23']);
  assert.deepEqual(['2026-01-01', '2027-01-01'].map((t) => days('Μάρκος', t)[0]), ['2026-04-25', '2027-05-04']);
  assert.equal(days('Ζωή', '2027-01-01')[0], '2027-05-07'); assert.equal(days('Δάφνη', '2027-01-01')[0], '2027-04-25'); assert.equal(days('Θοδωρής', '2027-03-01')[1], '2027-03-20');
  assert.equal(days('Ιωσήφ', '2026-12-26')[0], '2026-12-27'); assert.equal(days('Ιωσήφ', '2033-12-01')[0], '2033-12-26'); assert.equal(days('Δανάη', '2026-12-01')[0], '2026-12-13');
});
test('διπλό όνομα ναι, επώνυμο όχι', () => {
  assert.deepEqual(days('Άννα-Μαρία', '2027-01-01').sort(), days('Άννα Μαρία Τάδε', '2027-01-01').sort()); assert.equal(days('Άννα-Μαρία', '2027-01-01').length, 4);
  assert.deepEqual(days('Πέτρος Σάββας', '2027-01-01'), ['2027-06-29']);
});
test('γονιός από ελεύθερο κείμενο', () => {
  for (const n of ['Μαμά Ελένη', 'Ελένη Τάδε μαμά', 'Ελένη μαμά Ιάσονα', 'κα Ελένη', 'Ιάσονας μαμά Ελένη']) assert.deepEqual(par(n), ['21/5'], n);
  for (const n of ['Μαμά Ιάσονα', 'Μαμά Ιάσονας', 'Μπαμπάς Μαρίας', 'Μαμά', '']) assert.deepEqual(par(n), [], n);
  assert.deepEqual(par('Μπαμπάς Ιάσονα', undefined, 'κύριε Νίκο'), ['6/12']); assert.deepEqual(par('', undefined, 'κύριε Αλέξανδρε'), ['30/8']);
});
test('γενέθλια: τι δέχεται η φόρμα', async () => {
  await fresh('2026-12-26T12:00:00');
  for (const v of ['15/3/2012', '15.3.12', '15 03 2012', '15032012', '15,3,2012']) assert.equal(N.bdayParse(v), '2012-03-15', v);
  assert.equal(N.bdayParse('15/3'), '--03-15'); assert.equal(N.bdayParse('29/2'), '--02-29'); assert.equal(N.bdayParse(' '), '');
  for (const v of ['31/2/2012', '15/13', '29/2/2011', '1/1/2030', 'Μάρτιο', '5']) assert.equal(N.bdayParse(v), null, v);
  for (const v of ['15/3/2012', '15/3']) assert.equal(N.bdayTxt(N.bdayParse(v)), v);
  assert.equal(N.bdayTxt('1604-03-15'), '15/3'); assert.equal(N.bdayTxt(null), '');
  assert.deepEqual(N.about({ full: 'Χ', bday: '2012-02-29' }, '2026-12-26').bday, { txt: '29/2/2012', on: '2027-02-28', age: 15 });
});
test('Αρχική: σήμερα και 3 μέρες μπροστά, μόνο ενεργοί, κοινός γονιός μία φορά', async () => {
  const store = await fresh('2026-12-26T12:00:00'); const st = (id, f) => store.put(L.LSP, id, { type: 'student', start: '2026-12-01', price: 20, dur: 1, name: f.full.split(' ')[0], ...f });
  await st('a', { full: 'Στέφανος Άλφα', bday: '2012-12-26', phpn: 'Μαμά Στεφανία', php: '6900000000' });
  await st('b', { full: 'Ορέστης Άλφα', bday: '--12-29', phpn: 'Μαμά Στεφανία', php: '6900000000', php2n: 'Μανώλης' });
  await st('c', { full: 'Στεφανία Βήτα', end: '2026-10-01', bday: '2010-12-26' });
  await st('d', { full: 'Ελένη Γάμα', bday: '2010-12-30' });
  assert.deepEqual(N.coming().map((x) => [x.d.slice(5), x.k, x.who, x.age ?? x.kids ?? 0]), [
    ['12-26', 'bday', 'Στέφανος', 14], ['12-26', 'par', 'Μανώλης', ['Ορέστης']],
    ['12-27', 'name', 'Στέφανος', 0], ['12-27', 'par', 'Μαμά Στεφανία', ['Ορέστης', 'Στέφανος']],
    ['12-29', 'bday', 'Ορέστης', 0]]);
});
