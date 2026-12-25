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
test('«Εκεί που βρίσκομαι»: ακολουθεί το σημείο, και χωρίς τοποθεσία γυρίζει στην περιοχή', async () => {
  await fresh('2026-05-20T12:00:00'); WX.hereOff(); localStorage.removeItem('weather'); await WX.setPlace(P);
  let pos = [40.004, 25], urls = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { getCurrentPosition: (ok, no) => (pos ? ok({ coords: { latitude: pos[0], longitude: pos[1] } }) : no({ code: 2 })) } } });
  globalThis.fetch = async (u) => { urls.push(String(u).match(/latitude=([\d.]+)/)[1]); return { ok: true, json: async () => ans(61) }; };
  await WX.useHere(); assert.equal(await WX.load(), true); assert.deepEqual(urls, ['40']); assert.equal(WX.now().wet, 'rain'); assert.equal(WX.spotName(), 'εδώ που είσαι');
  assert.equal(await WX.load(), false);
  goTo('2026-05-20T12:16:00'); pos = [40.03, 25.01]; await WX.load(); assert.equal(urls.length, 1);      // λίγα χιλιόμετρα
  goTo('2026-05-20T12:40:00'); pos = [41, 25]; await WX.load(); assert.equal(urls.at(-1), '41'); assert.equal(WX.now().max, 15);
  goTo('2026-05-20T13:10:00'); pos = null; await WX.load(); assert.equal(urls.at(-1), '41');               // χάθηκε για λίγο: το τελευταίο σημείο
  goTo('2026-05-20T17:00:00'); await WX.load(); assert.equal(urls.at(-1), '10'); assert.equal(WX.spotName(), 'Δοκιμή'); assert.equal(WX.now().max, 15);
  goTo('2026-05-20T17:30:00'); pos = [41, 25]; await WX.load(); assert.equal(WX.spotName(), 'εδώ που είσαι'); assert.equal(urls.at(-1), '41');
  WX.hereOff(); assert.equal(WX.spotName(), 'Δοκιμή'); assert.equal(await WX.load(), true); assert.equal(urls.at(-1), '10');
});
