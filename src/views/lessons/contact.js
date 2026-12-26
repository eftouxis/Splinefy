// Μαθήματα: «Σύνδεση με επαφή» στη φόρμα του μαθητή, και για όλους μαζί από τους «Μαθητές»
import { esc } from '../../util.js';
import * as store from '../../store.js';
import * as L from '../../lessons.js';
import { isApp, askContact, getApk } from '../../native.js';
import { readCard, compare, LABELS } from '../../contacts.js';
import { bdayTxt } from '../../namedays.js';
import { sheet } from './ui.js';

export const canLink = () => isApp;
const show = (k, v) => (k === 'bday' ? bdayTxt(v) : v);

function failed(r, ui) {
  if (!r.err) return false;
  if (r.err === 'apk') ui.toast('Θέλει τη νέα έκδοση της εφαρμογής (25)', 9000, { label: 'Λήψη', fn: getApk });
  else if (r.err === 'denied') ui.toast('Χωρίς άδεια για τις επαφές. Ανάβει από τις ρυθμίσεις του κινητού: Εφαρμογές → Splinefy → Άδειες → Επαφές', 7000);
  else if (r.err === 'gone') ui.toast('Η επαφή δεν βρέθηκε σε αυτό το κινητό. Διάλεξέ την ξανά', 5000);
  return true;
}

// ---------- the form ----------
export const linkHtml = (st) => (canLink() ? `<div data-link style="margin:0 0 12px" data-uri="${esc(st?.ck || '')}" data-name="${esc(st?.ckn || '')}"></div>` : '');

