// 💳 Έξοδα από το Πορτοφόλι Google (μόνο αν το κινητό δίνει SplinefyApp.pays· βγήκε από το apk 32: το Play Protect δεν αφήνει να εγκατασταθεί apk που διαβάζει ειδοποιήσεις). Το κινητό κρατάει μόνο τις πληρωμές: κατάστημα, ποσό, ώρα.
// Πρώτη φορά σε ένα κατάστημα: το συμπληρώνεις εσύ στη φόρμα, και η εφαρμογή θυμάται όνομα, κατηγορία και για ποιον.
// Από εκεί και πέρα μπαίνει μόνο του (run), και με κλειστή εφαρμογή. Ρωτάει μόνο όταν υπάρχει ήδη έξοδο με το ίδιο ποσό την ίδια μέρα.
// Η διόρθωση μιας κίνησης δεν αλλάζει ό,τι θυμάται, εκτός αν το ζητήσεις (κουτάκι στη φόρμα).
// Εγγραφή: tx.gw = αριθμός της πληρωμής, tx.gws = το κατάστημα όπως το γράφει το Πορτοφόλι. Τι θυμάται: pref «gw» στον προσωπικό χώρο, shops {κλειδί: {s, n, c, f, car, ask}}
import * as store from './store.js';
import { memory, movements, categories, billType } from './ledger.js';
import * as K from './cars.js';
import * as C from './chores.js';
import { tripOn } from './trips.js';
import { orig } from './refund.js';
import { AB } from './who.js';
import { iso, latin, signLink, eur } from './util.js';


export const ready = () => typeof window.SplinefyApp?.pays === 'function';
const app = () => window.SplinefyApp;
const me = () => store.state.user;
const mine = () => store.state.spaces.find((s) => s.owner === me() && s.members.length === 1)?.id || null;
const P = () => (mine() ? store.records('pref', [mine()]).find((r) => r.id === 'gw') : null) || {};
const setP = (f) => store.put(mine(), 'gw', { type: 'pref', ...f });

/** ίδιο με το PayText.key() του κινητού */
export const key = (shop) => String(shop || '').replace(/\s+/g, ' ').trim().toLowerCase();
export const on = () => P().on !== 0;
export const setOn = (v) => setP({ on: v ? 1 : 0 });
export const shops = () => P().shops || {};
export const shopOf = (shop) => { const k = key(shop), l = shops(); return Object.hasOwn(l, k) ? l[k] : null; };
export const forget = (k) => { const l = { ...shops() }; delete l[k]; return setP({ shops: l }); };
export const setAsk = (k, ask) => { const { ask: _, ...x } = shops()[k] || {}; return setP({ shops: { ...shops(), [k]: ask ? { ...x, ask: 1 } : x } }); };
export const forTxt = (f) => (!f || f === 'Κοινό' ? AB : f);

/** ό,τι έγραψες στη φόρμα γίνεται ο κανόνας του καταστήματος. Μοιρασμένο αλλιώς (άλλα άτομα, όχι μισό-μισό, πλήρωσαν και οι 2, δόσεις): αλλάζει κάθε φορά, άρα ρωτάει */
export async function learn(shop, rec) {
  const k = key(shop); if (!k || !mine()) return;
  const odd = rec.payer !== me() || rec.oth?.length || rec.share != null || rec.both != null || rec.ofc || rec.via || rec.cred || rec.inst || (isVeh(rec.cat) && K.cars().length && !rec.car && !K.isFuelText(rec.desc));
  await setP({ shops: { ...shops(), [k]: { s: shop, n: rec.desc || shop, c: rec.cat, f: rec.for || 'Κοινό', ...(rec.car ? { car: rec.car } : {}), ...(odd ? { ask: 1 } : {}) } } });
}
const isVeh = (cat) => cat === 'Αυτοκίνητο' || (cat === 'Δίτροχα' && K.cars().some(K.twoWheel));

/** οι πληρωμές που δεν απαντήθηκαν: {id, at, shop, a, cur, d, r (ό,τι θυμάται), auto, tx?, dup?}, πρώτα οι πιο νέες */
export function waiting() {
  if (!ready() || !me()) return [];
  let l = []; try { l = JSON.parse(app().pays()); } catch (_) { /* */ }
  return l.filter((x) => x && typeof x.id === 'string' && x.c > 0).map((x) => {
    const r = shopOf(x.shop), a = x.c / 100, d = iso(new Date(x.at)), eu = x.cur === '€';
    return { id: x.id, at: x.at, shop: String(x.shop), a, cur: x.cur, eu, d, r, auto: !!r && !r.ask && eu && on() && categories('Έξοδο').includes(r.c), dup: eu ? dupOf(a, d) : null };
  }).sort((a, b) => b.at - a.at);
}
export const find = (id) => waiting().find((x) => x.id === id) || null;
export const txOf = (id) => store.records('tx').find((r) => r.gw === id) || null;
/** έξοδο με το ίδιο ποσό την ίδια μέρα, που δεν ήρθε από το Πορτοφόλι (δύο ίδιοι καφέδες με το κινητό είναι δύο έξοδα) */
export const dupOf = (a, d) => movements().find((r) => r.kind === 'Έξοδο' && r.d === d && !r.gw && !r.skipped && Math.abs((orig(r).a || 0) - a) < 0.005) || null;
export const mark = (id, done = true) => { try { app().payMark(id, done); } catch (_) { /* */ } };

