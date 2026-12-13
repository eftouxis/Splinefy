// ✂️ Φωτογραφία: περιστροφή και περικοπή πριν ανέβει (έγγραφα υγείας κ.ά.). editPhoto(file) → Promise<File|null>
import { sheet } from './lessons/ui.js';

const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => { res(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => rej(new Error('Δεν διαβάστηκε η εικόνα')); i.src = u; });
/** source (image or canvas) turned by 90° steps → canvas */
function turned(img, q) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height; const c = document.createElement('canvas');
  c.width = q % 2 ? h : w; c.height = q % 2 ? w : h; const x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate((q * Math.PI) / 2); x.drawImage(img, -w / 2, -h / 2); return c;
}

export async function editPhoto(file, { title = 'Φωτογραφία', max = 2400 } = {}) {
  let img; try { img = await loadImg(file); } catch { return file; }
  return new Promise((resolve) => {
    let q = 0, src = turned(img, 0), crop = null, done = false;   // crop: in source pixels {x, y, w, h}
    const close = sheet(`<div class="row"><div class="mid grow">✂️ ${title}</div></div>
      <div class="small muted" style="margin:2px 2px 8px">Σύρε τις γωνίες για να κρατήσεις μόνο ό,τι χρειάζεσαι.</div>
      <div data-wrap style="touch-action:none;user-select:none;display:flex;justify-content:center"><canvas data-cv style="border-radius:8px;max-width:100%"></canvas></div>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn" data-rl style="margin:0">⟲</button><button class="btn" data-rr style="margin:0">⟳</button><button class="btn" data-all style="margin:0">Όλη</button></div>
      <button class="btn primary" data-ok>✓ Χρήση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, cl) => {
      const cv = el.querySelector('[data-cv]'), ctx = cv.getContext('2d'); let s = 1;
      const full = () => ({ x: 0, y: 0, w: src.width, h: src.height });
      const fit = () => {
        const W = Math.min(el.clientWidth - 32, 560), Hm = Math.max(220, window.innerHeight * 0.55);
        s = Math.min(W / src.width, Hm / src.height); cv.width = Math.round(src.width * s); cv.height = Math.round(src.height * s);
      };
      const draw = () => {
        ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(src, 0, 0, cv.width, cv.height);
        const r = { x: crop.x * s, y: crop.y * s, w: crop.w * s, h: crop.h * s };
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fillRect(0, 0, cv.width, r.y); ctx.fillRect(0, r.y + r.h, cv.width, cv.height - r.y - r.h); ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, cv.width - r.x - r.w, r.h);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.beginPath();
        for (const k of [1, 2]) { ctx.moveTo(r.x + (r.w * k) / 3, r.y); ctx.lineTo(r.x + (r.w * k) / 3, r.y + r.h); ctx.moveTo(r.x, r.y + (r.h * k) / 3); ctx.lineTo(r.x + r.w, r.y + (r.h * k) / 3); } ctx.stroke();
        ctx.fillStyle = '#fff'; const L = 18, T = 4;
        for (const [cx, cy, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w, r.y, -1, 1], [r.x, r.y + r.h, 1, -1], [r.x + r.w, r.y + r.h, -1, -1]]) { ctx.fillRect(dx > 0 ? cx : cx - L, dy > 0 ? cy : cy - T, L, T); ctx.fillRect(dx > 0 ? cx : cx - T, dy > 0 ? cy : cy - L, T, L); }
      };
      const reset = () => { src = turned(img, q); crop = full(); fit(); draw(); };
      reset();
      // drag: a corner (or an edge) resizes, inside moves
      let drag = null;
      const pt = (e) => { const b = cv.getBoundingClientRect(); return { x: ((e.clientX - b.left) * (cv.width / b.width)) / s, y: ((e.clientY - b.top) * (cv.height / b.height)) / s }; };
      cv.addEventListener('pointerdown', (e) => {
        const p = pt(e), tol = 30 / s, c = crop; const nx = Math.abs(p.x - c.x) < tol ? 'l' : Math.abs(p.x - (c.x + c.w)) < tol ? 'r' : '', ny = Math.abs(p.y - c.y) < tol ? 't' : Math.abs(p.y - (c.y + c.h)) < tol ? 'b' : '';
        const inX = p.x > c.x - tol && p.x < c.x + c.w + tol, inY = p.y > c.y - tol && p.y < c.y + c.h + tol;
        let mode = (inY ? nx : '') + (inX ? ny : '');
        if (!mode && p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) mode = 'm';
        if (!mode) return;
        drag = { mode, p, c: { ...c } }; cv.setPointerCapture(e.pointerId); e.preventDefault();
      });
      cv.addEventListener('pointermove', (e) => {
        if (!drag) return; const p = pt(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y, o = drag.c, W = src.width, H = src.height, mn = Math.min(W, H) * 0.06;
        let { x, y, w, h } = o;
        if (drag.mode === 'm') { x = Math.min(Math.max(0, o.x + dx), W - o.w); y = Math.min(Math.max(0, o.y + dy), H - o.h); }
        else {
          if (drag.mode.includes('l')) { x = Math.min(Math.max(0, o.x + dx), o.x + o.w - mn); w = o.x + o.w - x; }
          if (drag.mode.includes('r')) w = Math.min(Math.max(mn, o.w + dx), W - o.x);
          if (drag.mode.includes('t')) { y = Math.min(Math.max(0, o.y + dy), o.y + o.h - mn); h = o.y + o.h - y; }
          if (drag.mode.includes('b')) h = Math.min(Math.max(mn, o.h + dy), H - o.y);
        }
        crop = { x, y, w, h }; draw();
      });
      const up = () => { drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      el.querySelector('[data-rl]').onclick = () => { q = (q + 3) % 4; reset(); };
      el.querySelector('[data-rr]').onclick = () => { q = (q + 1) % 4; reset(); };
      el.querySelector('[data-all]').onclick = () => { crop = full(); draw(); };
      el.querySelector('[data-no]').onclick = () => { cl(); };
      el.querySelector('[data-ok]').onclick = () => {
        const k = Math.min(1, max / Math.max(crop.w, crop.h)); const out = document.createElement('canvas');
        out.width = Math.round(crop.w * k); out.height = Math.round(crop.h * k);
        out.getContext('2d').drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
        out.toBlob((b) => { done = true; cl(); resolve(b ? new File([b], (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', 0.88);
      };
      // closed any other way (back, tap outside) = cancel
      const bg = el.closest('.sheet-bg'); new MutationObserver((_, ob) => { if (!bg.isConnected) { ob.disconnect(); if (!done) resolve(null); } }).observe(document.body, { childList: true });
    });
    void close;
  });
}
