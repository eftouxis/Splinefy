// Small helpers: formatting, dates, escaping
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nf = new Intl.NumberFormat('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const eur = (x) => (x == null || isNaN(x) ? '–' : nf.format(Math.round(x * 100) / 100) + ' €');
export const eur0 = (x) => new Intl.NumberFormat('el-GR', { maximumFractionDigits: 0 }).format(Math.round(x || 0)) + ' €';

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
/** the local day of a moment (ms) */
export const dayOf = (ms) => iso(new Date(ms));
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
/** same day n months later (31 → last day of a shorter month); plain arithmetic, recurring items call it thousands of times */
export const addMonths = (s, n) => {
  const [y0, m0, d0] = s.split('-').map(Number); const k = y0 * 12 + m0 - 1 + n, y = Math.floor(k / 12), m = k - y * 12 + 1;
  const last = m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
  return `${y}-${pad(m)}-${pad(Math.min(d0, last))}`;
};
/** η n-οστή φορά ενός επαναλαμβανόμενου (0 = η πρώτη). dom: η κανονική του μέρα όταν ξεκινά σε μικρότερο μήνα (31 → 28/2 → 31/3)· ισχύει μόνο όσο η αρχή είναι τέλος μήνα πριν από αυτήν */
export const domOf = (r) => { const d = Number(r.start.slice(8)); return r.dom > d && addDays(r.start, 1).slice(8) === '01' ? Number(r.dom) : d; };
export function nth(r, n) {
  const k = n * (r.every || 1); if (r.unit === 'd') return addDays(r.start, k);
  const dom = domOf(r); return dom === Number(r.start.slice(8)) ? addMonths(r.start, k) : addMonths(`${addMonths(`${r.start.slice(0, 7)}-01`, k).slice(0, 7)}-${dom}`, 0);
}
export const monthKey = (s) => s.slice(0, 7);
export const MONTHS = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
export const MONTHS_GEN = ['Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου', 'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου'];
export const MSHORT = ['Ιαν', 'Φεβ', 'Μάρ', 'Απρ', 'Μάι', 'Ιούν', 'Ιούλ', 'Αύγ', 'Σεπ', 'Οκτ', 'Νοέ', 'Δεκ'];
export const DAYS = ['Κυρ', 'Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ'];
export const monthLabel = (k) => { const [y, m] = k.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
export const dShort = (s) => { const d = parseISO(s); return `${DAYS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
export const DAYS_FULL = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
/** «Δευτέρα 28 Δεκεμβρίου» */
export const dLong = (s) => { const d = parseISO(s); return `${DAYS_FULL[d.getDay()]} ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`; };
/** «αύριο, Τρί 29/12» · «μεθαύριο, Τετ 30/12» · αλλιώς σκέτο «Πέμ 31/12» */
export const dNear = (s) => { const t = today(); return `${s === addDays(t, 1) ? 'αύριο, ' : s === addDays(t, 2) ? 'μεθαύριο, ' : ''}${dShort(s)}`; };
export const dFull = (s) => { const d = parseISO(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 20);
/** ίδιο κείμενο → ίδιο αποτέλεσμα: κρατιέται, γιατί οι σελίδες ζητούν τα ίδια ονόματα και περιγραφές χιλιάδες φορές (ως 20.000 κείμενα) */
export const memo = (fn, max = 20000) => { const m = new Map(); return (s) => { const k = String(s || ''); let v = m.get(k); if (v === undefined) { v = fn(k); if (m.size >= max) m.clear(); if (k.length < 200) m.set(k, v); } return v; }; };
export const norm = memo((s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
/** ελληνικά και greeklish στην ίδια μορφή, για αναζήτηση («magk» ≈ «μαγκ») */
const GRL = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: '8', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'i', φ: 'f', χ: 'x', ψ: '4', ω: 'o' };
export const latin = (s) => norm(s).replace(/ου/g, 'u').replace(/[α-ω]/g, (c) => GRL[c] || c)
  .replace(/th/g, '8').replace(/ps/g, '4').replace(/ch/g, 'x').replace(/ks/g, 'x').replace(/ou/g, 'u').replace(/b/g, 'v').replace(/w/g, 'o').replace(/[yh]/g, 'i').replace(/[cq]/g, 'k');
/** αριθμοί από εγγραφή: από αρχείο ή άλλη συσκευή μπορεί να έρθει κείμενο εκεί που η οθόνη περιμένει αριθμό */
export const nums = (a) => (Array.isArray(a) ? a : []).map((x) => Number(x) || 0);
export const round2 = (x) => Math.round((x || 0) * 100) / 100;
/** πράξεις με + - * / και παρενθέσεις («12,5+3*2»)· NaN αν δεν βγαίνει. Δεν εκτελεί ποτέ το κείμενο ως κώδικα */
function calc(s) {
  let i = 0;
  const atom = () => {
    if (s[i] === '-' || s[i] === '+') { const m = s[i++] === '-' ? -1 : 1; return s[i] === s[i - 1] ? NaN : m * atom(); }
    if (s[i] === '(') { i++; const v = sum(); return s[i++] === ')' ? v : NaN; }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i, i + 40)); if (!m) return NaN; i += m[0].length; return Number(m[0]);
  };
  const mul = () => { let v = atom(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * atom() : v / atom(); return v; };
  const sum = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; if (s[i] === o) return NaN; v = o === '+' ? v + mul() : v - mul(); } return v; };
  if (s.length > 200) return NaN;
  const v = sum(); return i === s.length ? v : NaN;
}
/** «1,5» = «1.5» · «1.500» = «1.500,00» = 1500 (τελεία με τρία ψηφία μετά: χιλιάδες). dec: για λίτρα, κιλά, ώρες και ποσοστά, όπου το «35.125» είναι δεκαδικό */
export function parseAmount(v, dec = false) {
  if (v == null) return null;
  let s = String(v).trim().replace(/\s/g, '').replace(/€/g, '').replace(/[×xX]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/[+\-*/]+$/, '')
    .replace(dec ? /(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?=,)/g : /(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?![\d.])/g, (m) => m.replace(/\./g, ''));
  if (!s) return null;
  if (/^[\d.,+\-*/()]+$/.test(s)) { const r = calc(s.replace(/,/g, '.')); if (isFinite(r)) return round2(r); }
  return null;
}

/** έγγραφο από το OneDrive: ανοίγει μόνο ως PDF ή εικόνα. Οτιδήποτε άλλο (π.χ. .html, .svg) μόνο κατεβαίνει, γιατί μια σελίδα θα άνοιγε «μέσα» στην εφαρμογή με πρόσβαση στα δεδομένα της */
const DOCT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', bmp: 'image/bmp' };
export function docBlob(b, name = '', mime = '') {
  const ok = Object.values(DOCT), clean = (t) => String(t || '').split(';')[0].trim().toLowerCase(), t = clean(b.type), ext = DOCT[(String(name).match(/\.(\w+)$/) || [])[1]?.toLowerCase()];
  const named = /\.\w+$/.test(name) && !ext;      // άγνωστη κατάληξη: ούτε με το είδος που δηλώνει η εγγραφή
  return new Blob([b], { type: ok.includes(t) ? t : !named && (!t || t === 'application/octet-stream') ? ext || (ok.includes(clean(mime)) ? clean(mime) : 'application/pdf') : 'application/octet-stream' });
}
/** σύνδεσμος που ΚΑΝΕΙ κάτι (κουμπί ειδοποίησης «✓ Ναι», «✕ Όχι») έχει στο τέλος τον κωδικό αυτής της συσκευής. Χωρίς αυτόν (σύνδεσμος από μήνυμα, άλλη σελίδα ή άλλη εφαρμογή) ρωτάει πρώτα */
const linkTok = () => { try { let t = localStorage.getItem('linkTok'); if (!t) { t = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('linkTok', t); } return t; } catch (_) { return ''; } };
export const signLink = (h) => (linkTok() ? `${h}~${linkTok()}` : h);
export const readLink = (s) => { const i = s.lastIndexOf('~'), t = i < 0 ? '' : s.slice(i + 1); return { k: i < 0 ? s : s.slice(0, i), ok: !!t && t === linkTok() }; };

/** πλάτος γραφήματος σε μονάδες = εικονοστοιχεία της κάρτας: στο κινητό τα γράμματα μένουν 11px αντί να μικραίνουν μαζί με το σχέδιο */
export const chartW = (max) => Math.max(260, Math.min(max, (globalThis.innerWidth || max) - 56));

/** a number as the contacts have it («+30 690 000 0000», «(690) 000-0000») → digits only, Greek ones without +30, foreign ones with their «+» */
export const cleanPhone = (v) => { const s = String(v || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '').replace(/^00/, '+'); return s.replace(/^(?:\+30|30)(?=[2-9]\d{9}$)/, ''); };
