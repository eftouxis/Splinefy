// Local-first store: per space = base snapshot + operation log (last-writer-wins per field).
import { PA, PB, genN, spaceId } from './who.js';
import * as idb from './idb.js';
import { tick, observe } from './hlc.js';
import { uid } from './util.js';

export const DEFAULT_SPACES = [
  { id: 'shared', name: 'Κοινό', folder: `${PB} & ${PA}/Εφαρμογή`, owner: PA, members: [PA, PB] },
  { id: spaceId(PA), name: `Προσωπικό ${genN(PA)}`, folder: `Εφαρμογή – ${PA}`, owner: PA, members: [PA] },
  { id: spaceId(PB), name: `Προσωπικό ${genN(PB)}`, folder: `Εφαρμογή – ${PB}`, owner: PB, members: [PB] },
];

const S = {
  device: null, user: null, spaces: [], data: {}, listeners: new Set(), version: 0,
};
export const state = S;

function emptySpace() { return { recs: new Map(), hasBase: false, baseCreated: null, idx: null }; }
/** ποια είδη εγγραφών άλλαξαν και πόσες φορές: όποιος υπολογίζει κάτι από λίγα είδη (π.χ. επαναλαμβανόμενα) το κρατάει όσο αυτά δεν αλλάζουν */
let epoch = 0; const TV = new Map();
const touch = (type) => TV.set(type, (TV.get(type) || 0) + 1);
export const typeVersion = (...types) => `${epoch}|${S.user}|${types.map((t) => TV.get(t) || 0).join('|')}`;

// ---- lists where two people may add at the same time (doses ticked, task history…): merged item by item, not «the last one wins» ----
// The operation has the whole value in «s» (for older versions of the app) and what really changed in «p»: {field: {a: 1 for a list, k: {key: value | null = removed}}}.
// _t['*p:<field>'] = {i, b: last whole value and its time, k: {key: [time, value]}}: enough to give the same result in any order of arrival.
const MERGE = { med: ['given', 'taken', 'skip'], chore: ['hist', 'skips'], hevent: ['ups'], card: ['uses', 'pin', 'wid'], pref: ['ign', 'keys', 'yes', 'no'] };
// Lists where the place counts (rounds of a game: the same round may appear twice): merged place by place, {k: {index: value | null = removed}}.
// They travel in «q» and not in «p», which older versions of the app would read as something else (they take the whole value from «s»).
const PLACES = { wiz: ['done'], p10: ['done'] };
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** what changed between two values of such a field, or null when it has to be written whole */
function partOf(old, val) {
  if (Array.isArray(val) && (old == null || Array.isArray(old))) {
    const a = new Map((old || []).map((x) => [JSON.stringify(x), x])), b = new Map(val.map((x) => [JSON.stringify(x), x]));
    if (a.size !== (old || []).length || b.size !== val.length) return null;      // the same item twice
    const k = {}; for (const x of a.keys()) if (!b.has(x)) k[x] = null; for (const [x, v] of b) if (!a.has(x)) k[x] = v;
    return { a: 1, k };
  }
  if (isMap(val) && (old == null || isMap(old))) {
    const k = {}; for (const x of Object.keys(old || {})) if (val[x] == null) k[x] = null;
    for (const [x, v] of Object.entries(val)) if (v != null && JSON.stringify(old?.[x] ?? null) !== JSON.stringify(v)) k[x] = v;
    return { k };
  }
  return null;
}
/** the same for a list by place */
function placesOf(old, val) {
  if (!Array.isArray(val) || (old != null && !Array.isArray(old))) return null;
  const k = {}; for (let n = 0; n < Math.max(val.length, (old || []).length); n++) if (JSON.stringify(old?.[n] ?? null) !== JSON.stringify(val[n] ?? null)) k[n] = val[n] ?? null;
  return { k };
}
/** what goes with a change of record cur: {p, q}, only for the fields above */
function partsOf(cur, set) {
  const out = {}; if (!cur || cur._x) return out;
  for (const [key, list, fn] of [['p', MERGE, partOf], ['q', PLACES, placesOf]]) for (const f of list[cur.type] || []) if (f in set) { const x = fn(cur[f], set[f]); if (x) (out[key] ||= {})[f] = x; }
  return out;
}
function build(f, P) {
  const keys = Object.entries(P.k).sort((x, y) => (x[1][0] < y[1][0] ? -1 : x[1][0] > y[1][0] ? 1 : x[0] < y[0] ? -1 : 1));
  if (P.a === 2) { const l = Array.isArray(P.b) ? [...P.b] : []; for (const [k, [, v]] of keys) l[k] = v; return Array.from(l).filter((x) => x != null); }
  if (!P.a) { const o = { ...(isMap(P.b) ? P.b : {}) }; for (const [k, [, v]] of keys) if (v == null) delete o[k]; else o[k] = v; return o; }
  const l = new Map((Array.isArray(P.b) ? P.b : []).map((x) => [JSON.stringify(x), x]));
  for (const [k, [, v]] of keys) if (v == null) l.delete(k);
  const add = keys.filter(([k, [, v]]) => v != null && !l.has(k)).map(([, [, v]]) => v);
  if (f === 'given') return [...l.values(), ...add].sort();
  return f === 'skips' ? [...add.reverse(), ...l.values()] : [...l.values(), ...add];      // «skips»: the newest first
}
function applyPart(r, f, p, i) {
  const T = r._t, key = `*p:${f}`, P = T[key] || { i: T[f] || '0', b: r[f] ?? null, k: {} }; const k = { ...P.k }; let hit = false;
  for (const [x, v] of Object.entries(p.k)) if (i > P.i && i > (k[x]?.[0] || '0')) { k[x] = [i, v]; hit = true; }
  if (!hit) return false;
  T[key] = { i: P.i, b: P.b, a: p.a || P.a || 0, k }; r[f] = build(f, T[key]); if (i > (T[f] || '0')) T[f] = i;
  return true;
}
/** the field was written whole (new record, restore, older version of the app): item changes made later than that stay */
function applyWhole(r, f, v, i) {
  const T = r._t, key = `*p:${f}`, P = T[key]; if (i <= P.i) return false;
  const k = Object.fromEntries(Object.entries(P.k).filter(([, x]) => x[0] > i));
  if (Object.keys(k).length) { T[key] = { ...P, i, b: v, k }; r[f] = build(f, T[key]); } else { delete T[key]; r[f] = v; T[f] = i; return true; }
  if (i > (T[f] || '0')) T[f] = i;
  return true;
}

