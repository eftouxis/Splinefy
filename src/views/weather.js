import { esc } from '../util.js';
import * as WX from '../weather.js';
import { sheet } from './lessons/ui.js';

/** κορυφή της Αρχικής: ο καιρός της ημέρας, και πίσω από τις κάρτες βροχή ή χιόνι όταν πέφτει τώρα */
export function weatherTop() {
  const p = WX.place(); if (p?.off) return '';
  if (p?.lat == null && !WX.hereOn()) return '<button class="wx" data-wxset><span class="wx-i">🌤️</span><span class="grow">Καιρός: διάλεξε περιοχή</span><span class="muted">›</span></button>';
  const w = WX.now(); if (!w) return `<button class="wx" data-wxset><span class="wx-i">🌤️</span><span class="grow">${esc(WX.spotName() || 'Καιρός')}</span><span class="small muted">χωρίς πρόγνωση ακόμα</span></button>`;
  return `${w.wet ? `<div class="wx-bg ${w.wet}" aria-hidden="true"><i></i></div>` : ''}<button class="wx ${w.wet}" data-wxset>${w.wet ? '<i class="wx-fall" aria-hidden="true"></i>' : ''}
    <span class="wx-i">${w.icon}</span><span class="wx-m"><b>${w.max}°</b> μέγιστη</span><span class="grow wx-s">${[w.t != null ? `τώρα ${w.t}°` : '', w.pop >= 20 ? `${w.wet === 'snow' ? 'χιόνι' : 'βροχή'} ${Math.round(w.pop)}%` : ''].filter(Boolean).join(' · ')}<br>${esc(WX.spotName())}</span></button>`;
}
let ui0 = null, timer = null;
const onHome = () => /^#?\/?$/.test(location.hash);
const update = () => { if (!ui0 || !onHome() || document.visibilityState !== 'visible') return; WX.load().then(() => { WX.mark(); if (onHome()) ui0.refresh(); }); };
export function bindWeather(root, ui) {
  ui0 = ui; WX.mark();
  root.querySelector('[data-wxset]')?.addEventListener('click', () => weatherSheet(ui));
  if (!timer) { timer = setInterval(update, 5 * 60000); document.addEventListener('visibilitychange', update); }
  update();
}
export function weatherSheet(ui) {
  const p = WX.place();
  sheet(`<div class="mid">Καιρός</div>
    <label class="row" style="margin-top:12px;gap:10px"><input type="checkbox" data-here style="width:auto" ${WX.hereOn() ? 'checked' : ''}><b>Εκεί που βρίσκομαι</b></label>
    <label class="f" style="margin-top:10px"><span data-pl></span><input data-q autocomplete="off" value="${esc(p?.name || '')}"></label>
    <div class="list" data-res></div>
    ${p?.off ? '' : '<button class="btn ghost" data-off>Χωρίς καιρό</button>'}
    <div class="small muted center" style="margin-top:10px">Στοιχεία: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" style="color:inherit">Open-Meteo</a></div>`, (el, close) => {
    const q = el.querySelector('[data-q]'), res = el.querySelector('[data-res]'); let tm = null, n = 0, list = [];
    const pl = () => { el.querySelector('[data-pl]').textContent = WX.hereOn() ? 'Περιοχή, όταν δεν βρίσκει πού είσαι' : 'Περιοχή'; }; pl();
    el.querySelector('[data-here]').addEventListener('change', async (e) => {
      const c = e.target; if (!c.checked) { WX.hereOff(); pl(); WX.mark(); ui.render(); return; }
      c.disabled = true;
      try { await WX.useHere(); WX.mark(); ui.render(); ui.toast('Δείχνει τον καιρό εκεί που βρίσκεσαι ✓'); }
      catch (err) { c.checked = false; ui.toast({ apk: 'Θέλει τη νέα έκδοση της εφαρμογής του κινητού', denied: 'Δεν δόθηκε άδεια για την τοποθεσία' }[err.code] || 'Δεν βρέθηκε η τοποθεσία. Είναι ανοιχτή στο κινητό;', 4000); }
      c.disabled = false; pl();
    });
    const msg = (t) => { list = []; res.innerHTML = t ? `<div class="item muted">${t}</div>` : ''; };
    const save = async (v) => { await WX.setPlace(v); close(); WX.mark(); ui.render(); };
    q.addEventListener('input', () => {
      clearTimeout(tm); const k = ++n, t = q.value.trim(); if (t.length < 2) { msg(''); return; }
      tm = setTimeout(async () => {
        try {
          const l = await WX.find(t); if (k !== n) return; if (!l.length) { msg('Δεν βρέθηκε'); return; }
          list = l; res.innerHTML = l.map((x, i) => `<div class="item" data-i="${i}"><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.sub)}</div></div></div>`).join('');
        } catch (_) { if (k === n) msg('Δεν απαντά, δοκίμασε ξανά'); }
      }, 400);
    });
    res.addEventListener('click', (e) => { const x = list[e.target.closest('[data-i]')?.dataset.i]; if (x) save({ name: x.name, lat: x.lat, lon: x.lon }); });
    el.querySelector('[data-off]')?.addEventListener('click', () => save({ off: 1 }));
  });
}
