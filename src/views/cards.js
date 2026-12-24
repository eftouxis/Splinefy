// #/cards — Κάρτες (QR / barcodes) · #/cards/<id> ανοίγει μία · #/cards/pin/<N> η «📌 N» του καθενός (συντόμευση στο κινητό)
import { PB, tou } from '../who.js';
import { esc } from '../util.js';
import * as store from '../store.js';
import * as K from '../cards.js';
import * as B from '../barcode.js';
import * as CI from '../codeimg.js';
import { sheet } from './lessons/ui.js';

let ui = null, q = '', show = '', showArch = false, fixed = false;
const me = () => store.state.user;
const ownerTxt = (c) => (!c.who ? '👥 Κοινή' : c.who === me() ? '👤 Δική μου' : `🧑 ${c.who}`);
/** εικονίδιο: εικόνα · emoji · πρώτο γράμμα */
const iconHtml = (c, sz = 40) => (c.icon ? `<img src="${esc(c.icon)}" alt="" style="width:${sz}px;height:${sz}px;object-fit:contain;border-radius:8px;background:#fff">` : `<div style="width:${sz}px;height:${sz}px;border-radius:8px;background:rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${c.emo ? Math.round(sz * 0.6) : Math.round(sz * 0.45)}px">${esc(c.emo || (c.name || '?').trim()[0] || '?')}</div>`);
let lock = null;
const wake = async (on) => { try { if (on && !lock && navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); if (!on && lock) { await lock.release(); lock = null; } } catch (_) { lock = null; } };

const tile = (c) => { const bg = c.color || '#5b6b7a', fg = K.ink(bg);
  return `<button type="button" class="card" data-c="${esc(c.id)}" style="margin:0;padding:0;overflow:hidden;border:0;text-align:left;cursor:pointer;${c.arch ? 'opacity:.55' : ''}">
    <div style="background:${esc(bg)};color:${fg};padding:12px 12px 10px;min-height:64px;display:flex;align-items:center;gap:10px">
      ${iconHtml(c)}
      <div style="font-weight:700;font-size:15px;line-height:1.2;word-break:break-word">${esc(c.name)}</div></div>
    <div class="small muted" style="padding:6px 12px 8px;display:flex;gap:6px">${c.star ? '⭐' : ''}${K.pinOf(c) ? `📌${K.pinOf(c)}` : ''}${K.widOf(c) ? '📲' : ''}<span class="grow">${esc(ownerTxt(c))}</span><span>${c.fmt === 'QR_CODE' ? '▦' : '║▌'}</span></div></button>`; };

/** η κάρτα σε όλη την οθόνη, λευκό φόντο, οθόνη ανοιχτή */
export function showCard(c, u = ui) {
  ui = u || ui; let code = ''; try { code = B.svg(c.code, c.fmt); } catch (e) { code = `<div class="card" style="color:var(--red)">Δεν ζωγραφίζεται: ${esc(e.message)}</div>`; }
  K.opened(c); wake(true);
  const bg = c.color || '#5b6b7a';
  sheet(`<div style="margin:-16px -16px 0;padding:14px 16px;background:${esc(bg)};color:${K.ink(bg)};border-radius:18px 18px 0 0;display:flex;align-items:center;gap:10px">
      ${iconHtml(c, 36)}<b class="grow" style="font-size:19px">${esc(c.name)}</b><button class="btn sm ghost" data-x style="width:auto;color:inherit">✕</button></div>
    <div style="background:#fff;padding:${c.fmt === 'QR_CODE' ? '18px 12%' : '28px 4px'};margin:0 -16px">${code}</div>
    <div style="text-align:center;font:600 17px ui-monospace,monospace;letter-spacing:1px;word-break:break-all;margin:6px 0 4px;color:#111;background:#fff;margin:0 -16px;padding:0 16px 16px">${esc(c.code.length > 60 ? c.code.slice(0, 60) + '…' : c.code)}</div>
    ${c.note ? `<div class="small" style="margin-top:10px">📝 ${esc(c.note)}</div>` : ''}
    <div class="small muted" style="margin:10px 2px">Η οθόνη μένει ανοιχτή. Αν δεν διαβάζει, ανέβασε τη φωτεινότητα.</div>
    <button class="btn" data-edit>✏️ Αλλαγές</button>`, (el, close) => {
    // όπως κι αν κλείσει (✕, έξω, «πίσω» του κινητού): η οθόνη σβήνει κανονικά. Το ιστορικό το χειρίζεται το sheet() — όχι replaceState εδώ,
    // γιατί χαλούσε τη θέση του φύλλου και το «πίσω» ξαναγύριζε στο #/cards/pin/N → η κάρτα ξανάνοιγε
    const bgEl = el.parentElement, close0 = bgEl._close; bgEl._close = () => { wake(false); close0(); };
    el.parentElement.addEventListener('click', (e) => { if (e.target === el.parentElement) wake(false); });
    el.querySelector('[data-x]').onclick = () => { wake(false); close(); };
    el.querySelector('[data-edit]').onclick = () => { wake(false); close(); editSheet(c); };
  });
}