/** The result does not depend on the order in which operations arrive (needed by the compacted log):
 *  _t = time of the last write per field, plus '*ux' (last undelete) and '*ct' (first write of the type → who created it) */
function applyOp(sp, op) {
  observe(op.i);
  let r = sp.recs.get(op.r);
  if (!r) { r = { id: op.r, _t: {} }; sp.recs.set(op.r, r); }
  const T = r._t, was = r.type; let hit = false; sp.idx = null;
  if (op.ux) {                                       // undelete (restore from a backup)
    if (op.i > (T['*ux'] || '0')) T['*ux'] = op.i;
    if (r._x && op.i > r._x) delete r._x;
    hit = true;
  }
  if (op.s) {
    for (const [f, v] of Object.entries(op.s)) {
      if (op.f && op.i > (T[`*f:${f}`] || '0')) T[`*f:${f}`] = op.i;                                      // «*f:»: τελευταία φορά που το έγραψε αρχείο (εισαγωγή)
      const part = op.p?.[f] || (op.q?.[f] && { ...op.q[f], a: 2 });
      if (part) { if (applyPart(r, f, part, op.i)) hit = true; } else if (T[`*p:${f}`]) { if (applyWhole(r, f, v, op.i)) hit = true; } else if (op.i > (T[f] || '0')) { r[f] = v; T[f] = op.i; hit = true; }
      if (f === 'type' && op.u && (!T['*ct'] || op.i < T['*ct'])) { T['*ct'] = op.i; r._cu = op.u; }     // _cu: ποιος την έφτιαξε
    }
  }
  if (op.x) { if (op.i > (r._x || '0') && op.i > (T['*ux'] || '0')) r._x = op.i; hit = true; }
  if (hit && op.i >= (r._m || '0')) { r._u = op.u; r._m = op.i; }
  touch(r.type); if (was !== r.type) touch(was);
}

