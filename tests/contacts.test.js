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
