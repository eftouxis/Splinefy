// #/books — 📚 Βιβλία (προσωπική λίστα) · #/books/b/<id> — ένα βιβλίο με σύνοψη, κύρια σημεία, σημειώσεις
import { esc, eur, today, dFull, uid, MSHORT } from '../util.js';
import * as B from '../books.js';
import * as store from '../store.js';
import * as CI from '../codeimg.js';
import { sheet } from './lessons/ui.js';

let tab = 'now', wantF = '', q = '';
const tried = new Set();
/** φωτογραφία εξωφύλλου → μικρή εικόνα (πλάτος 320px, jpeg) για να μένει ελαφριά */
async function coverFromPhoto(file) {
  const img = await createImageBitmap(file); const k = Math.min(1, 320 / img.width);
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.72);
}
const photoBtn = '<label class="btn" style="text-align:center;display:block;margin-top:6px">📷 Δική μου φωτογραφία εξωφύλλου<input type="file" accept="image/*" data-cphoto hidden></label>';     // βιβλία χωρίς εξώφυλλο που ψάξαμε ήδη σε αυτό το άνοιγμα
const stars5 = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
const cover = (b, big) => (b.cover ? `<img src="${esc(b.cover)}" alt="" style="width:${big ? 72 : 40}px;height:${big ? 104 : 58}px;object-fit:cover;border-radius:6px;flex:none" loading="lazy" onerror="this.remove()">`
  : `<div style="width:${big ? 72 : 40}px;height:${big ? 104 : 58}px;border-radius:6px;background:var(--chip);display:grid;place-items:center;font-size:${big ? 30 : 20}px;flex:none">${B.FI[b.fmt] || '📖'}</div>`);
const lenTxt = (b, v) => (B.isAudio(b) ? B.hm(B.mins(v)) : v ? `${v} σελ.` : '');

function sub(b) {
  const p = B.progress(b);
  if (b.st === 'now') return `${p != null ? `<div class="bar" style="margin:4px 0 2px;max-width:200px"><i style="width:${Math.round(p * 100)}%"></i></div><span>${Math.round(p * 100)}%${b.at ? ` · ${B.isAudio(b) ? B.hm(B.mins(b.at)) : 'σ. ' + esc(b.at)}` : ''}</span>` : 'ξεκίνησε' + (b.start ? ' ' + dFull(b.start) : '')}`;
  if (b.st === 'done') return `${b.rating ? `<span style="color:#e9a23b">${stars5(b.rating)}</span> · ` : ''}${b.end ? dFull(b.end) : ''}`;
  if (b.st === 'want') return [(b.want || []).map((w) => B.WANT.find(([k]) => k === w)?.[1]).filter(Boolean).join(', '), b.price ? eur(b.price) + (b.shop ? ' · ' + esc(b.shop) : '') : ''].filter(Boolean).join(' · ');
  return B.STL[b.st] || '';
}
const item = (b, extra = '') => `<div class="item click" data-b="${esc(b.id)}" style="gap:12px">${cover(b)}<div class="grow" style="min-width:0"><div class="t">${esc(b.title || '—')}</div><div class="s">${b.author ? esc(b.author) + ' · ' : ''}${B.FI[b.fmt] || ''}${b.lent?.to ? ` · 🤝 στον/στην ${esc(b.lent.to)}` : ''}</div><div class="s">${sub(b)}</div>${extra}</div></div>`;

