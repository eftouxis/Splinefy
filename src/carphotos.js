// 📷 Φωτογραφίες οχημάτων: τα αρχεία πάνε στο OneDrive (κοινός χώρος, φάκελος DIR) και μένουν και στη συσκευή, για να φαίνονται χωρίς ίντερνετ.
// Εγγραφή cph: {car, note = σημείωση συνεργείου που αφορά (ή null = του οχήματος), file, d, at}. Ποιες είναι ποιου: K.photos στο cars.js
import * as store from './store.js';
import { provider } from './sync.js';
import { today } from './util.js';

const SP = 'shared', DIR = 'Φωτογραφίες οχημάτων', MAX = 1600, key = (f) => `cph:${f}`;
const dir = async () => { const P = provider(); return { P, f: await P.folder(`${store.spaceById(SP).folder}/${DIR}`) }; };
const keep = (file, b) => store.kv.set(key(file), b).catch(() => {});      // γεμάτη μνήμη: η φωτογραφία φαίνεται, απλώς ξανακατεβαίνει

/** μικρότερο αντίγραφο (jpg), ίσιο και χωρίς τα στοιχεία της κάμερας (τοποθεσία κ.λπ.) */
export async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('Δεν διαβάστηκε η εικόνα')); i.src = u; });
    const s = Math.min(1, MAX / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Δεν διαβάστηκε η εικόνα'))), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(u); }
}
let n = 0;
/** ανεβάζει μία φωτογραφία (ήδη μικρή) και γράφει την εγγραφή της. Το όνομα είναι πάντα καινούριο: καμία δεν γράφεται πάνω σε άλλη */
export async function add(blob, { car, name, note = null }) {
  const d = today(), safe = String(name || '').replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const file = `${d} ${safe} ${Date.now().toString(36)}${(n++ % 36).toString(36)}.jpg`;
  const { P, f } = await dir(); await P.putBin(f, file, blob); await keep(file, blob);
  return store.put(SP, null, { type: 'cph', car, note, file, d, at: Date.now() });
}
const urls = new Map();
/** η διεύθυνση της εικόνας αν είναι ήδη στη μνήμη, αλλιώς '' */
export const ready = (p) => urls.get(p.file) || '';
const wait = new Map();
export async function urlOf(p) {
  if (urls.has(p.file)) return urls.get(p.file);
  if (!wait.has(p.file)) wait.set(p.file, (async () => {
    let b = await store.kv.get(key(p.file)).catch(() => null);
    if (!b) { const { P, f } = await dir(); b = await P.getBin(f, p.file); if (b) { b = new Blob([b], { type: 'image/jpeg' }); await keep(p.file, b); } }
    if (!b) return ''; const u = URL.createObjectURL(b); urls.set(p.file, u); return u;
  })().finally(() => wait.delete(p.file)));
  return wait.get(p.file);
}
