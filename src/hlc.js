// Hybrid logical clock: sortable strings, unique per device, monotonic even if clocks drift.
let last = 0, counter = 0;
export function tick(dev) {
  const now = Date.now();
  if (now > last) { last = now; counter = 0; } else if (++counter > 46655) { last++; counter = 0; }     // 46655 = zzz
  return `${last.toString(36).padStart(9, '0')}.${counter.toString(36).padStart(3, '0')}.${dev}`;
}
/** a time already used (here or on another device): the next one is always later, also when that clock runs ahead of ours.
 *  The counter counts too: otherwise, after reopening, the same time could be given twice and the second change would overwrite the first in the log */
export function observe(t) {
  if (!t || t === '0') return;
  const p = t.split('.'), ms = parseInt(p[0], 36), n = parseInt(p[1], 36) || 0;
  if (ms > last) { last = ms; counter = n; } else if (ms === last && n > counter) counter = n;
}
export const tsOf = (t) => (t && t !== '0' ? parseInt(t.split('.')[0], 36) : 0);
