import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, goTo } from './setup.js';

const WX = await import('../src/weather.js');
const P = { name: 'Δοκιμή', lat: 10, lon: 20 };
const ans = (code, over = {}) => ({ current: { temperature_2m: 11.4, weather_code: code, is_day: 1 }, daily: { time: ['2026-05-20', '2026-05-21'], temperature_2m_max: [14.6, 21.2], precipitation_probability_max: [80, 0], weather_code: [61, 0] }, ...over });
const put = (code, at = Date.now(), p = P, over) => localStorage.setItem('weather7', JSON.stringify({ [WX.where(p)]: WX.pack(ans(code, over), at, p) }));

test('κωδικοί: βροχή, χιόνι, στεγνά', () => {
  for (const c of [51, 57, 61, 65, 67, 80, 82, 95, 99]) assert.equal(WX.wet(c), 'rain', c);
  for (const c of [71, 75, 77, 85, 86]) assert.equal(WX.wet(c), 'snow', c);
  for (const c of [0, 1, 2, 3, 45, 48]) assert.equal(WX.wet(c), '', c);
});
test('μέγιστη της ημέρας· το «τώρα» και το φόντο μόνο με πρόσφατη μέτρηση', async () => {
  await fresh('2026-05-20T12:00:00'); assert.equal(WX.now(), null);
  await WX.setPlace(P); put(61);
  assert.deepEqual(WX.now(), { max: 15, min: null, t: 11, pop: 80, icon: '🌧️', wet: 'rain', sky: 'rain', b: null, from: '' });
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
  await fresh('2026-05-20T12:00:00'); WX.hereOff(); localStorage.removeItem('weather7'); await WX.setPlace(P);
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
test('μποφόρ από km/h, και από πού φυσάει', () => {
  for (const [v, b] of [[0, 0], [1, 1], [5, 1], [6, 2], [11, 2], [12, 3], [19, 3], [20, 4], [28, 4], [29, 5], [38, 5], [39, 6], [49, 6], [50, 7], [61, 7], [62, 8], [74, 8], [75, 9], [89, 10], [103, 11], [118, 12], [200, 12]]) assert.equal(WX.bft(v), b, v);
  assert.equal(WX.bft(null), null); assert.deepEqual([0, 44, 180, 337, 350, 360].map(WX.from), ['Β', 'ΒΑ', 'Ν', 'ΒΔ', 'Β', 'Β']);
});
test('ουρανός: ήλιος, σύννεφα, νύχτα, ομίχλη', () => {
  assert.deepEqual([[0, true], [1, true], [2, true], [3, true], [0, false], [2, false], [3, false], [45, true], [63, false], [73, true]].map(([c, d]) => WX.sky(c, d)), ['sun', 'sun', 'part', 'cloud', 'night', 'night', 'cloud', 'fog', 'rain', 'snow']);
});
test('ώρα με την ώρα: από τώρα και μετά, στην ώρα της περιοχής', async () => {
  await fresh('2026-05-20T22:30:00'); WX.hereOff(); await WX.setPlace(P);
  const time = [20, 21].flatMap((d) => Array.from({ length: 24 }, (_, h) => `2026-05-${d}T${String(h).padStart(2, '0')}:00`)), row = (f) => time.map((_, i) => f(i));
  const over = (off) => ({ utc_offset_seconds: off, hourly: { time, temperature_2m: row((i) => i), weather_code: row(() => 0), precipitation_probability: row(() => 0), wind_speed_10m: row(() => 45), wind_direction_10m: row(() => 0), is_day: row(() => 1) } });
  put(0, Date.now(), P, over(3 * 3600)); let f = WX.forecast(P);
  assert.equal(f.today, '2026-05-20'); assert.equal(f.hours('2026-05-20')[0].h, '2026-05-20T22'); assert.equal(f.hours('2026-05-20').length, 25); assert.equal(f.hours('2026-05-21').length, 24); assert.equal(f.hours('2026-05-21')[0].b, 6);
  put(0, Date.now(), P, over(6 * 3600)); f = WX.forecast(P); assert.equal(f.today, '2026-05-21'); assert.equal(f.hours('2026-05-21')[0].h, '2026-05-21T01');
});
test('πολλές περιοχές: η πρώτη στην Αρχική, και η παλιά μορφή διαβάζεται', async () => {
  await fresh(); await WX.setPlace(P); assert.deepEqual(WX.places(), [P]);
  const N = { name: 'Νησί', lat: 30, lon: 31 }; await WX.setPlaces([N, P]); assert.equal(WX.spotName(), 'Νησί'); assert.equal(WX.place().lat, 30); assert.equal(WX.places().length, 2);
  await WX.setPlaces([]); assert.equal(WX.spot(), null);
});
