// 💶 Χαρτονομίσματα/κέρματα για ένα ποσό (εφέ στο «Πλήρωσε;»): 45 € → 20 + 20 + 5.
// Εικόνες: οι επίσημες της ΕΚΤ (img/euro): χαρτονομίσματα 72 dpi με «SPECIMEN» (κανόνες αναπαραγωγής ΕΚΤ/2013/10, μόνο η μπροστινή όψη,
// ποτέ μεγαλύτερα από το πραγματικό μέγεθος), κέρματα η κοινή όψη. Το ίδιο κάνει και το apk (Notifier.cashBitmap) στην ειδοποίηση.
const NOTES = [500, 200, 100, 50, 20, 10, 5];
const COINS = [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
/** πραγματικές διαστάσεις (mm): χαρτονομίσματα πλάτος × ύψος, κέρματα διάμετρος */
const NMM = { 5: [120, 62], 10: [127, 67], 20: [133, 72], 50: [140, 77], 100: [147, 77], 200: [153, 77], 500: [160, 82] };
const CMM = { 2: 25.75, 1: 23.25, 0.5: 24.25, 0.2: 22.25, 0.1: 19.75, 0.05: 21.25, 0.02: 18.75, 0.01: 16.25 };
const src = (v) => (v >= 5 ? `img/euro/n${v}.jpg` : `img/euro/c${Math.round(v * 100)}.png`);

/** ανάλυση σε χαρτονομίσματα και κέρματα, το μεγαλύτερο πρώτα (το πολύ `max`) */
export function split(a, max = 14) {
  let c = Math.round(Math.abs(Number(a) || 0) * 100); const out = [];
  for (const v of [...NOTES, ...COINS]) { const u = Math.round(v * 100); while (c >= u && out.length < max) { out.push(v); c -= u; } }
  return out;
}
const lbl = (v) => (v >= 1 ? `${v} €` : `${Math.round(v * 100)} λεπτά`);

/** ένα χαρτονόμισμα ή κέρμα μόνο του, στην ίδια κλίμακα με το html() */
export function img(v, h) {
  const k = h / 82, [w, hh] = NMM[v] || [CMM[v] * 1.6, CMM[v] * 1.6];
  return `<img src="${src(v)}" alt="" width="${Math.round(w * k)}" height="${Math.round(hh * k)}" style="border-radius:${v >= 5 ? '4px' : '50%'}">`;
}

/** σειρά από χαρτονομίσματα/κέρματα (ύψος h px = ύψος του 500άρικου), που επικαλύπτονται όταν είναι πολλά */
export function html(a, h = 28) {
  const xs = split(a); if (!xs.length) return '';
  const k = h / 82;                                    // px ανά mm (το 500άρικο έχει ύψος 82 mm)
  const notes = xs.filter((v) => v >= 5), coins = xs.filter((v) => v < 5);
  const ov = notes.length > 3 ? 0.55 : 0;              // πολλά χαρτονομίσματα: το ένα πάνω στο άλλο, φαίνεται η αξία αριστερά
  const n = notes.map((v, i) => { const [w, hh] = NMM[v];
    return `<img src="${src(v)}" alt="${v} €" width="${Math.round(w * k)}" height="${Math.round(hh * k)}" style="margin-left:${i ? (ov ? -Math.round(w * k * ov) : 4) : 0}px;border-radius:${Math.max(2, Math.round(h / 14))}px;box-shadow:0 1px 3px #0004">`; });
  const c = coins.map((v, i) => { const d = Math.round(CMM[v] * k * 1.6);
    return `<img src="${src(v)}" alt="${lbl(v)}" width="${d}" height="${d}" style="margin-left:${i ? (coins.length > 4 ? -Math.round(d * 0.35) : 2) : notes.length ? 6 : 0}px;border-radius:50%;box-shadow:0 1px 2px #0004">`; });
  return `<span class="cash" role="img" aria-label="${xs.map(lbl).join(' + ')}">${n.join('')}${c.join('')}</span>`;
}

/** μικρό εφέ: τα χαρτονομίσματα «πέφτουν» στο κέντρο της οθόνης για ~1,6 s */
export function pop(a) {
  const s = html(a, 82); if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = document.createElement('div'); d.className = 'cash-pop'; d.innerHTML = s;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1700);
}