// ---- compaction of the operation log (this device only; the files on OneDrive stay as they are) ----
// «fold:<space>» in the base store = the already synced operations merged per record: only the latest value of each field, with its time.
// State = base snapshot + fold + the operations that are still in the log.
const foldKey = (id) => `fold:${id}`;
const FOLD_AT = 400;
function applyFold(sp, fold) {
  if (!fold) return;
  observe(fold.max); sp.idx = null; epoch++;
  for (const m of fold.recs) { const r = sp.recs.get(m.id); const c = { ...m, _t: { ...m._t } };
    // the fold knows only the operations: a list that was never written whole since the base snapshot still starts from the value there
    if (r) for (const [key, P] of Object.entries(c._t)) if (key.startsWith('*p:') && P.i === '0') { const f = key.slice(3); if (r[f] != null) { c._t[key] = { ...P, b: r[f] }; c[f] = build(f, c._t[key]); } }
    if (r) Object.assign(r, c); else sp.recs.set(m.id, c); }
}
const same = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => Object.prototype.hasOwnProperty.call(b, x) && same(a[x], b[x]));
};
const byTime = (a, b) => (a.i < b.i ? -1 : a.i > b.i ? 1 : 0);
/** merge the synced operations of a space into its fold; checked before anything is removed (same state with and without) */
async function compactSpace(id) {
  return idb.foldOps(foldKey(id), (old, all) => {
    const mine = all.filter((o) => o.sp === id).sort(byTime); const done = mine.filter((o) => o.synced);
    if (!done.length) return null;
    const before = emptySpace(); applyFold(before, old); for (const o of mine) applyOp(before, o);
    const f = emptySpace(); applyFold(f, old); for (const o of done) applyOp(f, o);
    const val = { max: done[done.length - 1].i > (old?.max || '0') ? done[done.length - 1].i : old.max, recs: [...f.recs.values()] };
    const after = emptySpace(); applyFold(after, val); for (const o of mine) if (!o.synced) applyOp(after, o);
    if (after.recs.size !== before.recs.size || ![...before.recs].every(([k, r]) => same(r, after.recs.get(k)))) { console.warn('compact: check failed', id); return null; }
    return { val, del: done.map((o) => o.k) };
  });
}
export async function compact(min = FOLD_AT) {
  if ((await idb.opsCount()) < min) return 0;
  let n = 0; for (const sp of S.spaces) n += await compactSpace(sp.id);
  return n;
}

function loadBase(sp, base) {
  for (const rec of base.records) { rec._t = {}; sp.recs.set(rec.id, rec); }
  sp.hasBase = true; sp.baseCreated = base.created; sp.idx = null; epoch++;
}

export async function init() {
  S.device = await idb.kvGet('device');
  if (!S.device) { S.device = uid().slice(0, 8); await idb.kvSet('device', S.device); }
  S.user = (await idb.kvGet('user')) || null;
  S.spaces = (await idb.kvGet('spaces')) || DEFAULT_SPACES;
  for (const d of DEFAULT_SPACES) if (!S.spaces.some((x) => x.id === d.id)) S.spaces = [...S.spaces, d];   // new spaces in later versions
  S.data = {}; epoch++;
  for (const sp of S.spaces) {
    S.data[sp.id] = emptySpace();
    const b = await idb.baseGet(sp.id);
    if (b) loadBase(S.data[sp.id], b);
    applyFold(S.data[sp.id], await idb.baseGet(foldKey(sp.id)));
  }
  const ops = (await idb.opsAll()).sort((a, b) => (a.i < b.i ? -1 : 1));
  for (const o of ops) if (S.data[o.sp]) applyOp(S.data[o.sp], o);
  bump();
}

export const on = (fn) => { S.listeners.add(fn); return () => S.listeners.delete(fn); };
function bump() { S.version++; for (const f of S.listeners) f(S.version); }

export async function setUser(u) { S.user = u; await idb.kvSet('user', u); bump(); }
export async function setSpaces(list) {
  S.spaces = list; epoch++; await idb.kvSet('spaces', list);
  for (const sp of list) if (!S.data[sp.id]) S.data[sp.id] = emptySpace();
  bump();
}
export const visibleSpaces = () => S.spaces.filter((sp) => !S.user || sp.members.includes(S.user));
export const spaceById = (id) => S.spaces.find((s) => s.id === id);

