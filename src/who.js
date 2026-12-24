// Τα ονόματα του σπιτιού. ΔΕΝ γράφονται στον κώδικα: τα βάζεις εσύ στην πρώτη χρήση και μένουν μόνο στη συσκευή.
// PA = όποιος έχει τα Μαθήματα, PB = όποιος έχει το Γραφείο, KID = το παιδί με τον κουμπαρά.
// Οι κινήσεις και οι φάκελοι του OneDrive γράφουν αυτά τα ονόματα, άρα πρέπει να είναι ίδια σε όλες τις συσκευές.
import * as idb from './idb.js';

const KEY = 'splinefy.names';
const LAT = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
/** ο κωδικός του προσωπικού χώρου: το όνομα με λατινικά (ίδιος σε κάθε συσκευή, γιατί βγαίνει από το ίδιο όνομα) */
export const spaceId = (n) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[α-ω]/g, (c) => LAT[c] || c);
/** μία λέξη, μόνο γράμματα: το όνομα μπαίνει σε HTML, σε διευθύνσεις και σε ονόματα φακέλων */
export const okName = (s) => /^\p{L}{2,20}$/u.test(s || '');
const valid = (n) => !!n && okName(n.a) && okName(n.b) && (!n.k || okName(n.k)) && new Set([n.a, n.b, n.k || '-', 'Κοινό', 'Κοινά']).size === 5 && spaceId(n.a) !== spaceId(n.b);
const read = () => { try { const n = JSON.parse(localStorage.getItem(KEY) || 'null'); return valid(n) ? n : null; } catch (_) { return null; } };
const N = read();
/** false = πρώτη χρήση: η εφαρμογή ζητάει τα ονόματα πριν από οτιδήποτε άλλο */
export const ready = !!N;
export const PA = N?.a || 'Πρώτος', PB = N?.b || 'Δεύτερος', KID = N?.k || 'Παιδί';
export const AB = `${PA} & ${PB}`;

// ---- κλίση ----
const plain = (s) => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
const male = (n) => /ς$/.test(n);
/** γενική χωρίς άρθρο· -ος με τόνο στην προπαραλήγουσα: ο τόνος κατεβαίνει */
export function genN(n) {
  if (/ός$/.test(n)) return n.slice(0, -2) + 'ού';
  if (/ος$/.test(n)) {
    const w = n.slice(0, -2) + 'ου', v = [...w.matchAll(/αι|ει|οι|υι|αί|εί|οί|υί|αυ|ευ|αύ|εύ|ου|ού|[αεηιουωάέήίόύώϊϋΐΰ]/gi)];
    const at = v.findIndex((m) => plain(m[0]) !== m[0]); if (v.length < 3 || at !== v.length - 3) return w;
    const put = (m, on) => { const c = [...plain(m[0])]; if (on) c[c.length - 1] = (c[c.length - 1] + '\u0301').normalize('NFC'); return c.join(''); };
    const p = v[at], q = v[at + 1];
    return w.slice(0, p.index) + put(p, false) + w.slice(p.index + p[0].length, q.index) + put(q, true) + w.slice(q.index + q[0].length);
  }
  return male(n) ? n.slice(0, -1) : /[αάηήωώ]$/.test(n) ? n + 'ς' : n;
}
const acc = (n) => (male(n) ? n.slice(0, -1) : n);
const nu = (n) => (/^([αεηιουωκπτξψ]|γκ|μπ|ντ|τσ|τζ)/i.test(plain(n)) ? 'ν' : '');      // «την Άννα» αλλά «τη Μαρία»
export const oN = (n) => `${male(n) ? 'ο' : 'η'} ${n}`;
export const ON = (n) => `${male(n) ? 'Ο' : 'Η'} ${n}`;
export const tou = (n) => `${male(n) ? 'του' : 'της'} ${genN(n)}`;
export const ton = (n) => (male(n) ? `τον ${acc(n)}` : `τη${nu(n)} ${n}`);
export const ston = (n) => 'σ' + ton(n);
export const STON = (n) => 'Σ' + ton(n);