function listHtml() {
  const all = B.all(); const n = (s) => all.filter((b) => b.st === s).length;
  let body = '';
  if (q.trim()) {
    const r = B.search(q);
    body = r.length ? `<div class="list">${r.map(({ b, notes }) => item(b, notes.slice(0, 2).map((x) => `<div class="small muted" style="margin-top:4px">✍️ ${esc(x.t.slice(0, 120))}</div>`).join(''))).join('')}</div>` : '<div class="card muted">Δεν βρέθηκε τίποτα</div>';
  } else if (tab === 'star') {
    const s = B.stars();
    body = s.length ? `<div class="list">${s.map(({ b, n: x }) => `<div class="item click" data-b="${esc(b.id)}"><div class="grow"><div>⭐ ${esc(x.t)}</div><div class="s">${esc(b.title)}${x.loc ? ' · ' + esc(x.loc) : ''}</div></div></div>`).join('')}</div>` : '<div class="card muted">Βάλε ⭐ σε σημειώσεις για να μαζεύονται εδώ</div>';
  } else {
    let l = tab === 'all' ? all : all.filter((b) => b.st === tab || (tab === 'done' && b.st === 'drop'));
    if (tab === 'want' && wantF) l = l.filter((b) => (b.want || []).includes(wantF));
    l = l.sort((a, b) => (tab === 'done' ? (b.end || '').localeCompare(a.end || '') : (b._m || '').localeCompare(a._m || '')));
    const ys = tab === 'done' ? B.yearStats() : null;
    body = `${ys ? `<div class="card"><div class="row"><b class="grow">${ys.Y}: ${ys.done.length} ${ys.done.length === 1 ? 'βιβλίο' : 'βιβλία'}${ys.goal ? ` από ${ys.goal}` : ''}</b><button class="btn sm ghost" data-goal>🎯 Στόχος</button></div>
      ${ys.goal ? `<div class="bar" style="margin:6px 0"><i style="width:${Math.min(100, Math.round((ys.done.length / ys.goal) * 100))}%"></i></div>` : ''}
      <div class="small muted">${[ys.pages ? `${ys.pages.toLocaleString('el-GR')} σελίδες` : '', ys.audio ? `${B.hm(ys.audio)} ακρόαση` : ''].filter(Boolean).join(' · ')}</div>
      ${ys.done.length ? `<div class="row small muted" style="gap:2px;margin-top:6px;align-items:flex-end">${ys.byM.map((c, i) => `<div style="flex:1;text-align:center"><div style="height:${c * 10}px;background:var(--teal);border-radius:3px 3px 0 0"></div>${MSHORT[i].slice(0, 1)}</div>`).join('')}</div>` : ''}
      ${ys.authors.length ? `<div class="small muted" style="margin-top:6px">Αγαπημένοι: ${ys.authors.map(([a, c]) => `${esc(a)} (${c})`).join(', ')}</div>` : ''}</div>` : ''}
      ${tab === 'want' ? `<div class="chips" style="margin-bottom:8px">${[['', 'Όλα'], ...B.WANT].map(([k, l2]) => `<button class="chip ${wantF === k ? 'on' : ''}" data-wf="${k}">${k ? l2.replace('να το ', '') : l2}</button>`).join('')}</div>` : ''}
      ${l.length ? `<div class="list">${l.map((b) => item(b)).join('')}</div>` : `<div class="card muted">${tab === 'now' ? 'Τίποτα αυτή τη στιγμή — πάτα «+ Βιβλίο»' : 'Κανένα βιβλίο'}</div>`}`;
  }
  return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span><button class="btn sm primary" data-add>+ Βιβλίο</button></div>
    <input name="bq" value="${esc(q)}" placeholder="🔍 Τίτλος, συγγραφέας, σημειώσεις…" style="margin-bottom:10px" autocomplete="off">
    ${q.trim() ? '' : `<div class="tabs">${[['now', `Τώρα${n('now') ? ' ' + n('now') : ''}`], ['want', `Θέλω${n('want') ? ' ' + n('want') : ''}`], ['done', 'Τελείωσα'], ['all', 'Όλα'], ['star', '⭐']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>`}
    ${body}`;
}

function bookHtml(b) {
  if (!b) return '<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>Δεν βρέθηκε</h1></div>';
  const p = B.progress(b);
  return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow" style="font-size:19px">${esc(b.title)}</h1><button class="btn sm ghost" data-edit>✏️</button></div>
  <div class="card"><div class="row" style="gap:14px;align-items:flex-start"><div data-pick style="cursor:pointer" title="Άλλο εξώφυλλο / έκδοση">${cover(b, 1)}<div class="small muted center" style="font-size:10px">🔎 έκδοση</div></div><div class="grow">
    ${b.author ? `<div class="mid">${esc(b.author)}</div>` : ''}<div class="small muted">${B.FI[b.fmt] || ''} ${esc(B.FMT.find(([k]) => k === b.fmt)?.[2] || '')}${b.where ? ' · ' + esc(b.where) : ''}${b.len ? ' · ' + lenTxt(b, b.len) : ''}${b.year ? ' · ' + esc(b.year) : ''}${b.isbn ? ' · ISBN ' + esc(b.isbn) : ''}</div>
    ${(b.tags || []).length ? `<div class="small" style="margin-top:4px">${b.tags.map((t) => `<span class="badge">${esc(t)}</span>`).join(' ')}</div>` : ''}
    ${b.st === 'done' ? `<div style="font-size:22px;color:#e9a23b;margin-top:4px;letter-spacing:2px">${[1, 2, 3, 4, 5].map((i) => `<span data-rate="${i}" style="cursor:pointer">${i <= (b.rating || 0) ? '★' : '☆'}</span>`).join('')}</div>` : ''}
  </div></div>
  <div class="chips" style="margin-top:10px">${B.ST.map(([k, l]) => `<button class="chip ${b.st === k ? 'on' : ''}" data-st="${k}">${l}</button>`).join('')}</div>
  ${b.st === 'want' ? `<div class="chips" style="margin-top:6px">${B.WANT.map(([k, l]) => `<button class="chip ${(b.want || []).includes(k) ? 'on' : ''}" data-want="${k}">${l}</button>`).join('')}</div>` : ''}
  ${b.st === 'now' ? `<div class="row" style="gap:8px;margin-top:10px"><label class="f grow" style="margin:0"><span>${B.isAudio(b) ? 'Πού έφτασα (ώ:λλ)' : 'Σελίδα'}</span><input name="at" value="${esc(b.at || '')}" inputmode="${B.isAudio(b) ? 'text' : 'numeric'}" placeholder="${B.isAudio(b) ? 'π.χ. 3:20' : ''}"></label>
    <label class="f grow" style="margin:0"><span>από</span><input name="len" value="${esc(b.len || '')}" placeholder="${B.isAudio(b) ? 'π.χ. 9:45' : 'σελίδες'}"></label></div>
    ${p != null ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.round(p * 100)}%"></i></div>` : ''}` : ''}
  ${b.st === 'want' && (b.want || []).includes('buy') ? `<div class="row" style="gap:8px;margin-top:10px"><label class="f grow" style="margin:0"><span>Τιμή €</span><input name="price" inputmode="decimal" value="${esc(String(b.price ?? '').replace('.', ','))}"></label><label class="f grow" style="margin:0"><span>Πού</span><input name="shop" value="${esc(b.shop || '')}"></label></div>
    <button class="btn" data-bought style="width:100%;margin-top:8px">🛒 Το αγόρασα</button>` : ''}
  <div class="small muted" style="margin-top:8px">${[b.start ? `Ξεκίνησε ${dFull(b.start)}` : '', b.end ? `Τελείωσε ${dFull(b.end)}` : ''].filter(Boolean).join(' · ')}</div>
  </div>

  <h2>📝 Σύνοψη</h2>
  <div class="card"><textarea name="summary" rows="${Math.max(3, Math.min(14, String(b.summary || '').split('\n').length + 2))}" placeholder="Τι λέει το βιβλίο, με δικά σου λόγια">${esc(b.summary || '')}</textarea></div>

  <h2>🔑 Κύρια σημεία</h2>
  <div class="card">${(b.points || []).map((x, i) => `<div class="row" style="gap:6px;padding:4px 0;border-bottom:1px solid var(--line)"><span class="grow">• ${esc(x)}</span><button class="btn sm ghost" data-pup="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-pdel="${i}">✕</button></div>`).join('')}
    <div class="row" style="gap:6px;margin-top:8px"><input name="pt" placeholder="Νέο σημείο" class="grow" enterkeyhint="done"><button class="btn sm" data-padd>+</button></div></div>

  <h2>✍️ Σημειώσεις και φράσεις</h2>
  <div class="card">${(b.notes || []).map((n) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="row" style="gap:6px;align-items:flex-start"><span class="grow" style="white-space:pre-wrap">${esc(n.t)}</span>
      <button class="btn sm ghost" data-nstar="${n.id}" title="Αγαπημένη">${n.star ? '⭐' : '☆'}</button><button class="btn sm ghost" data-ndel="${n.id}">✕</button></div>
      <div class="small muted">${[n.loc ? (B.isAudio(b) ? '⏱ ' : 'σ. ') + esc(n.loc) : '', n.todo ? '📌 να το κρατήσω' : '', n.d ? dFull(n.d) : ''].filter(Boolean).join(' · ')}</div></div>`).join('')}
    <textarea name="nt" rows="3" placeholder="Μια σκέψη, μια φράση, κάτι να θυμάμαι…" style="margin-top:8px"></textarea>
    <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><input name="nloc" placeholder="${B.isAudio(b) ? 'λεπτό π.χ. 2:15:30' : 'σελίδα'}" style="width:130px"><label class="row small" style="gap:4px"><input type="checkbox" name="nstar" style="width:auto"> ⭐</label><label class="row small" style="gap:4px"><input type="checkbox" name="ntodo" style="width:auto"> 📌 να το κρατήσω</label><span class="grow"></span><button class="btn sm primary" data-nadd>Προσθήκη</button></div></div>

  <h2>🤝 Δανεικό</h2>
  <div class="card">${b.lent?.to ? `<div class="row"><span class="grow">Το έχει ${esc(b.lent.to)}${b.lent.d ? ' από ' + dFull(b.lent.d) : ''}</span><button class="btn sm" data-back-lent>Επέστρεψε ✓</button></div>`
    : '<div class="row" style="gap:6px"><input name="lent" placeholder="Σε ποιον το έδωσα" class="grow"><button class="btn sm" data-lend>Δόθηκε</button></div>'}</div>

  <button class="btn" data-export style="width:100%;margin-top:12px">⬇ Σημειώσεις σε Word</button>
  <button class="btn ghost" data-del style="width:100%;margin-top:6px;color:var(--red)">Διαγραφή βιβλίου</button>`;
}

/** φόρμα στοιχείων (νέο ή επεξεργασία) */
function editSheet(ui, b0 = null) {
  let f = b0 ? { ...b0 } : { st: tab === 'want' || tab === 'star' || tab === 'all' ? 'want' : tab === 'done' ? 'done' : 'now', fmt: 'paper', want: wantF ? [wantF] : [] };
  const html = () => `<div class="mid">${b0 ? 'Στοιχεία βιβλίου' : 'Νέο βιβλίο'}</div>
    ${b0 ? '' : `<div style="display:flex;gap:6px;align-items:center;margin:8px 0 4px"><input name="fq" placeholder="🔎 Βρες το: τίτλος ή συγγραφέας" style="flex:1;min-width:0" enterkeyhint="search"><button type="button" class="btn sm primary" data-fq style="flex:none;width:auto;margin:0">🔎</button></div><div data-fres></div>
      <label class="btn" style="text-align:center;margin:4px 0 8px">📷 Από το barcode (ISBN) — φωτογραφία<input type="file" accept="image/*" data-isbn hidden></label>`}
    ${b0 ? '' : photoBtn.replace('margin-top:6px', 'margin:0 0 8px')}
    ${f.cover ? `<div class="center"><img src="${esc(f.cover)}" style="height:90px;border-radius:6px"></div>` : ''}
    <label class="f"><span>Τίτλος</span><input name="title" value="${esc(f.title || '')}"></label>
    <label class="f"><span>Συγγραφέας</span><input name="author" value="${esc(f.author || '')}" list="bk-auth"></label><datalist id="bk-auth">${[...new Set(B.all().map((x) => x.author).filter(Boolean))].map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
    <div class="chips" style="margin-bottom:8px">${B.FMT.map(([k, i, l]) => `<button type="button" class="chip ${f.fmt === k ? 'on' : ''}" data-fmt="${k}">${i} ${l}</button>`).join('')}</div>
    <div class="chips" style="margin-bottom:8px">${B.ST.map(([k, l]) => `<button type="button" class="chip ${f.st === k ? 'on' : ''}" data-fst="${k}">${l}</button>`).join('')}</div>
    ${f.st === 'want' ? `<div class="chips" style="margin-bottom:8px">${B.WANT.map(([k, l]) => `<button type="button" class="chip ${(f.want || []).includes(k) ? 'on' : ''}" data-fw="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="grid2"><label class="f"><span>${f.fmt === 'audio' ? 'Διάρκεια (ώ:λλ)' : 'Σελίδες'}</span><input name="len" value="${esc(f.len || '')}"></label><label class="f"><span>Πού το έχω</span><input name="where" value="${esc(f.where || '')}" placeholder="${f.fmt === 'audio' ? 'Storytel, Audible…' : 'δικό μου, βιβλιοθήκη…'}" list="bk-where"></label></div>
    <datalist id="bk-where">${[...new Set(['Δικό μου', 'Δανεικό', 'Βιβλιοθήκη', 'Storytel', 'Audible', 'Kindle', ...B.all().map((x) => x.where).filter(Boolean)])].map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
    ${f.st !== 'want' ? `<div class="grid2"><label class="f"><span>Ξεκίνησε</span><input type="date" name="start" value="${esc(f.start || '')}"></label>${f.st === 'done' || f.st === 'drop' ? `<label class="f"><span>Τελείωσε</span><input type="date" name="end" value="${esc(f.end || today())}"></label>` : ''}</div>` : ''}
    <label class="f"><span>Ετικέτες (με κόμμα)</span><input name="tags" value="${esc((f.tags || []).join(', '))}" placeholder="π.χ. ψυχολογία, οικονομικά" list="bk-tags"></label><datalist id="bk-tags">${B.tags().map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
    <button class="btn primary" data-ok style="width:100%">${b0 ? 'Αποθήκευση' : 'Προσθήκη'}</button><button class="btn ghost" data-no style="width:100%">Άκυρο</button>`;
  sheet(html(), (el, close) => {
    const read = () => { for (const n of ['title', 'author', 'len', 'where', 'start', 'end']) { const i = el.querySelector(`[name=${n}]`); if (i) f[n] = i.value.trim(); } const t = el.querySelector('[name=tags]'); if (t) f.tags = t.value.split(',').map((x) => x.trim()).filter(Boolean); };
    const re = () => { read(); el.innerHTML = html(); bind(); };
    const bind = () => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelectorAll('[data-fmt]').forEach((x) => (x.onclick = () => { f.fmt = x.dataset.fmt; re(); }));
      el.querySelectorAll('[data-fst]').forEach((x) => (x.onclick = () => { f.st = x.dataset.fst; re(); }));
      el.querySelectorAll('[data-fw]').forEach((x) => (x.onclick = () => { const w = new Set(f.want || []); w.has(x.dataset.fw) ? w.delete(x.dataset.fw) : w.add(x.dataset.fw); f.want = [...w]; re(); }));
      const fsearch = async () => {
        const t = el.querySelector('[name=fq]').value.trim(); if (!t) return; const box = el.querySelector('[data-fres]'); box.innerHTML = '<div class="small muted">Ψάχνω…</div>';
        const l = await B.find(t);
        if (!l.length) { box.innerHTML = '<div class="small muted">Δεν βρέθηκε — γράψε τα στοιχεία παρακάτω</div>'; return; }
        box.innerHTML = `<div class="list" style="max-height:300px;overflow:auto">${l.map((x, i) => `<div class="item click" data-fi="${i}" style="gap:10px">${x.cover ? `<img src="${esc(x.cover)}" style="width:36px;height:52px;object-fit:cover;border-radius:4px" loading="lazy">` : '<div style="width:36px;height:52px;background:var(--chip);border-radius:4px"></div>'}<div class="grow"><div class="t" style="font-size:14px">${esc(x.title)}</div><div class="s">${esc(x.author)}${x.year ? ' · έκδ. ' + esc(x.year) : ''}${x.len ? ' · ' + x.len + ' σελ.' : ''}${x.lang === 'el' ? ' · 🇬🇷' : ''}</div></div></div>`).join('')}</div>`;
        box.querySelectorAll('[data-fi]').forEach((r) => r.addEventListener('click', () => { const x = l[Number(r.dataset.fi)]; read(); f = { ...f, title: x.title, author: x.author || f.author, cover: x.cover || f.cover, isbn: x.isbn || f.isbn, year: x.year || f.year, ...(x.len && f.fmt !== 'audio' ? { len: x.len } : {}) }; re(); }));
      };
      el.querySelector('[data-fq]')?.addEventListener('click', fsearch);
      el.querySelector('[data-cphoto]')?.addEventListener('change', async (e) => { const fl = e.target.files[0]; if (!fl) return; read(); f.cover = await coverFromPhoto(fl); re(); });
      el.querySelector('[name=fq]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); fsearch(); } });
      el.querySelector('[data-isbn]')?.addEventListener('change', async (e) => {
        const file = e.target.files[0]; e.target.value = ''; if (!file) return;
        ui.toast('Ψάχνω το barcode…', 8000);
        try {
          const r = await CI.readPhoto(file); if (!r) { ui.toast('Δεν βρέθηκε barcode — φωτογράφισέ το πιο κοντά, με φως', 5000); return; }
          ui.toast(`ISBN ${r.code} — ψάχνω τα στοιχεία…`, 8000);
          const info = await B.lookup(r.code); read(); f = { ...f, ...Object.fromEntries(Object.entries(info).filter(([, v]) => v)) }; re();
          ui.toast(info.title ? 'Βρέθηκε ✓' : 'Δεν βρέθηκαν στοιχεία — γράψε τον τίτλο', 4000);
        } catch (err) { ui.toast('Δεν διαβάστηκε: ' + err.message, 5000); }
      });
      el.querySelector('[data-ok]').onclick = async () => {
        read(); if (!f.title) { ui.toast('Γράψε τίτλο'); return; }
        if (f.st === 'now' && !f.start) f.start = today();
        if ((f.st === 'done' || f.st === 'drop') && !f.end) f.end = today();
        const { id, _t, _u, _m, _x, _sp, _cu, ...rest } = f;
        const nid = await B.save(b0?.id, rest); close();
        if (!b0) ui.go(`#/books/b/${nid}`); else ui.render();
        if (!rest.cover) B.autofill(nid).then((ok) => { if (ok) ui.toast('Βρέθηκε εξώφυλλο ✓ — αν δεν είναι η δική σου έκδοση, πάτα το εξώφυλλο'); }).catch(() => {});
      };
    };
    bind();
  });
}

/** διάλεξε έκδοση (εξώφυλλο, σελίδες, ISBN) από τις βάσεις βιβλίων */
function pickEdition(ui, b) {
  let q = [b.title, b.author].filter(Boolean).join(' ');
  sheet(`<div class="mid">🔎 Εξώφυλλο και στοιχεία</div><div class="small muted" style="margin:4px 0 8px">Γράψε τίτλο ή συγγραφέα — ψάχνει ελληνικές και ξένες εκδόσεις</div>
    <div style="display:flex;gap:6px;align-items:center"><input name="q" value="${esc(q)}" placeholder="π.χ. Ο λύκος της στέπας" style="flex:1;min-width:0" enterkeyhint="search"><button class="btn sm primary" data-go style="flex:none;width:auto;margin:0">🔎</button></div>
    ${photoBtn}<div data-res class="small muted" style="margin-top:8px">Ψάχνω…</div>
    <button class="btn ghost" data-no style="width:100%">Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-cphoto]').addEventListener('change', async (e) => { const fl = e.target.files[0]; if (!fl) return; await B.save(b.id, { cover: await coverFromPhoto(fl) }); close(); ui.toast('Το εξώφυλλο μπήκε ✓'); });
    el.querySelector('[name=q]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); run(); } });
    const run = async () => {
      q = el.querySelector('[name=q]').value.trim();
      const box = el.querySelector('[data-res]'); box.textContent = 'Ψάχνω…';
      const l = await B.find(q);
      if (!l.length) { box.innerHTML = 'Δεν βρέθηκε τίποτα — δοκίμασε τον συγγραφέα ή τον αγγλικό τίτλο, ή βάλε δική σου φωτογραφία'; return; }
      box.innerHTML = `<div class="list">${l.map((x, i) => `<div class="item click" data-i="${i}" style="gap:10px">${x.cover ? `<img src="${esc(x.cover)}" style="width:44px;height:64px;object-fit:cover;border-radius:4px" loading="lazy">` : '<div style="width:44px;height:64px;background:var(--chip);border-radius:4px"></div>'}
        <div class="grow"><div class="t" style="font-size:14px">${esc(x.title)}</div><div class="s">${esc(x.author)}</div><div class="s">${[x.pub, x.year ? 'έκδ. ' + x.year : '', x.len ? x.len + ' σελ.' : '', x.lang === 'el' ? '🇬🇷' : x.lang ? x.lang : ''].filter(Boolean).map(esc).join(' · ')}</div></div></div>`).join('')}</div>`;
      box.querySelectorAll('[data-i]').forEach((r) => r.addEventListener('click', async () => {
        const x = l[Number(r.dataset.i)];
        await B.save(b.id, { cover: x.cover || b.cover || null, isbn: x.isbn || b.isbn || null, year: x.year || b.year || null, ...(x.len && !B.isAudio(b) ? { len: x.len } : {}), ...(!b.author && x.author ? { author: x.author } : {}) });
        close(); ui.toast('Ενημερώθηκε ✓');
      }));
    };
    el.querySelector('[data-go]').onclick = run; run();
  });
}

function exportDoc(b) {
  const h = (s) => esc(s || '').replace(/\n/g, '<br>');
  const html = `<html><head><meta charset="utf-8"><title>${esc(b.title)}</title></head><body style="font-family:Calibri,Arial">
    <h1>${esc(b.title)}</h1>${b.author ? `<p><i>${esc(b.author)}</i></p>` : ''}
    ${b.summary ? `<h2>Σύνοψη</h2><p>${h(b.summary)}</p>` : ''}
    ${(b.points || []).length ? `<h2>Κύρια σημεία</h2><ul>${b.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${(b.notes || []).length ? `<h2>Σημειώσεις</h2>${b.notes.map((n) => `<p>${n.star ? '⭐ ' : ''}${h(n.t)}${n.loc ? ` <span style="color:#888">(${esc(n.loc)})</span>` : ''}</p>`).join('')}` : ''}</body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
  a.download = `${(b.title || 'Βιβλίο').replace(/[\\/:*?"<>|]/g, '')}.doc`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export default {
  live: true, keepScroll: true,
  html(p) { return p[0] === 'b' ? bookHtml(B.get(p[1])) : listHtml(); },
  mount(root, p, ui) {
    root.querySelector('[data-back]')?.addEventListener('click', () => ui.go(p[0] === 'b' ? '#/books' : '#/apps'));
    if (p[0] !== 'b') {
      root.querySelector('[data-add]')?.addEventListener('click', () => editSheet(ui));
      root.querySelectorAll('[data-tab]').forEach((x) => x.addEventListener('click', () => { tab = x.dataset.tab; ui.render(); }));
      root.querySelectorAll('[data-wf]').forEach((x) => x.addEventListener('click', () => { wantF = x.dataset.wf; ui.render(); }));
      root.querySelectorAll('[data-b]').forEach((x) => x.addEventListener('click', () => ui.go(`#/books/b/${x.dataset.b}`)));
      const qi = root.querySelector('[name=bq]');
      qi?.addEventListener('input', () => { q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { ui.render(); const n = document.querySelector('[name=bq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
      root.querySelector('[data-goal]')?.addEventListener('click', () => {
        const Y = today().slice(0, 4);
        sheet(`<div class="mid">🎯 Στόχος ${Y}</div><label class="f"><span>Πόσα βιβλία;</span><input name="g" inputmode="numeric" value="${B.yearStats(Y).goal || ''}"></label><button class="btn primary" data-ok style="width:100%">OK</button>`, (el, close) => {
          el.querySelector('[data-ok]').onclick = async () => { await B.setGoal(Y, Number(el.querySelector('[name=g]').value) || 0); close(); ui.render(); };
        });
      });
      return;
    }
    const b = B.get(p[1]); if (!b) return;
    if (!b.cover && !tried.has(b.id)) { tried.add(b.id); B.autofill(b.id).then((ok) => { if (ok) ui.toast('Βρέθηκε εξώφυλλο ✓ — πάτα το για άλλη έκδοση'); }).catch(() => {}); }
    const up = (f) => B.save(b.id, f);
    root.querySelector('[data-edit]')?.addEventListener('click', () => editSheet(ui, b));
    root.querySelectorAll('[data-st]').forEach((x) => x.addEventListener('click', async () => {
      const st = x.dataset.st; const f = { st };
      if (st === 'now' && !b.start) f.start = today();
      if ((st === 'done' || st === 'drop') && !b.end) f.end = today();
      if (st === 'want') f.end = null;
      await up(f); if (st === 'done') ui.toast('Μπράβο! Βάλε και αστέρια ★');
    }));
    root.querySelectorAll('[data-want]').forEach((x) => x.addEventListener('click', () => { const w = new Set(b.want || []); w.has(x.dataset.want) ? w.delete(x.dataset.want) : w.add(x.dataset.want); up({ want: [...w] }); }));
    root.querySelectorAll('[data-rate]').forEach((x) => x.addEventListener('click', () => up({ rating: Number(x.dataset.rate) === b.rating ? null : Number(x.dataset.rate) })));
    for (const n of ['at', 'len', 'shop']) root.querySelector(`[name=${n}]`)?.addEventListener('change', (e) => up({ [n]: e.target.value.trim() }));
    root.querySelector('[name=price]')?.addEventListener('change', (e) => up({ price: Number(e.target.value.replace(',', '.')) || null }));
    root.querySelector('[name=summary]')?.addEventListener('change', (e) => up({ summary: e.target.value }));
    const addPt = () => { const i = root.querySelector('[name=pt]'); const v = i.value.trim(); if (!v) return; up({ points: [...(b.points || []), v] }); };
    root.querySelector('[data-padd]')?.addEventListener('click', addPt);
    root.querySelector('[name=pt]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPt(); } });
    root.querySelectorAll('[data-pdel]').forEach((x) => x.addEventListener('click', () => up({ points: (b.points || []).filter((_, i) => i !== Number(x.dataset.pdel)) })));
    root.querySelectorAll('[data-pup]').forEach((x) => x.addEventListener('click', () => { const l = [...(b.points || [])]; const i = Number(x.dataset.pup); [l[i - 1], l[i]] = [l[i], l[i - 1]]; up({ points: l }); }));
    root.querySelector('[data-nadd]')?.addEventListener('click', () => {
      const t = root.querySelector('[name=nt]').value.trim(); if (!t) { ui.toast('Γράψε τη σημείωση'); return; }
      up({ notes: [...(b.notes || []), { id: uid().slice(0, 8), t, loc: root.querySelector('[name=nloc]').value.trim() || null, star: root.querySelector('[name=nstar]').checked ? 1 : 0, todo: root.querySelector('[name=ntodo]').checked ? 1 : 0, d: today() }] });
    });
    root.querySelectorAll('[data-nstar]').forEach((x) => x.addEventListener('click', () => up({ notes: (b.notes || []).map((n) => (n.id === x.dataset.nstar ? { ...n, star: n.star ? 0 : 1 } : n)) })));
    root.querySelectorAll('[data-ndel]').forEach((x) => x.addEventListener('click', async () => { if (await ui.confirm('Να σβηστεί η σημείωση;')) up({ notes: (b.notes || []).filter((n) => n.id !== x.dataset.ndel) }); }));
    root.querySelector('[data-lend]')?.addEventListener('click', () => { const v = root.querySelector('[name=lent]').value.trim(); if (v) up({ lent: { to: v, d: today() } }); });
    root.querySelector('[data-back-lent]')?.addEventListener('click', () => up({ lent: null }));
    root.querySelector('[data-bought]')?.addEventListener('click', async () => {
      await up({ want: (b.want || []).filter((w) => w !== 'buy'), where: b.where || 'Δικό μου' });
      if (await ui.confirm(`Να περάσει και ως έξοδο${b.price ? ' ' + eur(b.price) : ''};`)) ui.go(`#/add/exp?desc=${encodeURIComponent('Βιβλίο: ' + b.title)}&cat=${encodeURIComponent('Βιβλία')}${b.price ? `&a=${String(b.price).replace('.', ',')}` : ''}&for=${encodeURIComponent(store.state.user)}`);
    });
    root.querySelector('[data-export]')?.addEventListener('click', () => exportDoc(b));
    root.querySelector('[data-pick]')?.addEventListener('click', () => pickEdition(ui, b));
    root.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Να διαγραφεί το «${b.title}»;`)) { await B.remove(b.id); ui.go('#/books'); } });
  },
};
