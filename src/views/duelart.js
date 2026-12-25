// Σχέδια για τις οδηγίες και το σκορ του 7 Wonders Duel. Όλα δικά μας (απλό SVG), καμία εικόνα από το παιχνίδι.
export const C = { brown: '#8a5a33', grey: '#8d949b', blue: '#2f6fc4', green: '#23805a', yellow: '#e5b52c', red: '#c23a32', purple: '#7a4bb0', gold: '#d9a520', ink: '#2b2f36' };
const svg = (w, h, body, size = h, label = '') => `<svg viewBox="0 0 ${w} ${h}" width="${(w * size) / h}" height="${size}" style="flex:none;vertical-align:middle" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;
const txt = (x, y, s, size, fill = '#fff') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" font-family="system-ui" text-anchor="middle" fill="${fill}">${s}</text>`;

// ---- κομμάτια (κέντρο 0,0) ----
const at = (x, y, s, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${s}</g>`;
const cardP = (c, w = 16, h = 22) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="2.5" fill="${c}" stroke="#fff" stroke-width="1.4"/>`;
const coinP = (n = '') => `<circle r="9" fill="${C.gold}" stroke="#8a6410" stroke-width="1.4"/><circle r="6.6" fill="none" stroke="#f6dd8a" stroke-width="1"/>${n === '' ? '' : txt(0, 4, n, 11.5, C.ink)}`;
const wonderP = '<path d="M0-10 11 8H-11Z" fill="#e3b341"/><path d="M0-10 11 8H2Z" fill="#96701f"/>';
const tokenP = `<circle r="10" fill="${C.green}" stroke="#bfe3d1" stroke-width="1.6"/><path d="M-4 4V-1M0 4V-5M4 4V-3" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`;
const shieldP = `<path d="M0-10 9-7V0C9 5 5 8.5 0 11-5 8.5-9 5-9 0V-7Z" fill="${C.red}" stroke="#fff" stroke-width="1.4"/><path d="M0-6V7M-5-1H5" stroke="#fff" stroke-width="1.8"/>`;
const laurelP = (n = '', c = '#3f9a5c') => `<path d="M-3 9C-12 6-12-5-5-9M3 9C12 6 12-5 5-9" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-dasharray="2.6 3.4"/><path d="M-3 9C-12 6-12-5-5-9M3 9C12 6 12-5 5-9" fill="none" stroke="${c}" stroke-width="1.2"/>${n === '' ? '' : `<circle r="6.5" fill="#fff"/>${txt(0, 4, n, 11.5, C.ink)}`}`;
const RESP = {
  clay: `<circle r="10" fill="#d2622f"/><path d="M-6-4H0V0H-6ZM1-4H7V0H1ZM-3 1H4V5H-3Z" fill="#fff"/>`,
  wood: `<circle r="10" fill="#4c7a34"/><g fill="#fff"><circle cx="-3.5" cy="2.5" r="3"/><circle cx="3.5" cy="2.5" r="3"/><circle cy="-3" r="3"/></g>`,
  stone: `<circle r="10" fill="#8d949b"/><path d="M-6-1-2-5H6L6 2 2 5H-6ZM-6-1H2V5M2-1 6-5" fill="#fff" stroke="#8d949b" stroke-width="1"/>`,
  glass: `<path d="M-4-10H4L10-4V4L4 10H-4L-10 4V-4Z" fill="#2c7cc9"/><path d="M-2-7H2V-2L5 5H-5L-2-2Z" fill="#fff"/>`,
  papyrus: `<path d="M-4-10H4L10-4V4L4 10H-4L-10 4V-4Z" fill="#b98c3e"/><path d="M-4-6H4V6H-4Z" fill="#fff"/><path d="M-2-3H2M-2 0H2M-2 3H2" stroke="#b98c3e" stroke-width="1.2"/>`,
};
const arrow = (x1, x2, y) => `<path d="M${x1} ${y}H${x2 - 1}M${x2 - 6} ${y - 5}L${x2} ${y}L${x2 - 6} ${y + 5}" fill="none" stroke="${C.red}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;

// ---- μικρά εικονίδια ----
const ic = (body, size = 26) => svg(24, 24, at(12, 12, body), size);
export const card = (c, s) => ic(cardP(c), s), wonder = (s) => ic(wonderP, s), token = (s) => ic(tokenP, s), coin = (n, s) => ic(coinP(n), s), shield = (s) => ic(shieldP, s), laurel = (n, s, c) => ic(laurelP(n, c), s), res = (k, s) => ic(RESP[k], s);
export const again = (s) => ic(`<path d="M-7-3A8 8 0 0 1 7-3M7 3A8 8 0 0 1-7 3" fill="none" stroke="${C.blue}" stroke-width="2.8" stroke-linecap="round"/><path d="M9-8V-1H2ZM-9 8V1H-2Z" fill="${C.blue}"/>`, s);
export const cardCoin = (c, n, s = 30) => svg(30, 26, at(11, 12, cardP(c)) + at(21, 17, coinP(n), 0.86), s);
export const wonderCoin = (n, s = 30) => svg(30, 26, at(11, 12, wonderP) + at(21, 17, coinP(n), 0.86), s);
export const lose = (n, s = 30) => svg(24, 26, `<rect x="3" y="1" width="18" height="24" rx="2.5" fill="${C.red}"/>${at(12, 13, coinP(`−${n}`), 0.95)}`, s);
export const drop = (c, s = 30) => svg(24, 26, `${at(12, 13, cardP(c, 17, 23))}<path d="M7 8 17 18M17 8 7 18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`, s);
export const cheap = (k, s = 30) => svg(30, 26, at(17, 14, RESP[k]) + at(7, 8, coinP(1), 0.74), s);
export const discard = (s = 30) => svg(30, 26, `<g transform="rotate(-18 10 14)">${at(10, 14, cardP('#aab0b6'))}</g><g transform="rotate(14 20 13)">${at(20, 13, cardP('#8d949b'))}</g><path d="M15 3V11M11 8 15 12 19 8" fill="none" stroke="${C.red}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="rotate(180 15 8)"/>`, s);

const line = (d, bg, extra = '', s = 28) => svg(28, 28, `<rect x="1" y="1" width="26" height="26" rx="6" fill="${bg}"/><g transform="translate(2 2)" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${extra}</g>`, s);
const dotw = (x, y, r = 1.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="none"/>`, ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const SCI = {
  globe: ['M5 6A8 8 0 0 1 19 6M12 17V20M8 20H16', ring(12, 10.5, 6) + '<ellipse cx="12" cy="10.5" rx="2.6" ry="6"/>'],
  scales: ['M12 4V20M8 20H16M5 7H19M5 7 2.5 13H7.500ZM19 7 16.5 13H21.500Z'],
  sundial: ['M3 17H21L18 20H6ZM12 17V6L18 17', ''],
  mortar: ['M4 11H20C20 16 17 19 12 19S4 16 4 11ZM12 11 18 4M9 21H15'],
  square: ['M12 4 4 20M12 4 20 20M7.5 14H16.5', ring(12, 4, 1.2)],
  quill: ['M5 20C8 12 12 6 20 4 19 11 14 15 8 15M5 20H11'],
  wheel: ['M12 4V20M4 12H20M6.3 6.3 17.7 17.700M17.7 6.3 6.3 17.7', ring(12, 12, 8) + ring(12, 12, 2)],
};
export const sci = (k, s) => line(SCI[k][0], C.green, SCI[k][1] || '', s);
const CH = {
  amphora: ['M9 4H15M10 4V7C6 9 7 16 11 20H13C17 16 18 9 14 7V4M10 6C5 5 5 11 7.5 12M14 6C19 5 19 11 16.5 12'],
  barrel: ['M7 4H17C19.5 9 19.5 15 17 20H7C4.5 15 4.5 9 7 4ZM5.5 9H18.500M5.5 15H18.500M12 4V20'],
  mask: ['M5 5C10 7 14 7 19 5 20 13 17 19 12 20 7 19 4 13 5 5ZM8 14C10 17 14 17 16 14', dotw(9, 10) + dotw(15, 10)],
  temple: ['M4 9 12 4 20 9ZM6 9V18M10 9V18M14 9V18M18 9V18M4 20H20'],
  sun: ['M12 2.500V5M12 19V21.500M2.5 12H5M19 12H21.500M5.3 5.3 7 7M17 17 18.7 18.700M18.7 5.3 17 7M7 17 5.3 18.7', ring(12, 12, 4)],
  drop: ['M12 3C15 8 18 11 18 15A6 6 0 0 1 6 15C6 11 9 8 12 3Z'],
  column: ['M5 5H19V8H5ZM8 8V19M12 8V19M16 8V19M5 20H19'],
  moon: ['M15 4A8.5 8.5 0 1 0 19 17 8 8 0 0 1 15 4Z'],
  target: ['M12 12V12', ring(12, 12, 8.5) + ring(12, 12, 4.7) + dotw(12, 12, 1.6)],
  helmet: ['M6 20V12A6.5 6.5 0 0 1 19 12V14H13V20ZM9 5C12 1 20 2 21 9'],
  horseshoe: ['M7 20H4.500C3 10 6 4 12 4S21 10 19.5 20H17C18 12 16 8 12 8S6 12 7 20Z'],
  sword: ['M20 4 9 15M20 4 18 9 11 16M20 4 15 6 8 13M6 12 12 18M8.5 15.5 4 20'],
  tower: ['M5 4V9L7 11V20H17V11L19 9V4H16V7H13.500V4H10.500V7H8V4Z'],
  lyre: ['M6 4C3 10 5 18 12 18S21 10 18 4M6 7H18M10 7V17M14 7V17M12 18V21M8 21H16'],
  gear: ['M12 3V6M12 18V21M3 12H6M18 12H21M5.6 5.6 7.8 7.800M16.2 16.2 18.4 18.400M18.4 5.6 16.2 7.800M7.8 16.2 5.6 18.4', ring(12, 12, 6) + ring(12, 12, 2)],
  book: ['M12 7C9 5 6 5 3 6V18C6 17 9 17 12 19 15 17 18 17 21 18V6C18 5 15 5 12 7ZM12 7V19'],
  lamp: ['M3 10C6 10 7 13 8 14A6 4 0 0 0 17 14C21 13 21 9 17 10H8M12.5 10V7M9 20H16M12.5 18V20'],
};
export const chain = (k, c, s) => line(CH[k][0], c, CH[k][1] || '', s);

// ---- στρώσιμο ανά εποχή: στήλες κάθε σειράς, κάθε σειρά σκεπάζει την προηγούμενη ----
const span = (n) => Array.from({ length: n }, (_, i) => 2 * i - (n - 1));
const ROWS = { 1: [2, 3, 4, 5, 6].map(span), 2: [6, 5, 4, 3, 2].map(span), 3: [span(2), span(3), span(4), [-2, 2], span(4), span(3), span(2)] };
const AGE = { 1: '#a5762f', 2: '#4a7fc0', 3: '#97519a' };
export function layout(age) {
  const r = ROWS[age], w = 6 * 26 + 8, h = (r.length - 1) * 19 + 36;
  return svg(w, h, r.map((cols, i) => cols.map((x) => `<rect x="${w / 2 + x * 13 - 11}" y="${2 + i * 19}" width="22" height="31" rx="3" fill="${i % 2 ? AGE[age] : '#fff'}" stroke="${AGE[age]}" stroke-width="1.8"/>`).join('')).join(''), h * 1.15, `${age}η Εποχή`);
}

// ---- οι 3 επιλογές του γύρου ----
const bigCard = (x, y, c, inner = '') => `<rect x="${x}" y="${y}" width="44" height="60" rx="5" fill="#f4efe2" stroke="${C.ink}" stroke-width="1.2"/><path d="M${x} ${y + 17}V${y + 5}a5 5 0 0 1 5-5H${x + 39}a5 5 0 0 1 5 5V${y + 17}Z" fill="${c}"/>${inner}`;
export const actBuild = () => svg(220, 76, `${at(16, 38, coinP(2), 1.2)}${at(44, 38, RESP.glass, 1.2)}${at(72, 38, RESP.papyrus, 1.2)}${arrow(94, 128, 38)}${bigCard(146, 8, C.yellow, at(155, 33, coinP(2), 0.6) + at(168, 33, RESP.glass, 0.6) + at(181, 33, RESP.papyrus, 0.6) + at(168, 53, laurelP(''), 0.9))}`, 76);
export const actSell = () => svg(220, 76, `<g transform="rotate(-10 30 38)"><rect x="12" y="10" width="38" height="54" rx="5" fill="${C.blue}" stroke="${C.ink}" stroke-width="1.2"/></g>${arrow(66, 100, 38)}${at(122, 38, coinP(2), 1.5)}<path d="M146 38H158M152 32V44" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>${at(180, 34, cardP(C.yellow), 1.9)}${at(196, 54, coinP(1), 1.1)}`, 76);
export const actWonder = () => svg(220, 76, `${at(12, 14, RESP.glass, 0.85)}${at(12, 38, RESP.clay, 0.85)}${at(12, 62, RESP.clay, 0.85)}${arrow(28, 56, 38)}<rect x="146" y="14" width="42" height="48" rx="5" fill="${C.blue}" stroke="${C.ink}" stroke-width="1.2"/><rect x="66" y="8" width="102" height="60" rx="6" fill="#dfe8ee" stroke="${C.ink}" stroke-width="1.2"/>${at(110, 42, wonderP, 2.1)}${at(154, 25, shieldP, 0.8)}${at(154, 50, laurelP(3), 0.95)}<path d="M216 38H195M201 33 195 38 201 43" fill="none" stroke="${C.red}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`, 76);

// ---- ο δρόμος του στρατού: κέντρο έως πρωτεύουσα ----
export const track = () => svg(300, 62, Array.from({ length: 10 }, (_, i) => { const a = i === 0 ? '#aab0b6' : i < 3 ? '#e2a39c' : i < 6 ? '#d3655b' : i < 9 ? '#a92f28' : C.ink; return `<rect x="${i * 30 + 1}" y="20" width="28" height="24" rx="5" fill="${a}"/>${i && i < 9 ? txt(i * 30 + 15, 36, i, 12, i < 3 ? C.ink : '#fff') : ''}`; }).join('') + at(15, 32, '<circle r="7" fill="#fff"/><circle r="4" fill="#c23a32"/>') + at(285, 32, '<path d="M-7 6V-3L0-8 7-3V6Z" fill="#fff"/>') + at(105, 10, coinP(2), 0.95) + at(195, 10, coinP(5), 0.95) + [[45, 2], [120, 5], [210, 10]].map(([x, n]) => `<text x="${x + 15}" y="58" font-size="11" font-weight="700" font-family="system-ui" text-anchor="middle" fill="currentColor">${n} π.</text>`).join(''), 62, 'Ο δρόμος του στρατού').replace('width="300" height="62"', 'width="100%"');