/** now() = the fields of the form as they are, fill(k, value) writes one. Returns link(): { ck, ckn } for the save (null = nothing to change) */
export function bindLink(root, st, ui, now, fill) {
  const box = root.querySelector('[data-link]'); if (!box) return () => null;
  let ck = box.dataset.uri, ckn = box.dataset.name;
  const draw = (more = '') => {
    box.innerHTML = ck ? `<div class="row" style="gap:8px"><div class="grow" style="min-width:0;overflow-wrap:anywhere">🔗 ${esc(ckn || 'Επαφή')}${more ? `<div class="small muted">${esc(more)}</div>` : ''}</div>
      <button type="button" class="btn sm" data-upd>Ενημέρωση</button><button type="button" class="btn sm ghost" data-unlink aria-label="Αποσύνδεση">✕</button></div>`
      : '<button type="button" class="btn" data-pick style="width:100%">👤 Σύνδεση με επαφή</button>';
    box.querySelector('[data-pick]')?.addEventListener('click', () => take({ op: 'pick' }));
    box.querySelector('[data-upd]')?.addEventListener('click', () => take({ op: 'read', uri: ck }));
    box.querySelector('[data-unlink]')?.addEventListener('click', () => { ck = ''; ckn = ''; draw(); });
  };
  const card = (r) => readCard(r, { ...now(), name: st?.name || now().full });
  async function take(q) {
    let r = await askContact(q); if (r.err === 'gone') { failed(r, ui); r = await askContact({ op: 'pick' }); }
    if (failed(r, ui)) return;
    const c = card(r); const diff = compare(c, now());
    const done = () => { ck = c.uri; ckn = c.name; draw(); };
    if (!diff.length) { done(); ui.toast(q.op === 'pick' ? 'Συνδέθηκε ✓ Δεν έχει κάτι παραπάνω' : 'Δεν έχει κάτι καινούργιο'); return; }
    sheet(`<div class="mid">👤 ${esc(c.name || 'Επαφή')}</div>
      <div class="small muted" style="margin:4px 2px 10px">Τσεκαρισμένα είναι όσα λείπουν από τον μαθητή. Μπορείς να τα διορθώσεις.</div>
      ${diff.map((d) => `<div class="row" style="gap:10px;margin:0 0 10px;align-items:flex-end"><input type="checkbox" data-on="${d.k}" aria-label="${LABELS[d.k]}" ${d.now ? '' : 'checked'} style="width:22px;height:22px;flex:none;margin:0 0 12px">
        <label class="f grow" style="margin:0;min-width:0"><span>${LABELS[d.k]}${d.now ? ` · τώρα: ${esc(show(d.k, d.now))}` : ''}</span><input data-val="${d.k}" value="${esc(show(d.k, d.val))}"></label></div>`).join('')}
      <details class="more" style="margin-bottom:10px"><summary class="small">Τι γράφει η επαφή ▾</summary><div class="small muted" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(c.raw.join('\n'))}</div></details>
      <button class="btn primary" data-ok>Συμπλήρωση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
      el.querySelectorAll('[data-val]').forEach((i) => i.addEventListener('input', () => { el.querySelector(`[data-on=${i.dataset.val}]`).checked = !!i.value.trim(); }));
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-ok]').onclick = () => {
        for (const d of diff) if (el.querySelector(`[data-on=${d.k}]`).checked) fill(d.k, el.querySelector(`[data-val=${d.k}]`).value.trim());
        close(); done(); ui.toast('Συμπληρώθηκε. Πάτα «Αποθήκευση»', 3500);
      };
    });
  }
  draw();
  // linked: does the contact have something that is missing here? (quietly, without asking for anything)
  if (ck) askContact({ op: 'read', uri: ck, quiet: 1 }).then((r) => { if (r.err || !box.isConnected || !ck) return;
    const miss = compare(card(r), now()).filter((d) => !d.now).map((d) => LABELS[d.k]); if (miss.length) draw(`Έχει και: ${miss.join(', ')}`); });
  return () => ({ ck: ck || null, ckn: ckn || null });
}

// ---------- everybody at once ----------
export const linkAllHtml = () => { const n = open().length; return canLink() && n ? `<button class="btn" data-linkall style="width:100%;margin:0 0 4px">👤 Σύνδεση με επαφές (${n})</button>` : ''; };
const open = () => L.students().filter((s) => L.isActive(s) && !s.ck);
export const bindLinkAll = (root, ui) => root.querySelector('[data-linkall]')?.addEventListener('click', () => linkAll(ui));

async function linkAll(ui) {
  const list = open().sort((a, b) => L.label(a).localeCompare(L.label(b), 'el'));
  // by number or full name; the first name alone only gives names to choose from
  const r = await askContact({ op: 'find', who: list.flatMap((s) => [{ k: s.id, ph: [s.ph, s.php, s.php2].filter(Boolean), name: s.full || s.name }, { k: `${s.id}|1`, name: s.name }]) });
  if (failed(r, ui)) return;
  const rows = list.map((s) => {
    const a = r[s.id] || []; const all = [...a, ...(r[`${s.id}|1`] || [])].filter((x, i, l) => l.findIndex((y) => y.uri === x.uri) === i);
    const ph = a.filter((x) => x.by === 'ph'); const nm = (s.full || '').trim().includes(' ') ? a.filter((x) => x.by === 'name') : [];
    return { s, all, sure: ph.length === 1 ? ph[0].uri : !ph.length && nm.length === 1 ? nm[0].uri : '' };
  });
  const some = rows.filter((x) => x.all.length), none = rows.filter((x) => !x.all.length);
  if (!some.length) { ui.toast('Δεν βρέθηκε επαφή με το όνομα ή το κινητό τους. Σύνδεσέ τους έναν έναν από την επεξεργασία', 6000); return; }
  sheet(`<div class="mid">👤 Σύνδεση με επαφές</div><div class="small muted" style="margin:4px 2px 10px">Έλεγξε ποια επαφή είναι του καθενός.</div>
    ${some.map((x) => `<label class="f"><span>${esc(x.s.full || L.label(x.s))}</span><select data-s="${esc(x.s.id)}"><option value="">Καμία</option>${x.all.map((h) => `<option value="${esc(h.uri)}" ${h.uri === x.sure ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>`).join('')}
    ${none.length ? `<div class="small muted" style="margin:0 2px 10px">Δεν βρέθηκαν: ${none.map((x) => esc(L.label(x.s))).join(', ')}</div>` : ''}
    <button class="btn primary" data-ok>Συνέχεια</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async (e) => {
      const pick = [...el.querySelectorAll('[data-s]')].filter((i) => i.value).map((i) => [i.dataset.s, i.value]); if (!pick.length) return;
      e.target.disabled = true; const got = [];
      for (const [id, uri] of pick) { const c0 = await askContact({ op: 'read', uri }); if (c0.err) continue; const st = L.student(id); const c = readCard(c0, st); got.push({ st, c, add: compare(c, st).filter((d) => !d.now) }); }
      close(); if (got.length) preview(got, ui); else ui.toast('Οι επαφές δεν διαβάστηκαν');
    };
  });
}
function preview(got, ui) {
  sheet(`<div class="mid">Τι θα συμπληρωθεί</div><div class="small muted" style="margin:4px 2px 10px">Μόνο όσα λείπουν. Ό,τι έχεις ήδη γράψει δεν αλλάζει. Ξετσέκαρε ό,τι δεν είναι σωστό.</div>
    ${got.map((g, i) => `<div style="margin:0 0 12px"><b>${esc(g.st.full || L.label(g.st))}</b> <span class="small muted">🔗 ${esc(g.c.name)}</span>
      ${g.add.map((d, k) => `<label class="row" style="gap:10px;margin:6px 0 0"><input type="checkbox" data-c="${i}.${k}" checked style="width:20px;height:20px;flex:none;margin:0"><span class="grow" style="min-width:0;overflow-wrap:anywhere"><span class="small muted">${LABELS[d.k]}</span> ${esc(show(d.k, d.val))}</span></label>`).join('') || '<div class="small muted">Τίποτα παραπάνω, μόνο η σύνδεση</div>'}</div>`).join('')}
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const on = (i, k) => el.querySelector(`[data-c="${i}.${k}"]`).checked;
      await store.putMany(L.LSP, got.map((g, i) => ({ id: g.st.id, set: { ck: g.c.uri, ckn: g.c.name || null, ...Object.fromEntries(g.add.filter((d, k) => on(i, k)).map((d) => [d.k, d.val])) } })));
      close(); ui.toast(`Συνδέθηκαν ${got.length} ✓`); ui.render();
    };
  });
}
