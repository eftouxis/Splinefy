// Καιρός: λωρίδα στην κορυφή της Αρχικής, σελίδα #/weather (ώρα με την ώρα και 7 μέρες), φύλλο με τις περιοχές
import { esc, dShort } from '../util.js';
import * as WX from '../weather.js';
import { sheet } from './lessons/ui.js';

const layer = (w) => `${w.sky}${w.b >= 6 ? ' windy' : ''}`;
/** κορυφή της Αρχικής: ο καιρός της ημέρας, και πίσω από τις κάρτες ο ουρανός όπως είναι τώρα */
export function weatherTop() {
  const p = WX.place(); if (p?.off) return '';
  if (p?.lat == null && !WX.hereOn()) return '<button class="wx" data-wxset><span class="wx-i">🌤️</span><span class="grow">Καιρός: διάλεξε περιοχή</span><span class="muted">›</span></button>';
  const w = WX.now(); if (!w) return `<button class="wx" data-nav="#/weather"><span class="wx-i">🌤️</span><span class="grow">${esc(WX.spot()?.name || 'Καιρός')}</span><span class="small muted">χωρίς πρόγνωση ακόμα</span></button>`;
  // όνομα περιοχής μόνο όταν δεν είναι «εκεί που βρίσκομαι»
  const j = (...a) => a.filter(Boolean).join(' · ');
  return `${w.sky ? `<div class="wx-bg ${layer(w)}" aria-hidden="true"><i></i></div>` : ''}<button class="wx ${layer(w)}" data-nav="#/weather">${w.sky ? '<i class="wx-fall" aria-hidden="true"></i>' : ''}
    <span class="wx-i">${w.icon}</span><span class="wx-m"><b>${w.max}°</b> μέγιστη</span><span class="grow wx-s">${[j(w.t != null && `τώρα ${w.t}°`, w.b != null && `${w.b} μποφόρ`), j(w.pop >= 20 && `βροχή ${Math.round(w.pop)}%`, esc(WX.spot()?.name || ''))].filter(Boolean).join('<br>')}</span></button>`;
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

// ---------- σελίδα ----------
const W = 54, H = 66;                // πλάτος μιας ώρας, ύψος της γραμμής θερμοκρασίας
let sel = '', day = '', failed = '';
const tabs = () => { const h = WX.hereOn() ? WX.spot() : null, here = h && h.name == null ? [{ name: 'Εδώ', lat: h.lat, lon: h.lon, key: 'here' }] : []; return [...here, ...WX.places().map((p) => ({ ...p, key: WX.where(p) }))]; };
const current = () => { const l = tabs(); return l.find((x) => x.key === sel) || l[0] || null; };
const wind = (b, g) => (b == null ? '' : `<span class="wx-w ${b >= 8 ? 'neg' : b >= 6 ? 'wx-hi' : ''}">${g == null ? '' : `<i style="rotate:${Math.round(g) + 180}deg">↑</i>`}${b}</span>`);
/** ώρες στη σειρά: σύμβολο, γραμμή θερμοκρασίας, βροχή, μποφόρ */
function hoursHtml(l) {
  if (!l.length) return '';
  const ts = l.map((x) => x.t), lo = Math.min(...ts), hi = Math.max(...ts), y = (t) => 26 + (H - 34) * (1 - (t - lo) / Math.max(1, hi - lo)), pts = l.map((x, i) => `${i * W + W / 2},${y(x.t).toFixed(1)}`);
  return `<div class="wx-h"><div style="width:${l.length * W}px"><svg width="${l.length * W}" height="${H}" aria-hidden="true"><polyline points="${pts.join(' ')}"/>${pts.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="3"/>`).join('')}</svg>
    ${l.map((x, i) => `<div style="width:${W}px"><span class="small muted">${x.h.slice(11)}:00</span><span class="wx-e">${x.icon}</span><span class="wx-t"><b style="top:${(y(x.t) - 25).toFixed(1)}px">${Math.round(x.t)}°</b></span><span class="wx-r">${x.pop >= 10 ? `${Math.round(x.pop)}%` : ''}</span>${wind(x.b, x.g)}</div>`).join('')}</div></div>`;
}
export default {
  live: true,
  html() {
    const l = tabs(), p = current(), f = p && WX.forecast(p), n = p && WX.now(p);
    const head = `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span><button class="btn sm" data-wxset>Περιοχές</button></div>
      ${l.length > 1 ? `<div class="chips" style="margin-bottom:12px">${l.map((x) => `<button class="chip ${x === p || x.key === p.key ? 'on' : ''}" data-p="${esc(x.key)}">${esc(x.name)}</button>`).join('')}</div>` : ''}`;
    if (!p) return `${head}<div class="card muted">Διάλεξε περιοχή</div>`;
    if (!f) return `${head}<div class="card"><div class="row"><span class="grow muted">${failed === p.key ? 'Δεν ήρθε η πρόγνωση' : 'Φορτώνει…'}</span>${failed === p.key ? '<button class="btn sm" data-again>Ξανά</button>' : ''}</div></div>`;
    const d = f.days.find((x) => x.d === day) || f.days[0], isToday = d.d === f.today, at = new Date(f.at);
    return `${head}
    ${n ? `<div class="wx pg ${n.sky ? layer(n) : ''}">${n.sky ? '<i class="wx-fall" aria-hidden="true"></i>' : ''}<span class="wx-i">${n.icon}</span><span class="grow"><b class="wx-now">${n.t ?? n.max}°</b><br>${esc(p.name)}</span>
      <span class="wx-s">μέγιστη ${n.max}°${n.min != null ? `<br>ελάχιστη ${n.min}°` : ''}${n.b != null ? `<br>${n.b} μποφόρ ${n.from}` : ''}</span></div>` : ''}
    <div class="card" style="padding-left:0;padding-right:0"><div class="mid" style="padding:0 14px 8px">${isToday ? 'Επόμενες ώρες' : dShort(d.d)}</div>${hoursHtml(f.hours(d.d)) || '<div class="muted" style="padding:0 14px">Χωρίς στοιχεία ανά ώρα</div>'}
      <div class="small muted" style="padding:8px 14px 0">Κάτω: πιθανότητα βροχής και μποφόρ. Το βέλος δείχνει προς τα πού φυσάει.</div></div>
    <div class="list">${f.days.map((x) => `<div class="item wx-d ${x === d ? 'on' : ''}" data-d="${x.d}"><span class="wx-n">${x.d === f.today ? 'Σήμερα' : dShort(x.d)}</span><span class="wx-e">${x.icon}</span><span class="wx-r">${x.pop >= 10 ? `${Math.round(x.pop)}%` : ''}</span><span class="grow">${wind(x.b, x.g)} <span class="small muted">${x.b != null ? `μποφόρ ${WX.from(x.g)}` : ''}</span></span><span class="muted">${x.min == null ? '' : `${Math.round(x.min)}°`}</span><b>${Math.round(x.max)}°</b></div>`).join('')}</div>
    <div class="small muted center" style="margin-top:10px">${failed === p.key ? 'Δεν ανανεώθηκε τώρα · ' : ''}${at.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false })} · <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" style="color:inherit">Open-Meteo</a></div>`;
  },
  mount(root, _p, ui) {
    root.querySelector('[data-back]').addEventListener('click', () => ui.back());
    root.querySelector('[data-wxset]').addEventListener('click', () => weatherSheet(ui));
    root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { sel = b.dataset.p; day = ''; ui.render(); }));
    root.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { day = b.dataset.d; ui.render(); }));
    const p = current(); if (!p) return;
    const go = () => WX.loadFor(p).then((x) => { failed = ''; return x; }, () => { const was = failed; failed = p.key; return was !== p.key; }).then((x) => { if (x && /^#\/weather/.test(location.hash)) ui.refresh(); });
    root.querySelector('[data-again]')?.addEventListener('click', () => { failed = ''; ui.render(); });
    if (failed !== p.key) go();
  },
};

export function weatherSheet(ui) {
  sheet(`<div class="mid">Καιρός</div>
    <label class="row" style="margin-top:12px;gap:10px"><input type="checkbox" data-here style="width:auto" ${WX.hereOn() ? 'checked' : ''}><b>Εκεί που βρίσκομαι</b></label>
    <div data-mine></div>
    <label class="f" style="margin-top:10px"><span>Νέα περιοχή</span><input data-q autocomplete="off"></label>
    <div class="list" data-res></div>
    ${WX.place()?.off ? '' : '<button class="btn ghost" data-off>Χωρίς καιρό</button>'}`, (el, close) => {
    const q = el.querySelector('[data-q]'), res = el.querySelector('[data-res]'), box = el.querySelector('[data-mine]'); let tm = null, n = 0, list = [];
    const draw = () => { WX.mark(); ui.render(); };
    const mine = () => {
      const l = WX.places();
      box.innerHTML = l.length ? `<div class="list" style="margin-top:12px">${l.map((x, i) => `<div class="item"><div class="grow"><div class="t">${esc(x.name)}</div>${i ? '' : `<div class="s">${WX.hereOn() ? 'στην Αρχική, όταν δεν βρίσκει πού είσαι' : 'στην Αρχική'}</div>`}</div>${i ? `<button class="btn sm ghost" data-up="${i}" style="width:auto;margin:0">Στην Αρχική</button>` : ''}<button class="btn sm ghost" data-rm="${i}" title="Αφαίρεση" style="width:auto;margin:0">✕</button></div>`).join('')}</div>` : '';
    };
    mine();
    box.addEventListener('click', async (e) => {
      const up = e.target.closest('[data-up]')?.dataset.up, rm = e.target.closest('[data-rm]')?.dataset.rm, l = WX.places();
      if (up) l.unshift(...l.splice(Number(up), 1)); else if (rm) l.splice(Number(rm), 1); else return;
      await WX.setPlaces(l); mine(); draw();
    });
    el.querySelector('[data-here]').addEventListener('change', async (e) => {
      const c = e.target; sel = ''; if (!c.checked) { WX.hereOff(); mine(); draw(); return; }
      c.disabled = true;
      try { await WX.useHere(); draw(); ui.toast('Δείχνει τον καιρό εκεί που βρίσκεσαι ✓'); }
      catch (err) { c.checked = false; ui.toast({ apk: 'Θέλει τη νέα έκδοση της εφαρμογής του κινητού', denied: 'Δεν δόθηκε άδεια για την τοποθεσία' }[err.code] || 'Δεν βρέθηκε η τοποθεσία. Είναι ανοιχτή στο κινητό;', 4000); }
      c.disabled = false; mine();
    });
    const msg = (t) => { list = []; res.innerHTML = t ? `<div class="item muted">${t}</div>` : ''; };
    q.addEventListener('input', () => {
      clearTimeout(tm); const k = ++n, t = q.value.trim(); if (t.length < 2) { msg(''); return; }
      tm = setTimeout(async () => {
        try {
          const l = await WX.find(t); if (k !== n) return; if (!l.length) { msg('Δεν βρέθηκε'); return; }
          list = l; res.innerHTML = l.map((x, i) => `<div class="item" data-i="${i}"><div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.sub)}</div></div></div>`).join('');
        } catch (_) { if (k === n) msg('Δεν απαντά, δοκίμασε ξανά'); }
      }, 400);
    });
    res.addEventListener('click', async (e) => {
      const x = list[e.target.closest('[data-i]')?.dataset.i]; if (!x) return; const p = { name: x.name, lat: x.lat, lon: x.lon };
      await WX.setPlaces([...WX.places().filter((y) => WX.where(y) !== WX.where(p)), p]); sel = WX.where(p); day = ''; close(); draw();
    });
    el.querySelector('[data-off]')?.addEventListener('click', async () => { await WX.setPlace({ off: 1 }); close(); WX.mark(); if (/^#\/weather/.test(location.hash)) ui.go('#/'); else ui.render(); });
  });
}