function editSheet(c = null) {
  const people = K.people(); const mine = K.mySpace();
  let fmt = c?.fmt || 'QR_CODE', who = c ? c.who || '' : me(), pin = c ? K.pinOf(c) || 0 : 0, icon = c?.icon || null, emo = c?.emo || null;
  sheet(`<div class="mid">${c ? 'Κάρτα' : 'Νέα κάρτα'}</div>
    <label class="f" style="margin-top:10px"><span>Όνομα</span><input name="name" value="${esc(c?.name || '')}" placeholder="π.χ. Γυμναστήριο, Βρεφικός, ΑΒ"></label>
    <label class="f"><span>Κωδικός (αυτό που κρύβει το QR / ο αριθμός κάτω από το barcode)</span><textarea name="code" rows="2">${esc(c?.code || '')}</textarea></label>
    <div class="grid2" style="margin:-4px 0 12px">${navigator.mediaDevices?.getUserMedia ? '<button type="button" class="btn" data-scan>📷 Κάμερα</button>' : ''}
      <label class="btn" style="text-align:center">🖼 Από φωτογραφία<input type="file" accept="image/*" data-photo hidden></label></div>
    <div class="grid2"><label class="f"><span>Τύπος</span><select name="fmt">${B.TYPES.map(([v, l]) => `<option value="${v}" ${v === fmt ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f"><span>Χρώμα</span><input type="color" name="color" value="${esc(c?.color || '#5b6b7a')}" style="height:44px;padding:4px"></label></div>
    <div data-prev style="background:#fff;padding:10px;border-radius:12px;margin-bottom:12px;max-width:260px"></div>
    <label class="f"><span>Ποιανού είναι</span><div class="chips" data-who>${people.map((p) => `<button type="button" class="chip ${p === who ? 'on' : ''}" data-val="${esc(p)}">${p === me() ? '👤' : '🧑'} ${esc(p)}</button>`).join('')}<button type="button" class="chip ${!who ? 'on' : ''}" data-val="">👥 Κοινή</button></div></label>
    <div class="small muted" data-whotxt style="margin:-6px 2px 12px"></div>
    <label class="f"><span>Εικονίδιο</span><div class="row" style="gap:8px;flex-wrap:wrap"><div data-iconprev></div>
      <label class="btn sm" style="width:auto">🖼 Εικόνα<input type="file" accept="image/*" data-iconfile hidden></label>
      <input data-emo value="${esc(emo || '')}" placeholder="ή emoji 🏋️" maxlength="4" style="width:110px">
      <button type="button" class="btn sm ghost" data-iconx style="width:auto">✕ Χωρίς</button></div></label>
    <label class="f"><span>📌 Συντόμευση στο κινητό</span><div class="seg" data-pin>${[0, 1, 2, 3].map((n) => `<button type="button" data-val="${n}" class="${n === pin ? 'on' : ''}">${n ? `📌 ${n}` : '—'}</button>`).join('')}</div></label>
    <div class="small muted" style="margin:-6px 2px 12px">Πατάς παρατεταμένα το εικονίδιο του Splinefy → «Κάρτα ${pin || 'N'}» → σύρ' την στην οθόνη. Ανοίγει κατευθείαν αυτή η κάρτα. Κάθε άτομο έχει τις δικές του.</div>
    <label class="f"><span>Σημείωση</span><input name="note" value="${esc(c?.note || '')}" placeholder="π.χ. PIN, ισχύει ως…"></label>
    <div class="row small" style="gap:14px;margin:0 2px 12px"><label class="row" style="gap:6px"><input type="checkbox" name="star" style="width:auto" ${c?.star ? 'checked' : ''}> ⭐ Πάνω πάνω</label>
      <label class="row" style="gap:6px"><input type="checkbox" name="arch" style="width:auto" ${c?.arch ? 'checked' : ''}> 🗄 Στο αρχείο</label></div>
    <button class="btn primary" data-ok>Αποθήκευση</button>
    ${c ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const qq = (n) => el.querySelector(`[name=${n}]`);
    const prev = () => { fmt = qq('fmt').value; const v = qq('code').value.trim(); const box = el.querySelector('[data-prev]');
      if (!v) { box.innerHTML = '<div class="small muted">Εδώ θα δεις τον κωδικό</div>'; return; }
      try { box.innerHTML = B.svg(v, fmt); } catch (e) { box.innerHTML = `<div class="small" style="color:var(--red)">${esc(e.message)}</div>`; } };
    const privVis = () => { el.querySelector('[data-whotxt]').textContent = !who ? 'Τη βλέπετε και οι δύο.' : who === me() ? (mine ? 'Μόνο εσύ — δεν φτάνει καθόλου στη συσκευή του άλλου.' : 'Δική σου.') : `Τη βλέπει ${who === PB ? 'η' : 'ο'} ${who}· εσύ τη βρίσκεις με το φίλτρο «🧑 ${who}».`; };
    const iconPrev = () => { el.querySelector('[data-iconprev]').innerHTML = iconHtml({ icon, emo, name: qq('name').value || c?.name }, 40); };
    iconPrev(); qq('name').addEventListener('input', iconPrev);
    el.querySelector('[data-iconfile]').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; const u = await K.tinyIcon(f); if (u) { icon = u; emo = null; el.querySelector('[data-emo]').value = ''; iconPrev(); } else ui.toast('Δεν διαβάστηκε η εικόνα'); });
    el.querySelector('[data-emo]').addEventListener('input', (e) => { emo = e.target.value.trim() || null; if (emo) icon = null; iconPrev(); });
    el.querySelector('[data-iconx]').addEventListener('click', () => { icon = null; emo = null; el.querySelector('[data-emo]').value = ''; iconPrev(); });
    qq('code').addEventListener('input', prev); qq('fmt').addEventListener('change', prev); prev(); privVis();
    el.querySelectorAll('[data-who] .chip').forEach((b) => b.addEventListener('click', () => { who = b.dataset.val; el.querySelectorAll('[data-who] .chip').forEach((x) => x.classList.toggle('on', x === b)); privVis(); }));
    el.querySelectorAll('[data-pin] button').forEach((b) => b.addEventListener('click', () => { pin = Number(b.dataset.val); el.querySelectorAll('[data-pin] button').forEach((x) => x.classList.toggle('on', x === b)); }));
    const got = (code, f) => {
      qq('code').value = code;
      if (!f || B.TYPES.some(([v]) => v === f)) { if (f) qq('fmt').value = f; prev(); ui.toast('Βρέθηκε ✓'); return; }
      prev(); ui.toast(`Βρέθηκε, αλλά είναι κωδικός ${f.replace('_', ' ')} — δεν μπορώ να τον δείξω ίδιο. Αν η κάρτα έχει και barcode (γραμμές), φωτογράφισε εκείνο.`, 8000);
    };
    el.querySelector('[data-scan]')?.addEventListener('click', () => scan(got));
    el.querySelector('[data-photo]').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      ui.toast('Ψάχνω τον κωδικό…', 8000);
      try { const r = await CI.readPhoto(f); if (r) got(r.code, r.fmt); else ui.toast('Δεν βρέθηκε κωδικός — δοκίμασε πιο κοντά, με φως και χωρίς θάμπωμα', 5000); }
      catch (err) { ui.toast('Δεν διαβάστηκε: ' + err.message, 5000); }
    });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await ui.confirm(`Διαγραφή «${esc(c.name)}»;`, 'Διαγραφή'))) return; await store.del(c._sp, c.id); close(); });
    el.querySelector('[data-ok]').onclick = async () => {
      const v = { name: qq('name').value.trim(), code: qq('code').value.trim(), fmt: qq('fmt').value, color: qq('color').value, note: qq('note').value.trim() || null,
        who: who || null, star: qq('star').checked ? 1 : null, arch: qq('arch').checked ? 1 : null, icon: icon || null, emo: emo || null };
      if (!v.name) { ui.toast('Γράψε όνομα'); return; } if (!v.code) { ui.toast('Γράψε τον κωδικό'); return; }
      try { B.svg(v.code, v.fmt); } catch (e) { ui.toast(e.message, 4000); return; }
      const sp = K.spaceFor(who || null);
      let id = c?.id;
      if (c && sp !== c._sp) id = await store.move(c._sp, sp, { ...c, ...v }); else id = await store.put(c?._sp || sp, c?.id || null, { type: 'card', ...v }) || c?.id;
      const fresh = K.all().find((x) => x.id === id); if (fresh && (K.pinOf(fresh) || 0) !== pin) await K.setPin(fresh, pin);
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
/** σάρωση με την κάμερα (σε κάθε κινητό — και iPhone) */
function scan(done) {
  sheet(`<div class="mid">Σάρωση</div><video data-v playsinline muted style="width:100%;border-radius:12px;background:#000;margin:10px 0"></video><div class="small muted">Στόχευσε τον κωδικό, γέμισε με αυτόν το μεγαλύτερο μέρος της εικόνας. Αν δυσκολεύεται, «Από φωτογραφία».</div><button class="btn ghost" data-no>Άκυρο</button>`, async (el, close) => {
    let stream = null, on = true; const stop = () => { on = false; stream?.getTracks().forEach((t) => t.stop()); close(); };
    el.querySelector('[data-no]').onclick = stop; el.parentElement.addEventListener('click', (e) => { if (e.target === el.parentElement) stop(); });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
      const tr = stream.getVideoTracks()[0];
      try { if (tr.getCapabilities?.().focusMode?.includes('continuous')) await tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (_) { /* */ }
      const v = el.querySelector('[data-v]'); v.srcObject = stream; await v.play();
      const loop = async () => { if (!on) return; try { const r = await CI.readFrame(v); if (r && on) { done(r.code, r.fmt); stop(); return; } } catch (_) { /* */ } setTimeout(loop, 150); }; loop();
    } catch (e) { ui.toast('Δεν άνοιξε η κάμερα: ' + e.message, 4000); stop(); }
  });
}
/** 📲 ποιες κάρτες μπαίνουν στο widget του κινητού και με ποια σειρά (η καθεμία ανοίγει με ένα πάτημα) */
function widSheet() {
  let ids = K.widCards().map((c) => c.id);
  const pool = () => K.sorted(K.all().filter((c) => !c.arch && K.visible(c, '')), 'name');
  const nm = (c) => `${c.emo ? c.emo + ' ' : ''}${c.name || 'Κάρτα'}`;
  const body = () => { const by = new Map(K.all().map((c) => [c.id, c])); const on = ids.map((id) => by.get(id)).filter(Boolean); const rest = pool().filter((c) => !ids.includes(c.id));
    return `<div class="small muted" style="margin:2px 2px 8px">Στο widget (${on.length}/${K.WID_MAX}) — οι 3 πρώτες δίπλα στο «Έξοδο», οι υπόλοιπες από κάτω, 4 ανά σειρά:</div>
      <div class="list">${on.length ? on.map((c, i) => `<div class="item"><span class="grow">${i + 1}. ${esc(nm(c))}</span>
        <button type="button" class="btn sm ghost" data-up="${i}" style="width:auto" ${i ? '' : 'disabled'}>▲</button><button type="button" class="btn sm ghost" data-dn="${i}" style="width:auto" ${i < on.length - 1 ? '' : 'disabled'}>▼</button><button type="button" class="btn sm ghost" data-rm="${esc(c.id)}" style="width:auto">✕</button></div>`).join('') : '<div class="item muted">Καμία ακόμα — πάτα μία από κάτω.</div>'}</div>
      ${rest.length ? `<div class="small muted" style="margin:12px 2px 6px">Πρόσθεσε:</div><div class="chips">${rest.map((c) => `<button type="button" class="chip" data-add="${esc(c.id)}" ${on.length >= K.WID_MAX ? 'disabled' : ''}>＋ ${esc(nm(c))}</button>`).join('')}</div>` : ''}`; };
  sheet(`<div class="mid">📲 Κάρτες στο widget</div><div data-wb>${body()}</div>
    <div class="small muted" style="margin:10px 2px">Στο widget υπάρχει και το 🏠 που ανοίγει την αρχική. Αν δεν χωράνε όλες, μεγάλωσε το widget προς τα κάτω.</div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const redraw = () => { el.querySelector('[data-wb]').innerHTML = body(); };
    el.querySelector('[data-wb]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return;
      const sw = (i, j) => { [ids[i], ids[j]] = [ids[j], ids[i]]; };
      if (b.dataset.add) { if (ids.length < K.WID_MAX) ids.push(b.dataset.add); } else if (b.dataset.rm) ids = ids.filter((x) => x !== b.dataset.rm);
      else if (b.dataset.up) sw(+b.dataset.up, +b.dataset.up - 1); else if (b.dataset.dn) sw(+b.dataset.dn, +b.dataset.dn + 1); else return;
      redraw(); });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { await K.setWid(ids); close(); ui.toast('Το widget ενημερώνεται σε λίγα δευτερόλεπτα ✓', 3000); };
  });
}
/** εισαγωγή από Catima: διαλέγεις ποιες και ποιανού είναι, πριν αποθηκευτούν */
function importSheet(list) {
  const people = K.people(); const mine = K.mySpace();
  list.forEach((c) => { c.keep = !c.arch; c.who = c.who ?? null; c.priv = false; });
  const row = (c, i) => `<div class="item" style="display:block;${c.keep ? '' : 'opacity:.5'}"><div class="row"><input type="checkbox" data-keep="${i}" ${c.keep ? 'checked' : ''} style="width:auto">
      <span style="width:14px;height:14px;border-radius:4px;background:${esc(c.color || '#888')};display:inline-block"></span><b class="grow">${esc(c.name)}</b><span class="small muted">${c.arch ? 'αρχείο' : ''}</span></div>
    <div class="chips" style="margin-top:6px">${people.map((p) => `<button type="button" class="chip ${c.who === p ? 'on' : ''}" data-iw="${i}|${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="chip ${!c.who ? 'on' : ''}" data-iw="${i}|">👥 Κοινή</button>
</div></div>`;
  sheet(`<div class="mid">Εισαγωγή από Catima</div><div class="small muted" style="margin:4px 2px 10px">Βρέθηκαν ${list.length}. Διάλεξε ποιες θέλεις και ποιανού είναι (αλλάζει και αργότερα). Οι δικές σου μένουν μόνο σε σένα.</div>
    <div class="list" data-ilist>${list.map(row).join('')}</div><button class="btn primary" data-ok style="margin-top:10px">Εισαγωγή</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const redraw = () => { el.querySelector('[data-ilist]').innerHTML = list.map(row).join(''); bind(); };
    const bind = () => {
      el.querySelectorAll('[data-keep]').forEach((b) => b.addEventListener('change', () => { list[b.dataset.keep].keep = b.checked; redraw(); }));
      el.querySelectorAll('[data-iw]').forEach((b) => b.addEventListener('click', () => { const [i, p] = b.dataset.iw.split('|'); list[i].who = p || null; if (p !== me()) list[i].priv = false; redraw(); }));
    }; bind();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { const n = await K.importCards(list); close(); ui.toast(`Μπήκαν ${n} κάρτες ✓`, 4000); };
  });
}

export default {
  live: true, keepScroll: true,
  html(p) {
    const sm = (() => { try { return localStorage.getItem('cardsSort') || 'freq'; } catch (_) { return 'freq'; } })();
    const all = K.sorted(K.all(), sm);
    const has = (c) => (show === 'mine' ? c.who === me() : show === 'shared' ? !c.who : show ? c.who === show : K.visible(c, show));
    const tok = K.nrm(q).split(/\s+/).filter(Boolean);
    const l = all.filter((c) => has(c) && (!tok.length || tok.every((t) => K.nrm(`${c.name} ${c.note || ''} ${c.who || 'κοινη'}`).includes(t))));
    const act = l.filter((c) => !c.arch), arch = l.filter((c) => c.arch);
    const others = [...new Set(all.map((c) => c.who).filter((w) => w && w !== me()))];
    const chips = all.length ? `<div class="chips" style="margin-bottom:10px">${[['', 'Όλες'], ['mine', '👤 Δικές μου'], ...others.map((o) => [o, `🧑 ${o}`]), ['shared', '👥 Κοινές']].map(([v, t]) => `<button class="chip ${show === v ? 'on' : ''}" data-show="${esc(v)}">${esc(t)}</button>`).join('')}</div>` : '';
    const sorts = all.length > 1 ? `<div class="row small" style="gap:6px;margin:-2px 0 10px;flex-wrap:wrap"><span class="muted">Σειρά:</span>${K.SORTS.map(([v, t]) => `<button class="chip ${sm === v ? 'on' : ''}" data-sort="${v}" style="margin:0">${t}</button>`).join('')}</div>` : '';
    const grid = (x) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${x.map(tile).join('')}</div>`;
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span>${all.length ? '<button class="btn sm" data-wid style="width:auto">📲 Widget</button>' : ''}<button class="btn sm primary" data-new style="width:auto">+ Κάρτα</button></div>
      ${all.length > 6 ? `<div class="h-search"><input data-q value="${esc(q)}" placeholder="Αναζήτηση κάρτας…" autocomplete="off">${q ? '<button data-qx>✕</button>' : ''}</div>` : ''}${chips}${sorts}
      ${all.length ? (act.length ? grid(act) : `<div class="card muted center">Καμία κάρτα εδώ.</div>`) : `<div class="card"><b>QR και barcodes σε ένα σημείο</b><div class="small muted" style="margin:6px 0 10px">Κάρτες πόντων, γυμναστήριο, σταθμός, εισιτήρια — δικές σου, ${tou(PB)} ή κοινές. Πρόσθεσε μία με «+ Κάρτα» ή φέρε όλες από το Catima.</div></div>`}
      ${arch.length ? `<button class="btn ghost" data-arch style="margin-top:10px">🗄 Αρχείο (${arch.length}) ${showArch ? '▴' : '▾'}</button>${showArch ? grid(arch) : ''}` : ''}
      <label class="btn" style="width:100%;margin-top:14px">📥 Εισαγωγή από Catima (.zip ή .csv)<input type="file" accept=".zip,.csv,application/zip,text/csv" data-imp hidden></label>`;
  },
  mount(root, p, u) {
    ui = u;
    if (!fixed) { fixed = true; K.fixPrivate().then((n) => { if (n) u.toast(`${n} δικές σου κάρτες πήγαν στον προσωπικό σου χώρο — δεν τις βλέπει πια ο άλλος`, 5000); }); }
    root.querySelector('[data-back]').addEventListener('click', () => u.go('#/apps'));
    root.querySelector('[data-new]').addEventListener('click', () => editSheet());
    root.querySelector('[data-wid]')?.addEventListener('click', () => widSheet());
    root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { const c = K.all().find((x) => x.id === b.dataset.c); if (c) showCard(c); }));
    root.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => { try { localStorage.setItem('cardsSort', b.dataset.sort); } catch (_) { /* */ } u.render(); }));
    root.querySelectorAll('[data-show]').forEach((b) => b.addEventListener('click', () => { show = b.dataset.show; u.render(); }));
    root.querySelector('[data-arch]')?.addEventListener('click', () => { showArch = !showArch; u.render(); });
    const inp = root.querySelector('[data-q]');
    if (inp) { let tm; inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { q = inp.value.trim(); const pos = inp.selectionStart; u.render(); const ni = document.querySelector('[data-q]'); ni?.focus(); ni?.setSelectionRange(pos, pos); }, 200); }); }
    root.querySelector('[data-qx]')?.addEventListener('click', () => { q = ''; u.render(); });
    root.querySelector('[data-imp]').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return; try { const l = await K.readFile(f); if (!l.length) throw new Error('Δεν βρέθηκαν κάρτες'); importSheet(l); } catch (er) { u.toast(er.message, 5000); } e.target.value = '';
    });
    // άνοιγμα κατευθείαν: #/cards/pin/N ή #/cards/<id>
    if (p[0] && !document.querySelector('.sheet-bg')) {
      try { history.replaceState(history.state, '', '#/cards'); } catch (_) { /* */ }   // μία φορά: το «πίσω» / ✕ γυρίζει στις Κάρτες και δεν την ξανανοίγει
      const c = p[0] === 'pin' ? K.byPin(p[1]) : K.all().find((x) => x.id === p[0]);
      if (c) showCard(c, u); else if (p[0] === 'pin') u.toast(`Δεν έχεις ορίσει κάρτα για το 📌 ${p[1]} — άνοιξε μια κάρτα → Αλλαγές → Συντόμευση`, 6000);
    }
  },
};
