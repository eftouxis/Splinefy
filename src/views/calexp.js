// #/calexp — 💶 Προγραμματισμένα έξοδα από ημερολόγιο: τι αναγνωρίστηκε ως έξοδο, τι έρχεται, και «είναι / δεν είναι έξοδο».
// #/calexp/no/<key> (από την ειδοποίηση «✕ Όχι»): αυτή τη φορά δεν θέλει καταχώρηση.
import { PA, PB, ton } from '../who.js';
import { esc, eur, dShort, today, addDays, readLink } from '../util.js';
import * as X from '../calendar.js';
import * as CE from '../calexp.js';

const hm = (e) => (e.ad ? '' : new Date(e.a).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false }));
export const whenTxt = (e) => { const d = CE.dayOfE(e), t = today(); return `${d === t ? 'σήμερα' : d === addDays(t, 1) ? 'αύριο' : d === addDays(t, -1) ? 'χθες' : dShort(d)}${hm(e) ? ' ' + hm(e) : ''}`; };
const dot = (e) => `<i style="width:10px;height:10px;border-radius:3px;background:${esc(X.color(e))};flex:none;display:inline-block"></i>`;
/** γραμμή «για καταχώρηση»: Α / Β / ✕ (και στην αρχική) */
// ο τίτλος ολόκληρος (σε όσες γραμμές χρειαστεί), τα κουμπιά σε δική τους γραμμή από κάτω
export const payRow = (x) => `<div class="item" style="display:block">
  <div style="display:flex;gap:8px;align-items:baseline">${dot(x.e)}<div style="flex:1;min-width:0"><div style="font-weight:600;white-space:normal;overflow-wrap:anywhere;line-height:1.3">${esc(X.title(x.e))}</div><div class="small muted">${whenTxt(x.e)}</div></div></div>
  <div class="row" style="gap:6px;justify-content:flex-end;margin-top:8px"><span class="small muted grow">Πλήρωσε:</span><button class="btn sm" data-cepay="${esc(x.k)}" data-p="${PA}" style="width:auto">${PA}</button><button class="btn sm" data-cepay="${esc(x.k)}" data-p="${PB}" style="width:auto">${PB}</button><button class="btn sm ghost" data-cedone="${esc(x.k)}" title="Δεν χρειάζεται" style="width:auto">✕</button></div></div>`;
export function bindPay(root, ui) {
  const find = (k) => CE.pending().find((x) => x.k === k) || (() => { const e = CE.findKey(k); return e ? { e, k } : null; })();
  root.querySelectorAll('[data-cepay]').forEach((b) => b.addEventListener('click', () => { const x = find(b.dataset.cepay); if (x) ui.go(CE.formHash(x, b.dataset.p)); }));
  root.querySelectorAll('[data-cedone]').forEach((b) => b.addEventListener('click', async () => { await CE.done(b.dataset.cedone); ui.toast('Εντάξει — δεν θα ρωτήσει ξανά γι᾽ αυτό'); ui.render(); }));
}
/** κάρτα στην αρχική: ό,τι ήρθε η ώρα του και δεν έχει καταχωρηθεί */
export function homeCard() {
  let l = []; try { l = CE.pending(); } catch (_) { return ''; }
  if (!l.length) return '';
  return `<div class="card" style="padding-bottom:6px"><div class="row"><span class="mid grow">💶 Έξοδα από ημερολόγιο <span class="small muted">(${l.length})</span></span><a class="small" href="#/calexp">Όλα</a></div>
    <div class="list" style="margin-top:6px">${l.slice(0, 5).map(payRow).join('')}</div></div>`;
}

