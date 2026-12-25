// Εποχικός στολισμός της Αρχικής: μπαίνει και φεύγει μόνος του με την ημερομηνία.
// Μια λωρίδα στην κορυφή (.ssn-top) και λίγα που πέφτουν στο πρώτο λεπτό (.ssn-fall). Δεν πιάνει πατήματα, δεν αγγίζει το #app.
import { today, addDays } from './util.js';
import { easter } from './lessons.js';

/** ποιος στολισμός ισχύει τη μέρα d: 'xmas' 1/12–6/1, 'easter' Σάββατο του Λαζάρου – Κυριακή του Θωμά, 'summer' 1/6–31/8, αλλιώς '' */
export function season(d) {
  const md = d.slice(5), e = easter(Number(d.slice(0, 4)));
  if (md >= '12-01' || md <= '01-06') return 'xmas';
  if (d >= addDays(e, -8) && d <= addDays(e, 7)) return 'easter';
  return md >= '06-01' && md <= '08-31' ? 'summer' : '';
}

const FALL = { xmas: 14, easter: 9 };          // πόσα πέφτουν· το καλοκαίρι τίποτα
let shown = '', home = false;
/** σε κάθε σχεδίαση σελίδας: στολισμός μόνο στην Αρχική. Όσο δεν αλλάζει κάτι, δεν πειράζει τίποτα (η κίνηση δεν ξαναρχίζει) */
export function decorate(isHome = home) {
  home = isHome;
  const s = home ? season(today()) : '';
  if (s === shown) return;
  shown = s;
  document.querySelectorAll('.ssn-top, .ssn-fall').forEach((e) => e.remove());
  if (!s) return;
  const el = (cls, n) => { const e = document.createElement('div'); e.className = `${cls} ${s}`; e.setAttribute('aria-hidden', 'true'); for (let i = 0; i < n; i++) e.append(document.createElement('i')); return e; };
  document.getElementById('app').before(el('ssn-top', 3));
  if (!FALL[s]) return;
  const f = el('ssn-fall', FALL[s]), rnd = (a, b) => a + Math.random() * (b - a);
  [...f.children].forEach((x, i) => {
    const size = rnd(8, 15);
    x.style.cssText = `left:${((i + rnd(0.1, 0.9)) / FALL[s]) * 100}%;width:${size}px;height:${size}px;--dx:${rnd(-40, 40)}px;--r:${rnd(-200, 200)}deg;animation-duration:${rnd(11, 17)}s;animation-delay:${rnd(0, 9)}s`;
  });
  document.body.append(f);
}
// άλλαξε η μέρα όσο ήταν στο παρασκήνιο
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') decorate(); });
