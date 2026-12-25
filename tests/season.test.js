// Εποχικός στολισμός: πότε μπαίνει και πότε φεύγει (το Πάσχα είναι το ορθόδοξο και αλλάζει κάθε χρόνο)
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { season } = await import('../src/season.js');
const edges = (name, from, to, before, after) => { for (const [d, x] of [[before, ''], [from, name], [to, name], [after, '']]) assert.equal(season(d), x, d); };

test('Χριστούγεννα: 1/12 έως και Φώτα', () => { edges('xmas', '2026-12-01', '2027-01-06', '2026-11-30', '2027-01-07'); assert.equal(season('2026-12-31'), 'xmas'); assert.equal(season('2027-01-01'), 'xmas'); });
test('Πάσχα: Σάββατο του Λαζάρου έως Κυριακή του Θωμά', () => {
  edges('easter', '2027-04-24', '2027-05-09', '2027-04-23', '2027-05-10');      // Πάσχα 2/5/2027
  edges('easter', '2028-04-08', '2028-04-23', '2028-04-07', '2028-04-24');      // Πάσχα 16/4/2028
});
test('καλοκαίρι: Ιούνιος έως Αύγουστος', () => edges('summer', '2027-06-01', '2027-08-31', '2027-05-31', '2027-09-01'));