/** πρώτη φορά: πρόταση από παλιό έξοδο με την ίδια πρώτη λέξη, και με λατινικά («SKLAVENITIS 123» ≈ «Σκλαβενίτης») */
export function guess(shop) {
  const w = (s) => latin(s).split(/[^a-z0-9]+/).filter(Boolean)[0] || '', k = w(shop); if (k.length < 5) return null;
  let best = null; for (const [n, r] of memory()) if (r.kind === 'Έξοδο' && w(n) === k) best = r;
  return best ? { n: best.desc, c: best.cat, f: best.for || 'Κοινό' } : null;
}
/** η φόρμα εξόδου, έτοιμη */
export function formHash(x) {
  const r = x.r || guess(x.shop) || {};
  const q = new URLSearchParams({ desc: r.n || x.shop, d: x.d, gw: x.id, gws: x.shop });
  if (x.eu) q.set('a', String(x.a).replace('.', ',')); else q.set('note', `${String(x.a.toFixed(2)).replace('.', ',')} ${x.cur}`);
  if (r.c) q.set('cat', r.c); if (r.f) q.set('for', r.f);
  return `#/add/exp?${q}`;
}

/** γράφει το έξοδο όπως το θυμάται. Το id βγαίνει από την πληρωμή: και δύο φορές να τρέξει, είναι μία εγγραφή */
export async function enter(x) {
  const r = x.r, id = `gw-${x.id}`, sp = r.f === me() && mine() ? mine() : 'shared';
  if (txOf(x.id) || store.anyRecord(sp, id)?._x) { mark(x.id); return null; }      // έχει μπει ήδη, ή μπήκε και το έσβησες
  const car = r.car && K.car(r.car) && !K.car(r.car).sold ? r.car : null;
  const rec = { type: 'tx', kind: 'Έξοδο', d: x.d, a: x.a, desc: r.n, cat: r.c, payer: me(), for: r.f, trip: tripOn(x.d)?.name || null, bill: billType(r.n) || null, gw: x.id, gws: x.shop,
    ...(car ? { car, ...(K.isFuelText(r.n) && r.c !== 'Αυτοκίνητο' ? { ft: K.fuelFromText(r.n, car) } : {}) } : {}) };
  await store.put(sp, id, rec); mark(x.id);
  const m = C.forExpense({ desc: r.n, d: x.d, who: r.f !== 'Κοινό' ? r.f : me() });      // «✅ Έγινε και η εργασία», όπως στη φόρμα
  if (m?.auto) { const l = await C.doneBy(m.c, x.d); if (l) await store.put(sp, id, { chd: l }); }
  return { ...rec, id, _sp: sp };
}
/** «Αναίρεση»: το έξοδο φεύγει (και το «έγινε» της εργασίας)· αν δεν είχε μπει ακόμα, δεν μπαίνει */
export async function undo(id) {
  const r = txOf(id), w = find(id); mark(id); if (!r) return !!w;
  await store.batch(async () => { await store.del(r._sp, r.id); if (r.chd) await C.unlink(r.chd); }); return true;
}

const NOTED = 'splinefy.gwnoted';
const noted = () => { try { return JSON.parse(localStorage.getItem(NOTED)) || []; } catch (_) { return []; } };
let busy = null;
/** ό,τι μπαίνει μόνο του, τώρα. Στο παρασκήνιο (bg) η ειδοποίηση λέει τι έγινε. → οι εγγραφές που μπήκαν */
export function run(bg = false) { return (busy ||= go(bg).finally(() => { busy = null; })); }
async function go(bg) {
  const out = []; if (!ready() || !me()) return out;
  for (const x of waiting().reverse()) {
    if (txOf(x.id)) { mark(x.id); continue; }
    if (!x.auto) continue;
    const say = (title, text, actions) => { if (bg) try { app().payNote(JSON.stringify({ id: x.id, at: x.at, title, text, hash: `#/pay/edit/${x.id}`, actions })); } catch (_) { /* */ } };
    if (x.dup) {
      const l = noted(); if (l.includes(x.id)) continue;                                    // ρωτήθηκε: περιμένει στην Αρχική
      try { localStorage.setItem(NOTED, JSON.stringify([...l, x.id].slice(-50))); } catch (_) { /* */ }
      say(`💳 ${x.r.n} ${eur(x.a)}: το έχεις ήδη γράψει;`, `Υπάρχει «${x.dup.desc || x.dup.cat}» με το ίδιο ποσό`, [{ label: 'Ναι, το έχω', hash: signLink(`#/pay/skip/${x.id}`) }, { label: 'Όχι, πέρασέ το', hash: signLink(`#/pay/put/${x.id}`) }]);
      continue;
    }
    const r = await enter(x); if (!r) continue; out.push(r);
    say(`✓ ${r.desc} ${eur(r.a)}`, `Μπήκε στα έξοδα · ${r.cat} · ${forTxt(r.for)}`, [{ label: 'Αλλαγή', hash: `#/pay/edit/${x.id}` }, { label: 'Αναίρεση', hash: signLink(`#/pay/undo/${x.id}`) }]);
  }
  return out;
}

let sent = '';
/** το κινητό πρέπει να ξέρει ποια καταστήματα μπαίνουν μόνα τους, για το κείμενο της ειδοποίησης */
export function conf() {
  if (!ready() || !me()) return;
  const cats = categories('Έξοδο'), known = {};
  for (const [k, r] of Object.entries(shops())) known[k] = { n: r.n, t: `${r.c} · ${forTxt(r.f)}`, ...(r.ask || !cats.includes(r.c) ? { ask: 1 } : {}) };
  const s = JSON.stringify({ on: on() ? 1 : 0, tok: signLink('').slice(1), known });
  if (s !== sent) { sent = s; try { app().payConf(s); } catch (_) { /* */ } }
}
