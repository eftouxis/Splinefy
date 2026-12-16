// 💶 Χαρτονομίσματα/κέρματα για ένα ποσό (εφέ στο «Πλήρωσε;»): 45 € → 20 + 20 + 5. Απλά δικά μας σχέδια, όχι αντίγραφα τραπεζογραμματίων.
// Το ίδιο σχέδιο ζωγραφίζει και το apk (Notifier.cashBitmap) στην ειδοποίηση.
const NOTES = [500, 200, 100, 50, 20, 10, 5];
const COINS = [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
export const COL = { 5: '#8d9399', 10: '#d0574a', 20: '#3f7cc4', 50: '#e8913a', 100: '#3fa35a', 200: '#c9a23a', 500: '#8a5bb5' };

/** ανάλυση σε χαρτονομίσματα και κέρματα, το μεγαλύτερο πρώτα (το πολύ `max`) */
export function split(a, max = 14) {
  let c = Math.round(Math.abs(Number(a) || 0) * 100); const out = [];
  for (const v of [...NOTES, ...COINS]) { const u = Math.round(v * 100); while (c >= u && out.length < max) { out.push(v); c -= u; } }
  return out;
}
const lbl = (v) => (v >= 1 ? String(v) : `${Math.round(v * 100)}`);

/** σειρά από χαρτονομίσματα/κέρματα σε SVG (ύψος h px), που επικαλύπτονται όταν είναι πολλά */
export function svg(a, h = 28) {
  const xs = split(a); if (!xs.length) return '';
  const W = 58, H = 28, R = 11; let x = 0; const parts = [];
  const notes = xs.filter((v) => v >= 5), coins = xs.filter((v) => v < 5);
  const stepN = notes.length > 4 ? 22 : W + 4;
  notes.forEach((v, i) => {
    const c = COL[v];
    parts.push(`<g transform="translate(${x},0)"><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="3" fill="${c}" stroke="#0003"/>
      <rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="2" fill="none" stroke="#fff8" stroke-dasharray="2 2"/>
      <circle cx="${W - 15}" cy="${H / 2}" r="7" fill="#fff5"/><text x="7" y="${H / 2 + 5}" font-size="${v >= 100 ? 11 : 13}" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">${v}</text>
      <text x="${W - 15}" y="${H / 2 + 4}" font-size="10" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif">€</text></g>`);
    x += i === notes.length - 1 ? W + 6 : stepN;
  });
  coins.forEach((v, i) => {
    const gold = v >= 0.1; const big = v >= 1;
    const fill = big ? '#d9b44a' : gold ? '#e3c25a' : '#c07a45';
    parts.push(`<g transform="translate(${x + R},${H / 2})"><circle r="${R}" fill="${fill}" stroke="#0003"/>${big ? `<circle r="${R - 4}" fill="#c9ccd0"/>` : `<circle r="${R - 2.5}" fill="none" stroke="#fff6"/>`}
      <text y="4" font-size="${v >= 1 ? 11 : 9}" font-weight="700" text-anchor="middle" fill="#333" font-family="system-ui,sans-serif">${lbl(v)}</text></g>`);
    x += i === coins.length - 1 ? 2 * R : coins.length > 5 ? 19 : 2 * R + 3;
  });
  return `<svg class="cash" viewBox="0 0 ${x} ${H}" width="${Math.round(x * h / H)}" height="${h}" aria-label="${xs.join(' + ')} €" role="img">${parts.join('')}</svg>`;
}

/** μικρό εφέ: τα χαρτονομίσματα «πέφτουν» στο κέντρο της οθόνης για ~1,6 s */
export function pop(a) {
  const s = svg(a, 56); if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = document.createElement('div'); d.className = 'cash-pop'; d.innerHTML = s;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1700);
}