export async function importBase(spaceId, base) {
  const sp = S.data[spaceId] || (S.data[spaceId] = emptySpace());
  await idb.baseSet(spaceId, base);
  // keep ops; rebuild
  const fold = await idb.baseGet(foldKey(spaceId));
  sp.recs = new Map(); loadBase(sp, base); applyFold(sp, fold);
  const ops = (await idb.opsAll()).filter((o) => o.sp === spaceId).sort((a, b) => (a.i < b.i ? -1 : 1));
  for (const o of ops) applyOp(sp, o);
  bump();
}

function mkOp(spaceId, r, extra) { const k = `${spaceId}|${tick(S.device)}`; return { k, sp: spaceId, r, u: S.user, synced: 0, i: k.split('|')[1], ...extra }; }
async function write(spaceId, ops) {
  const sp = S.data[spaceId]; if (!sp || !ops.length) return;
  await idb.opsPut(ops); for (const op of ops) applyOp(sp, op); tell(spaceId, ops); bump();
}

// ---- the app open twice in the same browser (two tabs): both share the saved data, so each tells the other what changed ----
// Otherwise the second one would keep showing (and saving over) old data, because a file read by the first counts as read for both.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('splinefy-ops') : null; let onTab = null;
const tell = (sp, ops) => { try { tabs?.postMessage({ sp, ops }); } catch (_) { /* the other tab reads them when it opens again */ } };
if (tabs) { tabs.onmessage = ({ data }) => { for (const o of data.ops) observe(o.i); onTab?.(data); }; tabs.unref?.(); }      // the clock at once: the two must never give the same time
/** fn gets {sp, ops} from another tab and passes them to applyTab() when the screen may change */
export const onOtherTab = (fn) => { onTab = fn; };
export function applyTab(list) { for (const { sp, ops } of list) if (S.data[sp]) for (const o of ops) applyOp(S.data[sp], o); bump(); }

/** a deleted record that is written again as new (same id, e.g. the lesson of that day) comes back, without what it had before */
const fresh = (cur, set) => ({ ...Object.fromEntries(Object.keys(cur).filter((k) => k !== 'id' && !k.startsWith('_')).map((k) => [k, null])), ...set });

/** create or update a record (only changed fields are written). With a «type» it means «this record exists»: a deleted one comes back.
 *  Without it, it is a change to something that was deleted in the meantime: it stays deleted */
export async function put(spaceId, id, fields) {
  const sp = S.data[spaceId];
  id = id || uid();
  const cur = sp.recs.get(id);
  if (cur?._x && fields.type) {
    const s = fresh(cur, Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === '' || v === undefined ? null : v])));
    notePut(spaceId, id, s); await write(spaceId, [mkOp(spaceId, id, { ux: 1, s })]); return id;
  }
  const set = {};
  for (const [k, v] of Object.entries(fields)) {
    const val = v === '' ? null : v;
    if (!cur || JSON.stringify(cur[k] ?? null) !== JSON.stringify(val)) set[k] = val;
  }
  if (cur && !Object.keys(set).length) return id;
  notePut(spaceId, id, set);
  await write(spaceId, [mkOp(spaceId, id, { s: set, ...partsOf(cur, set) })]);
  return id;
}
/** several changes in one go: [{id, set:{...}} | {id, del:true}]; opts.quiet: not a delete the user made (no «Αναίρεση», not in «Πρόσφατα διαγραμμένα») */
export async function putMany(spaceId, changes, opts = {}) {
  const ops = [];
  const dels = !opts.quiet && changes.some((c) => c.del);
  if (dels) { openG(spaceId); depth++; }                 // the other changes of the same call are part of the same delete
  try {
    for (const ch of changes) {
      const id = ch.id || uid(); const extra = {};
      if (ch.undel) extra.ux = 1;
      if (opts.file) extra.f = 1;
      if (ch.del) { extra.x = 1; if (dels) noteDel(spaceId, id); }
      else { extra.s = Object.fromEntries(Object.entries(ch.set).map(([f, v]) => [f, v === '' || v === undefined ? null : v])); if (dels) notePut(spaceId, id, extra.s); if (!ch.undel) Object.assign(extra, partsOf(S.data[spaceId]?.recs.get(id), extra.s)); }
      ops.push(mkOp(spaceId, id, extra));
    }
    await write(spaceId, ops);
  } finally { if (dels) depth--; }
  if (dels) await flushG();
}
/** delete a record (it stays as a tombstone with its fields, so it can come back); opts.quiet as in putMany */
export async function del(spaceId, id, opts = {}) {
  const noted = !opts.quiet && noteDel(spaceId, id);
  await write(spaceId, [mkOp(spaceId, id, { x: 1 })]);
  if (noted) await flushG();
}
/** records of a file (import). ask(what, how many): 'gone' = deleted in the app, should they come back? · 'mine' = the file has other values than what was
 *  corrected by hand after the record came in (a field written later than its «type»), should the file win? Without a «yes» both stay as they are.
 *  Returns how many records of the file are in */
