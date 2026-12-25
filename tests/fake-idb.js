// Στη μνήμη ό,τι κάνει το src/idb.js, με αντίγραφα όπως η πραγματική βάση.
const kv = new Map(), base = new Map(), ops = new Map(), cp = (x) => structuredClone(x);
export const kvGet = async (k) => cp(kv.get(k)), kvSet = async (k, v) => { kv.set(k, cp(v)); };
export const baseGet = async (k) => cp(base.get(k)), baseSet = async (k, v) => { base.set(k, cp(v)); };
export const opsAll = async () => [...ops.values()].map(cp), opsCount = async () => ops.size;
export const opsPut = async (l) => { for (const o of l) ops.set(o.k, cp(o)); };
export const foldOps = async (key, fn) => { const out = fn(cp(base.get(key)), [...ops.values()].map(cp)); if (!out) return 0; base.set(key, cp(out.val)); for (const k of out.del) ops.delete(k); return out.del.length; };
export const wipe = async () => { kv.clear(); base.clear(); ops.clear(); };
