// Reading a QR / barcode from a photo or from camera frames, ON THE DEVICE.
// 1) the phone's own detector (BarcodeDetector — Chrome on Android), 2) ZXing (every phone, also iPhone), 3) jsQR (QR only).
const ZX = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
const MAP = { qr_code: 'QR_CODE', code_128: 'CODE_128', ean_13: 'EAN_13', upc_a: 'UPC_A', ean_8: 'EAN_8', aztec: 'AZTEC', pdf417: 'PDF_417', data_matrix: 'DATA_MATRIX', code_39: 'CODE_39', itf: 'ITF', upc_e: 'UPC_E' };
const loaded = {};
const load = (src) => (loaded[src] ||= new Promise((res, rej) => {
  const fail = () => { delete loaded[src]; rej(new Error('χρειάζεται ίντερνετ την πρώτη φορά')); };
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = fail; setTimeout(() => { if (!window.ZXing && !window.jsQR) fail(); }, 12000); document.head.appendChild(s);
}));

let det = null;
function native() {
  if (det !== null) return det;
  try { det = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: Object.keys(MAP) }) : false; } catch (_) { det = false; }
  return det;
}
export const hasNative = () => !!native();

let zx = null;
async function zxing() {
  if (zx) return zx;
  await load(ZX); const Z = window.ZXing;
  const hints = new Map();
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, ['QR_CODE', 'CODE_128', 'EAN_13', 'UPC_A', 'EAN_8', 'AZTEC', 'PDF_417', 'DATA_MATRIX', 'CODE_39', 'ITF', 'UPC_E'].map((f) => Z.BarcodeFormat[f]));
  const r = new Z.MultiFormatReader(); r.setHints(hints);
  zx = { Z, r }; return zx;
}
function grey(canvas) {
  const { width: w, height: h } = canvas; const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}
function zxRead({ Z, r }, canvas) {
  const src = new Z.RGBLuminanceSource(grey(canvas), canvas.width, canvas.height);
  for (const B of [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]) {
    try { const res = r.decode(new Z.BinaryBitmap(new B(src))); return { code: res.getText(), fmt: Z.BarcodeFormat[res.getBarcodeFormat()] }; } catch (_) { /* not found */ } finally { r.reset(); }
  }
  return null;
}
/** a canvas of the image, longest side ≤ max (optionally only a centred part of it) */
function draw(img, max, part = 1) {
  const W = img.videoWidth || img.width, H = img.videoHeight || img.height;
  const sw = W * part, sh = H * part, sx = (W - sw) / 2, sy = (H - sh) / 2;
  const k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** one camera frame (fast: one try) → {code, fmt} or null */
export async function readFrame(video) {
  const n = native();
  if (n) { try { const r = await n.detect(video); if (r[0]) return { code: r[0].rawValue, fmt: MAP[r[0].format] }; } catch (_) { /* */ } return null; }
  const z = await zxing();
  return zxRead(z, draw(video, 1000, 0.8));
}

/** a photo (File) → {code, fmt} or null — tries several sizes and the middle of the photo */
export async function readPhoto(file) {
  const img = await createImageBitmap(file);
  const tries = [[1600, 1], [1000, 1], [1600, 0.6], [2400, 1], [1000, 0.4], [700, 1]];
  const n = native();
  if (n) {
    for (const [m, p] of tries.slice(0, 4)) { try { const r = await n.detect(draw(img, m, p)); if (r[0]) return { code: r[0].rawValue, fmt: MAP[r[0].format] }; } catch (_) { break; } }
  }
  let z = null; try { z = await zxing(); } catch (_) { /* offline */ }
  if (z) for (const [m, p] of tries) { const r = zxRead(z, draw(img, m, p)); if (r) return r; }
  try {
    if (!window.jsQR) await load(JSQR);
    for (const [m, p] of tries) { const c = draw(img, m, p); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const r = window.jsQR(d.data, d.width, d.height); if (r?.data) return { code: r.data, fmt: 'QR_CODE' }; }
  } catch (_) { /* */ }
  return null;
}