export async function addFile(spaceId, changes, ask = async () => false) {
  const rec = (c) => S.data[spaceId]?.recs.get(c.id), J = (v) => JSON.stringify(v === '' || v === undefined ? null : v);
  const gone = (c) => !c.del && !!c.set?.type && !!rec(c)?._x;
  const news = (c) => Object.keys(c.set || {}).filter((f) => J(rec(c)?.[f]) !== J(c.set[f]));      // μόνο ό,τι αλλάζει: τα υπόλοιπα κρατούν την ώρα τους
  const byHand = (c) => (c.del || !rec(c) || rec(c)._x ? [] : news(c).filter((f) => (rec(c)._t[f] || '0') > (rec(c)._t.type || '0') && rec(c)._t[f] !== rec(c)._t[`*f:${f}`]));
  const n = changes.filter(gone).length, back = n > 0 && (await ask('gone', n));
  const m = changes.filter((c) => byHand(c).length).length, over = m > 0 && (await ask('mine', m));
  const list = changes.filter((c) => back || !gone(c));
  await putMany(spaceId, list.map((c) => {
    if (gone(c)) return { ...c, undel: true, set: fresh(rec(c), c.set) };
    if (c.del || !rec(c)) return c;
    const keep = over ? [] : byHand(c); return { ...c, set: Object.fromEntries(news(c).filter((f) => !keep.includes(f)).map((f) => [f, c.set[f]])) };
  }).filter((c) => c.del || Object.keys(c.set).length), { quiet: true, file: true });
  return list.length;
}
/** move a record to another space (e.g. personal -> shared). keep: same id, for moves that run by themselves and may run on two devices */
export async function move(fromId, toId, rec, keep = false) {
  const { id, _t, _u, _m, _x, _sp, _cu, ...fields } = rec;
  const nid = await put(toId, keep ? id : null, fields);
  await del(fromId, id, { quiet: true });
  return nid;
}