let loading = false, err = '';
export default {
  live: true,
  html() {
    if (!X.ready()) return '<div class="card">📅 Χρειάζεται το script του ημερολογίου (Ρυθμίσεις → «Υπενθυμίσεις με email»).</div>';
    const pend = CE.pending(); const { yes, other } = CE.upcoming(60); const no = CE.noList();
    const row = (x) => `<div class="item" style="gap:8px">${dot(x.e)}<span class="grow" style="min-width:0"><span class="t" style="white-space:normal;overflow-wrap:anywhere">${esc(X.title(x.e))}</span><br><span class="small muted">${whenTxt(x.e)} · ${x.lg?.rec ? `<span class="pos">✓ επαναλαμβανόμενο έξοδο «${esc(x.lg.desc)}», δεν θα ρωτήσει</span>` : x.lg ? `<span class="pos">✓ έχει καταχωρηθεί${x.lg.desc ? ` («${esc(x.lg.desc)}» ${eur(x.lg.a)}, ${dShort(x.lg.d)})` : ''}, δεν θα ρωτήσει</span>` : esc(CE.why(x.j))}</span></span>
      <button class="btn sm ghost" data-no="${esc(x.k)}" title="Δεν είναι έξοδο" style="width:auto;flex:none">✕ Όχι έξοδο</button></div>`;
    const orow = (x) => `<div class="item" style="gap:8px">${dot(x.e)}<span class="grow" style="min-width:0"><span class="t" style="white-space:normal;overflow-wrap:anywhere">${esc(X.title(x.e))}</span> <span class="small muted">${whenTxt(x.e)}</span></span>
      <button class="btn sm ghost" data-yes="${esc(x.k)}" style="width:auto;flex:none">＋ Έξοδο</button></div>`;
    const ch = CE.chosen();
    const pick = `<details class="card small" ${ch.length ? '' : 'open'}><summary class="mid" style="cursor:pointer">Ημερολόγιο για έλεγχο: ${ch.length ? esc(ch.map((id) => X.nm(X.cal(id)) || '?').join(', ')) : '<span class="neg">κανένα</span>'}</summary>
      <div class="muted" style="margin:6px 0">Ελέγχει μόνο αυτά (π.χ. το κοινό με ${ton(PB)}). Αν δεν φαίνεται κάποιο, άναψέ το στο ⋮ του Ημερολογίου.</div>
      <div class="list">${X.visible(true).map((c) => `<label class="item" style="gap:12px"><input type="checkbox" data-cecal="${esc(c.id)}" style="width:22px;height:22px;accent-color:${esc(c.col)}" ${ch.includes(c.id) ? 'checked' : ''}><span class="grow">${esc(X.nm(c))}</span></label>`).join('') || '<div class="item muted">—</div>'}</div></details>`;
    if (!ch.length) return `<h2 style="margin-top:4px">💶 Προγραμματισμένα έξοδα από ημερολόγιο</h2>${pick}<div class="card small muted">Διάλεξε ημερολόγιο για να αρχίσει να ρωτάει.</div>`;
    return `<h2 style="margin-top:4px">💶 Προγραμματισμένα έξοδα από ημερολόγιο</h2>${pick}
      ${loading ? '<div class="small muted center">φόρτωση ημερολογίου…</div>' : ''}${err ? `<div class="small neg">${esc(err)}</div>` : ''}
      ${pend.length ? `<div class="card"><div class="mid">Για καταχώρηση</div><div class="list" style="margin-top:6px">${pend.map(payRow).join('')}</div></div>` : ''}
      <div class="card"><div class="mid">Έρχονται <span class="small muted">(${yes.length} · 2 μήνες)</span></div>
        <div class="list" style="margin-top:6px">${yes.map(row).join('') || '<div class="item muted small">Κανένα συμβάν δεν μοιάζει με έξοδο</div>'}</div>
        <div class="small muted" style="margin-top:6px">Στην ώρα του συμβάντος έρχεται ειδοποίηση «ποιος πλήρωσε» και μπαίνει κάρτα στην αρχική. «Όχι έξοδο» / «＋ Έξοδο» ισχύει και για τις επόμενες φορές με τον ίδιο τίτλο.</div></div>
      ${other.length ? `<details class="card"><summary class="mid" style="cursor:pointer">Άλλα συμβάντα <span class="small muted">(${other.length})</span></summary><div class="list" style="margin-top:6px">${other.slice(0, 80).map(orow).join('')}</div></details>` : ''}
      ${no.length ? `<details class="card small"><summary class="muted" style="cursor:pointer">Δεν είναι έξοδα (${no.length})</summary><div class="list" style="margin-top:6px">${no.map((t) => `<div class="item"><span class="grow">${esc(t)}</span><button class="btn sm ghost" data-unno="${esc(t)}" style="width:auto">↶</button></div>`).join('')}</div></details>` : ''}`;
  },
  mount(root, params, ui) {
    const s = params[0] || '';
    if (s.startsWith('no/')) { const { k, ok } = readLink(s.slice(3)); const e = CE.findKey(k);
      if (!ok) { ui.go('#/calexp'); if (e) setTimeout(async () => { if (await ui.confirm(`«${esc(X.title(e))}»: χωρίς καταχώρηση εξόδου αυτή τη φορά;`, 'Ναι', false)) { await CE.done(k); ui.render(); } }, 300); return; }
      CE.done(k).then(() => { ui.toast('Εντάξει, αυτή τη φορά χωρίς καταχώρηση'); ui.go('#/calexp'); }); return; }
    bindPay(root, ui);
    root.querySelectorAll('[data-cecal]').forEach((cb) => cb.addEventListener('change', async () => {
      const ids = [...root.querySelectorAll('[data-cecal]:checked')].map((x) => x.dataset.cecal); await CE.setCals(ids); ui.render(); import('../native.js').then((n) => n.update()).catch(() => {});
    }));
    const all = () => { const u = CE.upcoming(60); return [...u.yes, ...u.other]; };
    root.querySelectorAll('[data-no]').forEach((b) => b.addEventListener('click', async () => { const x = all().find((y) => y.k === b.dataset.no); if (!x) return; await CE.mark(x.e, false); ui.toast(`«${X.title(x.e)}»: δεν είναι έξοδο`); ui.render(); }));
    root.querySelectorAll('[data-yes]').forEach((b) => b.addEventListener('click', async () => { const x = all().find((y) => y.k === b.dataset.yes); if (!x) return; await CE.mark(x.e, true); ui.toast(`«${X.title(x.e)}»: έξοδο ✓`); ui.render(); }));
    root.querySelectorAll('[data-unno]').forEach((b) => b.addEventListener('click', async () => { await CE.unNo(b.dataset.unno); ui.render(); }));
    if (X.ready() && !loading) {
      const t = today(), to = addDays(t, 60);
      if (Date.now() - X.loadedAt(t, to) > 10 * 60000) {
        loading = true; err = '';
        (async () => { try { if (!X.cals.length) await X.loadCals(); await X.fetchRange(addDays(t, -14), to); await CE.loadHist(); } catch (e) { err = e.message || String(e); } loading = false; if (/^#\/calexp/.test(location.hash)) ui.render(); })();
      }
    }
  },
};