/** ρίζα του ονόματος για αναζήτηση μέσα σε κείμενο, χωρίς τόνους: πιάνει κάθε πτώση, και με ένα από τα διπλά σύμφωνα */
export const stem = (n) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(ος|ς)$/, '').replace(/([^αεηιουω])\1$/, '$1');

export async function save(n) {
  const v = { a: n.a, b: n.b, k: n.k || '' }; if (!valid(v)) return false;
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) { return false; }
  await idb.kvSet('names', v);
  return JSON.stringify(read()) === JSON.stringify(v);
}
/** συσκευή που είχε ήδη την εφαρμογή (όταν τα ονόματα ήταν στον κώδικα): τα βρίσκει από τα δικά της δεδομένα.
 *  Γυρίζει {a, b, k, user}· ό,τι δεν είναι σίγουρο λείπει και το συμπληρώνεις εσύ. Τίποτα δεν φεύγει από τη συσκευή. */
export async function detect() {
  const old = await idb.kvGet('names'); if (valid(old)) return old;
  const user = await idb.kvGet('user'); if (!user) return {};
  const out = { user };
  const sh = ((await idb.kvGet('spaces')) || []).find((s) => s.id === 'shared');
  const paths = [sh?.folder, ...Object.keys((await idb.kvGet('dirs')) || {}), ...Object.keys((await idb.kvGet('dirsLast')) || {})].filter(Boolean);
  const pair = paths.map((p) => p.split('/')[0].split(' & ')).find((x) => x.length === 2 && x.includes(user));      // «Β & Α/…»
  if (sh?.members?.length === 2 && sh.members.includes(user)) [out.a, out.b] = sh.members;
  else if (pair) [out.b, out.a] = pair;
  // οι εγγραφές: ποιος πλήρωσε, για ποιον, προφίλ Υγείας
  const recs = new Map(), own = new Set(), mine = spaceId(user);
  const add = (sp, id, f) => { if (!f) return; if (sp === mine && f.type) own.add(f.type); if (sp === 'shared') recs.set(id, { ...(recs.get(id) || {}), ...f }); };
  for (const sp of ['shared', mine]) {
    for (const r of (await idb.baseGet(sp))?.records || []) add(sp, r.id, r);
    for (const r of (await idb.baseGet(`fold:${sp}`))?.recs || []) add(sp, r.id, r);
  }
  for (const o of (await idb.opsAll()).sort((x, y) => (x.i < y.i ? -1 : 1))) add(o.sp, o.r, o.s);
  const pay = new Map(), fors = new Map(), plus = (m, k) => { if (okName(k) && k !== 'Κοινό') m.set(k, (m.get(k) || 0) + 1); };
  for (const r of recs.values()) if (r.type === 'tx' || r.type === 'rec') { plus(pay, r.payer); plus(fors, r.for); }
  if (!out.a) {
    const kids = new Set([...recs.values()].filter((r) => r.type === 'hprofile' && !r.adult && r.name).map((r) => r.name.trim().split(/\s+/)[0]));
    const other = [...pay].filter(([n]) => n !== user && !kids.has(n)).sort((x, y) => y[1] - x[1])[0]?.[0];
    const isA = ['student', 'sched', 'lx'].some((t) => own.has(t)), isB = ['oin', 'opref', 'opart', 'ocl', 'oex'].some((t) => own.has(t));
    if (isA && !isB) { out.a = user; out.b = other; } else if (isB && !isA) { out.b = user; out.a = other; }
  }
  if (out.a && out.b) {
    const all = new Map(fors); for (const [n, c] of pay) all.set(n, (all.get(n) || 0) + c);
    out.k = [...all].filter(([n]) => n !== out.a && n !== out.b).sort((x, y) => y[1] - x[1])[0]?.[0] || '';
  }
  return out;
}
/** σίγουρα και τα δύο, χωρίς να ρωτήσει */
export const complete = (n) => valid({ ...n, k: n?.k || '' }) && (!n.user || n.user === n.a || n.user === n.b);