// ---- «Αναίρεση» and «Πρόσφατα διαγραμμένα» ----
// Every delete is written down in a «trash» record of the same space, so it syncs to everyone who sees that space.
// Deletes close in time, or made inside batch(), form one group: one «Αναίρεση» / «Επαναφορά» brings all of them back,
// together with what else that action changed (e.g. the end date of a recurring item, «not this time» on a lesson).
const GAP = 1500;
const delL = new Set();
export const onDeleted = (fn) => { delL.add(fn); return () => delL.delete(fn); };
let G = null, depth = 0;
function openG(spaceId, label) {
  if (!G) G = { id: `trash:${uid()}`, sp: spaceId || null, at: Date.now(), by: S.user, items: [], prev: [], made: [], label: label || null, seen: new Set() };
  else { if (label && !G.label) G.label = label; if (!G.sp) G.sp = spaceId || null; }
  return G;
}
function noteDel(spaceId, id) {
  const r = S.data[spaceId]?.recs.get(id); if (!r || r._x || r.type === 'trash') return false;
  const g = openG(spaceId); g.sp = g.sp || spaceId; const k = `d${spaceId}|${id}`;
  if (g.seen.has(k)) return false;
  g.seen.add(k); g.items.push({ sp: spaceId, id }); return true;
}
function notePut(spaceId, id, set) {
  if (!G || !depth) return;
  const r = S.data[spaceId]?.recs.get(id); const k = `${spaceId}|${id}`;
  G.sp = G.sp || spaceId;
  if (!r || (r._x && !G.seen.has('d' + k))) { if (!G.seen.has('m' + k)) { G.seen.add('m' + k); G.made.push({ sp: spaceId, id }); } return; }
  if (G.seen.has('m' + k) || r.type === 'trash') return;
  let p = G.prev.find((x) => x.sp === spaceId && x.id === id);
  if (!p) { p = { sp: spaceId, id, f: {} }; G.prev.push(p); }
  for (const f of Object.keys(set)) if (!(f in p.f)) p.f[f] = r[f] ?? null;
}
async function flushG() {
  const g = G; if (!g || depth) return;
  if (!g.items.length && !(g.label && (g.prev.length || g.made.length))) { if (!g.items.length) G = null; return; }
  await write(g.sp, [mkOp(g.sp, g.id, { s: { type: 'trash', at: g.at, by: g.by, label: g.label, items: g.items, prev: g.prev, made: g.made } })]);
  clearTimeout(g.timer); g.timer = setTimeout(() => { if (G === g && !depth) G = null; }, GAP);
  for (const f of delL) { try { f(g); } catch (_) { /* a listener must not break the delete */ } }
}
/** several steps of one delete (e.g. «this and the next ones»): one group, one «Αναίρεση»; label = what it was */
export async function batch(fn, label) {
  openG(null, label); depth++;
  try { return await fn(); } finally {
    depth--;
    if (!depth) { const g = G; await flushG(); if (G === g) G = null; }
  }
}
/** bring back a group of deletes (a «trash» record): the records, the fields that action changed, and remove what it made */
export async function restore(t) {
  if (!t || t._x) return false;
  const by = {}; const add = (sp, o) => (by[sp] = by[sp] || []).push(o);
  for (const it of t.items || []) add(it.sp, { r: it.id, ux: 1, s: {} });
  for (const p of t.prev || []) add(p.sp, { r: p.id, s: p.f });
  for (const m of t.made || []) add(m.sp, { r: m.id, x: 1 });
  for (const [sp, list] of Object.entries(by)) await write(sp, list.map(({ r, ...o }) => mkOp(sp, r, o)));
  if (G && G.id === t.id) G = null;
  await write(t._sp, [mkOp(t._sp, t.id, { x: 1 })]);
  return true;
}
/** the trash record of a group (for «Αναίρεση» right after the delete) */
export const trashOf = (g) => { const r = S.data[g.sp]?.recs.get(g.id); if (r) r._sp = g.sp; return r; };
/** a deleted record as it was (for describing it) */
export const anyRecord = (sp, id) => S.data[sp]?.recs.get(id) || null;

export function records(type, spaces = visibleSpaces().map((s) => s.id)) {
  const out = [];
  for (const sid of spaces) {
    const sp = S.data[sid]; if (!sp) continue;
    if (!sp.idx) { sp.idx = new Map(); for (const r of sp.recs.values()) if (!r._x) { r._sp = sid; const l = sp.idx.get(r.type); if (l) l.push(r); else sp.idx.set(r.type, [r]); } }   // ανά είδος, μέχρι την επόμενη αλλαγή
    const l = sp.idx.get(type); if (l) for (const r of l) out.push(r);
  }
  return out;
}
export function setting(spaceId = 'shared') {
  const r = S.data[spaceId]?.recs.get('settings');
  return r && !r._x ? r : {};
}

// ---- sync support ----
export async function pendingOps(spaceId) { return (await idb.opsAll()).filter((o) => o.sp === spaceId && !o.synced); }
export async function markSynced(list, file) { await idb.opsPut(list.map((o) => ({ ...o, synced: 1, file }))); }
/** in memory at once (the caller redraws in the same step, so nobody taps on an old screen over new data), then to the disk */
export async function applyRemote(spaceId, ops, quiet = false) {
  const sp = S.data[spaceId];
  // the key has the record too: two old changes may carry the same time (see hlc.observe) and must not overwrite each other
  const list = ops.map((o) => ({ ...o, k: `${spaceId}|${o.i}|${o.r}${o.x ? '|x' : ''}`, sp: spaceId, synced: 1 }));
  for (const o of list.sort((a, b) => (a.i < b.i ? -1 : 1))) applyOp(sp, o);
  if (!quiet) bump();
  await idb.opsPut(list); if (list.length) tell(spaceId, list);
}
/** one redraw after many quiet changes (sync: everything that came from the other devices at once) */
export const flush = () => bump();
export const kv = { get: idb.kvGet, set: idb.kvSet };
export const hasBase = (sid) => !!S.data[sid]?.hasBase;
export const getBase = (sid) => idb.baseGet(sid);
