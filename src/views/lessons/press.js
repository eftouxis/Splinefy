// Παρατεταμένο πάτημα στο όνομα ενός μαθητή, όπου κι αν φαίνεται → κατευθείαν η επεξεργασία του. Το απλό πάτημα μένει όπως ήταν.
import * as L from '../../lessons.js';

const HOLD = 450, MOVE = 10;
const ROWS = '[data-hold], [data-stu], [data-gostu], [data-lesson], [data-go^="#/lessons/s/"], [data-nav^="#/lessons/s/"], a[href^="#/lessons/s/"]';
/** ο μαθητής κάτω από το δάχτυλο: { el, id } ή null (τα κουμπιά μέσα στη γραμμή κρατάνε τη δική τους δουλειά) */
function under(target) {
  const el = target.closest?.(ROWS); if (!el) return null;
  const inner = target.closest('button, input, select, textarea, label'); if (inner && el.contains(inner)) return null;
  const { hold, stu, gostu, lesson, go, nav } = el.dataset;
  const id = hold || stu || gostu || lesson?.split('|')[0] || (go || nav || el.getAttribute('href') || '').split('/s/')[1];
  return id && L.hasLessons() && L.student(id) ? { el, id } : null;
}

export function bindPress(ui) {
  let timer = null, x0 = 0, y0 = 0, fired = false;
  const stop = () => { clearTimeout(timer); timer = null; };
  document.addEventListener('pointerdown', (e) => {
    stop(); fired = false;
    if (!e.isPrimary || e.button) return;
    const s = under(e.target); if (!s) return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => {
      timer = null; fired = true;
      try { navigator.vibrate?.(15); } catch (_) { /* */ }
      const bg = s.el.closest('.sheet-bg'); if (bg) (bg._close || (() => bg.remove()))();
      ui.go(`#/lessons/edit/${s.id}`);
    }, HOLD);
  }, true);
  document.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > MOVE) stop(); }, true);
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, stop, true);
  document.addEventListener('scroll', stop, { capture: true, passive: true });
  // όταν σηκώνεται το δάχτυλο, το πάτημα δεν μετράει στη νέα σελίδα· ούτε το μενού του κινητού
  document.addEventListener('click', (e) => { if (!fired) return; fired = false; if (e.detail) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('contextmenu', (e) => { if (fired || (timer && under(e.target))) e.preventDefault(); }, true);
}
