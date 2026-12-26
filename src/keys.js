// ⌨️ Ένα πεδίο έτοιμο για γράψιμο, με το πληκτρολόγιο ήδη ανοιχτό (ποσό σε νέα κίνηση).
// iPhone: το πληκτρολόγιο ανοίγει μόνο μέσα στο ίδιο το πάτημα. Η φόρμα όμως σχεδιάζεται λίγο μετά, οπότε το πάτημα
// δίνει τη θέση σε ένα αόρατο πεδίο και η φόρμα την παίρνει από εκεί, χωρίς να κλείσει το πληκτρολόγιο.
// Android (apk 24+): από widget / ειδοποίηση δεν υπάρχει πάτημα μέσα στη σελίδα, οπότε το ανοίγει το ίδιο το κινητό.
const app = window.SplinefyApp || null;

/** δείκτης στο πεδίο και πληκτρολόγιο ανοιχτό */
export function type(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (document.activeElement === el) try { app?.keyboard?.(); } catch (_) { /* παλιό apk */ }
}

let ghost = null;
function hold() {
  if (!ghost) {
    ghost = document.createElement('input'); ghost.inputMode = 'decimal'; ghost.tabIndex = -1; ghost.dataset.nocalc = ''; ghost.autocomplete = 'off'; ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none';
    document.body.appendChild(ghost);
  }
  ghost.value = ''; ghost.focus({ preventScroll: true });
  setTimeout(() => { if (document.activeElement === ghost) ghost.blur(); }, 1000);      // η φόρμα δεν το πήρε (π.χ. έχει ήδη ποσό)
}

/** κάθε κουμπί που ανοίγει νέα κίνηση χωρίς έτοιμο ποσό */
export function initKeys() {
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#/add/"]'); if (a && !/[?&]a=/.test(a.getAttribute('href'))) hold(); });
  // το widget «Έξοδο» με την άδεια φόρμα ήδη ανοιχτή στο παρασκήνιο: η σελίδα δεν αλλάζει, άρα ξανά από εδώ
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    setTimeout(() => { const el = document.querySelector('#app input.amount[name=a]'); if (/^#\/add\//.test(location.hash) && el && !el.value && !document.querySelector('.sheet-bg')) type(el); }, 150);
  });
}
