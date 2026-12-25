import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';

const WX = await import('../src/weather.js');
const P = { name: 'Δοκιμή', lat: 10, lon: 20 };
const ans = (code, over = {}) => ({ current: { temperature_2m: 11.4, weather_code: code, is_day: 1 }, daily: { time: ['2026-05-20', '2026-05-21'], temperature_2m_max: [14.6, 21.2], precipitation_probability_max: [80, 0], weather_code: [61, 0] }, ...over });
const put = (code, at = Date.now(), p = P) => localStorage.setItem('weather', JSON.stringify(WX.pack(ans(code), at, p)));

test('κωδικοί: βροχή, χιόνι, στεγνά', () => {
  for (const c of [51, 57, 61, 65, 67, 80, 82, 95, 99]) assert.equal(WX.wet(c), 'rain', c);
  for (const c of [71, 75, 77, 85, 86]) assert.equal(WX.wet(c), 'snow', c);
  for (const c of [0, 1, 2, 3, 45, 48]) assert.equal(WX.wet(c), '', c);
});
test('μέγιστη της ημέρας· το «τώρα» και το φόντο μόνο με πρόσφατη μέτρηση', async () => {
  await fresh('2026-05-20T12:00:00'); assert.equal(WX.now(), null);
  await WX.setPlace(P); put(61);
  assert.deepEqual(WX.now(), { max: 15, t: 11, pop: 80, icon: '🌧️', wet: 'rain' });
  goTo('2026-05-20T15:00:00'); assert.equal(WX.now().max, 15); assert.equal(WX.now().t, null); assert.equal(WX.now().wet, '');
  goTo('2026-05-21T08:00:00'); assert.equal(WX.now().max, 21);
  goTo('2026-05-22T08:00:00'); assert.equal(WX.now(), null);
});
test('άλλη περιοχή ή «Χωρίς καιρό»: δεν δείχνει τον παλιό', async () => {
  await fresh('2026-05-20T12:00:00'); await WX.setPlace(P); put(0); assert.equal(WX.now().wet, '');
  await WX.setPlace({ ...P, lat: 11 }); assert.equal(WX.now(), null);
  await WX.setPlace({ off: 1 }); assert.equal(WX.now(), null); assert.equal(WX.place().off, 1);
  await WX.setPlace(P); assert.equal(WX.now().max, 15);
});
