// 💶 Έξοδα που πρόσθεσε ο άλλος στο Κοινό: μία ειδοποίηση στο κινητό, μόλις φτάσουν εδώ με τον συγχρονισμό (και από το παρασκήνιο, bg.js)
import * as store from './store.js';
import { tsOf } from './hlc.js';
import { eur } from './util.js';

const KEY = 'splinefy.txnews', H = 36e5, WEEK = 7 * 24 * H;
/** more than so many at once (e.g. imported from a file): one notification for all */
const MANY = 3;
/** Notifications of the last 3 hours, counted from when an expense was first seen HERE: it may have been written hours before it came.
 *  What this device has already seen stays in localStorage: {u: user, m: {id: when, 0 = it was there before this existed}} */
export function txNews(now = Date.now()) {
  const me = store.state.user; if (!me) return [];
  let old = null; try { const j = JSON.parse(localStorage.getItem(KEY)); if (j?.u === me && j.m) old = j.m; } catch (_) { /* */ }
  const rs = store.records('tx', ['shared']).filter((r) => r.kind === 'Έξοδο' && r._cu && r._cu !== me && !(r.inst?.i > 1) && tsOf(r._t?.type) > now - WEEK);      // δόσεις: μόνο η πρώτη
  const m = {}; for (const r of rs) m[r.id] = old ? old[r.id] ?? now : 0;
  try { localStorage.setItem(KEY, JSON.stringify({ u: me, m })); } catch (_) { return []; }       // αν δεν θυμάται, θα τα έλεγε ξανά και ξανά
  const by = new Map(); for (const r of rs) if (m[r.id] > now - 3 * H) (by.get(m[r.id]) || by.set(m[r.id], []).get(m[r.id])).push(r);
  const sum = (r) => r.inst?.total ?? r.a ?? 0, out = [];
  for (const [at, l] of by) {
    if (l.length > MANY) { out.push({ id: `tx:${at}`, at, title: `💶 ${l[0]._cu}: ${l.length} νέα έξοδα`, text: `Σύνολο ${eur(l.reduce((s, r) => s + sum(r), 0))}`, hash: '#/' }); continue; }
    for (const r of l) out.push({ id: `tx:${r.id}`, at, title: `💶 ${r._cu}: ${eur(sum(r))}`,
      text: [(r.desc || r.cat || 'Έξοδο').replace(/ \(δόση 1\/\d+\)$/, ''), r.inst ? `${r.inst.n} δόσεις` : '', r.d ? r.d.split('-').reverse().slice(0, 2).join('/') : ''].filter(Boolean).join(' · '), hash: `#/edit/shared/${r.id}` });
  }
  return out;
}
