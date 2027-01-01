// 📷 Φωτογραφίες οχημάτων στην οθόνη: μικρές, κουμπιά για νέα, μεγάλη προβολή
import { esc, dFull } from '../util.js';
import * as store from '../store.js';
import * as K from '../cars.js';
import * as F from '../carphotos.js';
import { sheet } from './lessons/ui.js';

/** μικρή τετράγωνη φωτογραφία. Η εικόνα μπαίνει από το paint() όταν διαβαστεί */
export const thumb = (p, px = 84) => `<img class="cph" data-ph="${esc(p.id)}" alt="Φωτογραφία" style="width:${px}px;height:${px}px" ${F.ready(p) ? `src="${F.ready(p)}"` : ''}>`;
export function paint(root) {
  root.querySelectorAll('img[data-ph]:not([src])').forEach((i) => { const p = K.photo(i.dataset.ph); if (p) F.urlOf(p).then((u) => { if (u) i.src = u; }).catch(() => {}); });
}
export const pickHtml = () => `<label class="btn" style="margin:0">📷 Κάμερα<input type="file" accept="image/*" capture="environment" data-phin hidden></label><label class="btn" style="margin:0">🖼️ Συλλογή<input type="file" accept="image/*" multiple data-phin hidden></label>`;
/** fn(μικρές εικόνες) όταν διαλέξει μία ή περισσότερες */
export function bindPick(el, ui, fn) {
  el.querySelectorAll('[data-phin]').forEach((i) => i.addEventListener('change', async () => {
    const fs = [...i.files]; i.value = ''; const out = [];
    for (const f of fs) { try { out.push(await F.shrink(f)); } catch (e) { ui.toast(e.message, 4000); } }
    if (out.length) fn(out);
  }));
}
/** ανεβάζει όσες είναι στη λίστα και βγάζει από αυτήν όσες ανέβηκαν. Επιστρέφει '' ή το λάθος */
export async function sendAll(list, to) {
  try { while (list.length) { await F.add(list[0], to); list.shift(); } return ''; }
  catch (e) { return navigator.onLine === false ? 'δεν υπάρχει ίντερνετ' : e instanceof TypeError ? 'δεν απάντησε το OneDrive' : e.message; }
}
/** «+ Φωτογραφία» του οχήματος */
export function addSheet(ui, c) {
  sheet(`<div class="mid">📷 ${esc(c.name)}</div><div class="grid2" style="margin:12px 0">${pickHtml()}</div><div class="small muted" data-st></div><button class="btn primary" data-again hidden>Ξαναδοκίμασε</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    let l = [], busy = false; const st = el.querySelector('[data-st]'), again = el.querySelector('[data-again]');
    const go = async () => {
      if (busy) return; busy = true; again.hidden = true; st.textContent = 'Ανέβασμα…';
      const er = await sendAll(l, { car: c.id, name: c.name }); busy = false;
      if (er) { st.textContent = `Δεν ανέβηκε: ${er}`; again.hidden = false; } else { close(); ui.toast('Αποθηκεύτηκε ✓'); }
    };
    bindPick(el, ui, (x) => { l = l.concat(x); go(); }); again.onclick = go; el.querySelector('[data-no]').onclick = close;
  });
}
/** μεγάλη προβολή, με ‹ › στις υπόλοιπες του ίδιου οχήματος ή της ίδιας σημείωσης */
export function view(ui, id, changed = () => {}) {
  const p0 = K.photo(id); if (!p0) return; const list = () => K.photos(p0.car, p0.note || null);
  sheet('<div data-v></div>', (el, close) => {
    const draw = () => {
      const l = list(), i = Math.max(0, l.findIndex((x) => x.id === id)), p = l[i]; if (!p) { close(); return; } id = p.id;
      const main = !p.note && K.cover(K.car(p.car))?.id === p.id;
      const v = el.querySelector('[data-v]');
      v.innerHTML = `<img class="cph" data-ph="${esc(p.id)}" alt="Φωτογραφία" style="width:100%;min-height:200px;height:auto;max-height:65vh;object-fit:contain" ${F.ready(p) ? `src="${F.ready(p)}"` : ''}>
        <div class="row" style="margin:8px 0">${l.length > 1 ? '<button class="btn sm" data-go="-1" style="width:auto;margin:0">‹</button>' : ''}<div class="grow small muted" style="text-align:center">${dFull(p.d)}${l.length > 1 ? ` · ${i + 1} από ${l.length}` : ''}</div>${l.length > 1 ? '<button class="btn sm" data-go="1" style="width:auto;margin:0">›</button>' : ''}</div>
        ${p.note || main ? '' : '<button class="btn" data-main>Κύρια φωτογραφία του οχήματος</button>'}<button class="btn" data-del style="color:var(--red)">Διαγραφή</button><button class="btn ghost" data-no>Κλείσιμο</button>`;
      paint(v);
      v.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { id = l[(i + Number(b.dataset.go) + l.length) % l.length].id; draw(); }));
      v.querySelector('[data-no]').onclick = close;
      v.querySelector('[data-main]')?.addEventListener('click', async () => { await store.put('shared', p.car, { photo: p.id }); close(); ui.toast('Κύρια φωτογραφία ✓'); });
      v.querySelector('[data-del]').onclick = async () => { if (!(await ui.confirm('Διαγραφή της φωτογραφίας;', 'Διαγραφή'))) return; await store.del('shared', p.id); changed(); close(); };
    };
    draw();
  });
}
