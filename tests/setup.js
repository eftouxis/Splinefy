// Ό,τι χρειάζεται για να τρέξουν οι υπολογισμοί έξω από τον browser: ώρα Ελλάδας, μια «συσκευή» στη μνήμη αντί για IndexedDB.
// ΟΛΑ τα ονόματα και τα ποσά στα τεστ είναι επινοημένα. Ποτέ πραγματικά στοιχεία εδώ: το repo είναι δημόσιο.
import { registerHooks } from 'node:module';
import { mock } from 'node:test';

process.env.TZ = 'Europe/Athens';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.location = { hostname: 'test', search: '', hash: '' };
globalThis.window = globalThis;
localStorage.setItem('splinefy.names', JSON.stringify({ a: 'Ορέστης', b: 'Δανάη', k: 'Ιάσων' }));

const fake = new URL('./fake-idb.js', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (/(^|\/)idb\.js$/.test(s) ? { url: fake, shortCircuit: true } : next(s, c)) });

export const A = 'Ορέστης', B = 'Δανάη', K = 'Ιάσων';
/** καθαρή εφαρμογή, σε συγκεκριμένη μέρα και ώρα, με συγκεκριμένο χρήστη */
export async function fresh(now = '2026-05-20T12:00:00', user = A) {
  mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(now) });
  const [store, idb] = await Promise.all([import('../src/store.js'), import('./fake-idb.js')]);
  await idb.wipe(); await store.init(); await store.setSpaces(store.DEFAULT_SPACES); await store.setUser(user);
  return store;
}
export const goTo = (now) => mock.timers.setTime(new Date(now).getTime());
export const cents = (x) => Math.round(x * 100) / 100;
let n = 0;
/** γρήγορη κίνηση στον κοινό χώρο */
export const tx = (store, f, sp = 'shared') => store.put(sp, `t${++n}`, { type: 'tx', kind: 'Έξοδο', cat: 'Διάφορα', desc: 'δοκιμή', d: '2026-05-10', payer: A, for: 'Κοινό', ...f });
