// #/health — 🩺 Υγεία παιδιών (ένα ή περισσότερα): ημερολόγιο (πυρετός, φάρμακα, συμπτώματα) και βιβλιάριο με αναζήτηση σε όλα (επισκέψεις, εξετάσεις, εμβόλια, ανάπτυξη, έγγραφα)
import { esc, today, dFull, eur, addDays } from '../util.js';
import * as store from '../store.js';
import * as H from '../health.js';
import { sheet } from './lessons/ui.js';
import { rxSheet, medSheet, medCard, bindMeds } from './meds.js';
import * as MD from '../meds.js';
import { parseRx } from '../meds.js';
import { editPhoto } from './photoedit.js';

const TABS_ADULT = [['sum', 'Σύνοψη'], ['log', 'Ημερολόγιο'], ['meds', 'Φάρμακα'], ['hist', 'Ιστορικό'], ['labs', 'Εξετάσεις'], ['guides', 'Οδηγίες γιατρού'], ['docs', 'Έγγραφα']];
const TABS = [['sum', 'Σύνοψη'], ['log', 'Ημερολόγιο'], ['meds', 'Φάρμακα'], ['hist', 'Ιστορικό'], ['labs', 'Εξετάσεις'], ['vac', 'Εμβόλια'], ['growth', 'Ανάπτυξη'], ['docs', 'Έγγραφα']];
let q = '', kindF = '', logF = 'health', labView = 'cards', migrated = false;
const C = () => ({ child: H.cur() === H.FIRST ? null : H.cur() });
const DR = () => (H.isAdult() ? 'γιατρού' : 'παιδιάτρου');   // «Οδηγίες γιατρού» στους ενήλικες   // new records: which child (the first child's records carry no child field, as before)
let TOK = [];
const dec = (x) => (x == null ? '' : String(x).replace('.', ','));

// ---------- highlight (accent-insensitive) ----------
function hl(text) {
  text = String(text ?? ''); if (!TOK.length || !text) return esc(text);
  let out = '', map = [];
  for (let i = 0; i < text.length; i++) for (const c of H.norm(text[i])) { out += c; map.push(i); }
  const mk = new Array(text.length).fill(false);
  for (const t of TOK) { let i = out.indexOf(t); while (i >= 0) { for (let k = i; k < i + t.length; k++) mk[map[k]] = true; i = out.indexOf(t, i + t.length); } }
  let r = '', open = false;
  for (let i = 0; i < text.length; i++) { if (mk[i] !== open) { r += mk[i] ? '<mark>' : '</mark>'; open = mk[i]; } r += esc(text[i]); }
  return r + (open ? '</mark>' : '');
}

// ---------- chart ----------
export function chart(pts, ref = {}, years = false) {
  if (pts.length < 2) return '';
  const W = 640, Ht = 200, pl = 40, pr = 12, pt = 12, pb = 26;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; }
  let y0 = Math.min(...ys, ref.lo ?? Infinity), y1 = Math.max(...ys, ref.hi ?? -Infinity);
  const pad = (y1 - y0) * 0.12 || 1; const pos = Math.min(...ys) >= 0; y0 -= pad; y1 += pad; if (pos && y0 < 0) y0 = 0;
  const X = (x) => pl + ((x - x0) / (x1 - x0)) * (W - pl - pr), Y = (y) => pt + (1 - (y - y0) / (y1 - y0)) * (Ht - pt - pb);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${Ht}">`;
  if (ref.lo != null || ref.hi != null) { const a = Y(ref.hi ?? y1), b = Y(ref.lo ?? y0); s += `<rect class="h-band" x="${pl}" y="${Math.min(a, b)}" width="${W - pl - pr}" height="${Math.abs(b - a)}"/>`; }
  for (let k = 0; k <= 4; k++) { const v = y0 + ((y1 - y0) * k) / 4; s += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${pl - 5}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(v < 10 || y1 - y0 < 5 ? 1 : 0)}</text>`; }
  const MN = ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μάι', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'];
  if (years) { const st2 = x1 - x0 > 20 ? 12 : 3; for (let m = Math.ceil(x0 / st2) * st2; m <= x1; m += st2) s += `<text class="ax" x="${X(m)}" y="${Ht - 7}" text-anchor="middle">${st2 === 12 ? 2000 + m / 12 : `${MN[m % 12]} ${String(2000 + Math.floor(m / 12)).slice(2)}`}</text>`; }
  const st = x1 - x0 > 30 ? 6 : x1 - x0 > 8 ? 3 : 1;
  if (!years) for (let m = Math.ceil(x0 / st) * st; m <= x1; m += st) s += `<text class="ax" x="${X(m)}" y="${Ht - 7}" text-anchor="middle">${m >= 12 ? (m % 12 ? `${Math.floor(m / 12)}ε${m % 12}μ` : `${m / 12}ε`) : `${m}μ`}</text>`;
  s += `<polyline class="h-ln" points="${pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}"/>`;
  pts.forEach((p) => { s += `<circle class="h-pt ${p.f || ''}" cx="${X(p.x)}" cy="${Y(p.y)}" r="4"><title>${esc(p.t)}</title></circle>`; });
  return s + '</svg>';
}

// ---------- pieces ----------
const pill = (k) => `<span class="h-pill h-${{ Νόσος: 'red', Εμβολιασμός: 'teal', Νοσηλεία: 'amber' }[k] || 'grey'}">${hl(k)}</span>`;
const docLinks = (ids) => (ids || []).map((id) => H.docs().find((d) => d.id === id)).filter(Boolean).map((d) => `<button class="h-lnk" data-doc="${esc(d.id)}">📄 ${esc(d.title)}</button>`).join(' ');
function visitRow(v) {
  const meas = [v.w != null && `Βάρος ${dec(v.w)} kg`, v.h != null && `Ύψος ${dec(v.h)} cm`, v.hc != null && `Π.Κ. ${dec(v.hc)} cm`].filter(Boolean).join(' · ');
  const lab = H.labs().find((l) => l.d === v.d);
  return `<div class="h-item" data-visit="${esc(v.id)}">
    <div class="row wrap" style="gap:6px"><b>${hl(dFull(v.d))}</b>${pill(v.kind || '')}<span class="small muted">${esc(H.ageAt(v.d))}</span></div>
    <div style="font-weight:600;margin-top:3px">${hl(v.title)}</div>
    ${v.text ? `<div class="small" style="margin-top:3px;line-height:1.45">${hl(v.text)}</div>` : ''}
    ${v.meds?.length ? `<div class="row wrap" style="gap:5px;margin-top:5px">${v.meds.map((m) => `<span class="h-med">💊 ${hl(m)}</span>`).join('')}</div>` : ''}
    ${meas ? `<div class="small muted" style="margin-top:4px">${hl(meas)}</div>` : ''}
    ${lab || v.docs?.length ? `<div class="small" style="margin-top:5px">${lab ? `<button class="h-lnk" data-lab="${esc(lab.d)}">🧪 Αποτελέσματα εξετάσεων</button> ` : ''}${docLinks(v.docs)}</div>` : ''}
  </div>`;
}
function trend(key, withChart = true) {
  const rs = H.results().filter((r) => r.key === key).sort((a, b) => (a.lab.d < b.lab.d ? -1 : 1)); const ad = H.isAdult();
  const sc = (r) => { const n = H.num(r.value); return r.unit.startsWith('/') && n > 1000 ? n / 1000 : n; };
  const pts = rs.filter((r) => !isNaN(H.num(r.value))).map((r) => ({ x: ad ? H.m2000(r.lab.d) : H.monthsAt(r.lab.d), y: sc(r), f: r.flag, t: `${dFull(r.lab.d)}: ${r.value} ${r.unit}` }));
  const last = [...rs].reverse().find((r) => r.ref);
  return `${withChart ? chart(pts, last ? H.parseRef(last.ref) : {}, ad) : ''}
  <div style="overflow-x:auto"><table class="t" style="font-size:13.5px"><tr><th>Ημ/νία</th>${ad ? '' : '<th>Ηλικία</th>'}<th>Τιμή</th><th>Όρια</th></tr>
  ${[...rs].reverse().map((r) => `<tr class="click" data-lab="${esc(r.lab.d)}"><td>${dFull(r.lab.d)}</td>${ad ? '' : `<td class="muted">${H.ageAt(r.lab.d)}</td>`}<td class="h-${r.flag}">${esc(r.value)} <span class="small muted">${esc(r.unit)}</span></td><td class="small muted">${esc(r.ref)}</td></tr>`).join('')}</table></div>
  `;
}
function vacTable(list) {
  const t = today();
  const cell = (d) => {
    if (!d) return '<td></td>';
    if (d.d) return `<td class="h-dose ok"><b>✓</b> ${hl(dFull(d.d))}<br><span class="muted">${hl(d.b || '')}</span></td>`;
    const st = d.to < t ? 'late' : d.from <= t ? 'due' : 'fut';
    return `<td class="h-dose ${st}">${{ late: 'Εκκρεμεί', due: 'Τώρα', fut: 'Αργότερα' }[st]}<br>${dFull(d.from)} – ${dFull(d.to)}<br><span class="muted">${hl(d.b || '')}</span></td>`;
  };
  const n = Math.max(3, ...list.map((v) => (v.doses || []).length));
  return `<div style="overflow-x:auto"><table class="t h-vt"><tr><th>Εμβόλιο</th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}η</th>`).join('')}</tr>
  ${list.map((v) => `<tr class="click" data-vac="${esc(v.id)}"><td><b>${hl(v.disease)}</b>${v.note ? `<div class="small muted" style="margin-top:3px">${hl(v.note)}</div>` : ''}</td>${Array.from({ length: n }, (_, i) => cell((v.doses || [])[i])).join('')}</tr>`).join('')}</table></div>`;
}
const docRow = (d) => `<div class="item" data-doc="${esc(d.id)}"><div class="dot">${(d.mime || '').startsWith('image') ? '🖼️' : '📄'}</div><div class="grow"><div class="t" style="white-space:normal">${hl(d.title)}</div><div class="s">${hl(dFull(d.d))}</div></div><button class="btn sm ghost" data-docedit="${esc(d.id)}" style="width:auto">✎</button></div>`;

// ---------- suggestions (instead of <datalist>, which the phone draws over the sheet) ----------
/** chips under an input: the matches of what you type (accent-insensitive); items: strings or {t, sub?, pick?()} */
function sugg(inp, items, { after = null, max = 8, always = false, onPick = null } = {}) {
  if (!inp) return; after = after || inp.closest('label') || inp;
  items = items.map((x) => (typeof x === 'string' ? { t: x } : x)).filter((x) => x.t);
  const box = document.createElement('div'); box.className = 'h-sugg'; after.after(box);
  let focused = false;
  const draw = () => {
    const v = H.norm(inp.value.trim()); const show = always || focused;
    const l = !show ? [] : items.filter((x) => !v || H.norm(x.t).includes(v)).filter((x) => H.norm(x.t) !== v || x.sub).slice(0, max);
    box.innerHTML = l.map((x, i) => `<button type="button" class="chip" data-si="${items.indexOf(x)}">${esc(x.t)}${x.sub ? ` <span style="font-weight:400;opacity:.75">${esc(x.sub)}</span>` : ''}</button>`).join('');
    box.hidden = !l.length;
  };
  box.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the keyboard / focus while tapping
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-si]'); if (!b) return; const x = items[Number(b.dataset.si)]; inp.value = x.t; x.pick?.(); onPick?.(x); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); focused = false; draw(); });
  inp.addEventListener('focus', () => { focused = true; draw(); }); inp.addEventListener('blur', () => { focused = false; setTimeout(draw, 120); }); inp.addEventListener('input', draw);
  inp.setAttribute('autocomplete', 'off'); draw();
}

// ---------- diary ----------
// συντομεύσεις: λίγα και καθαρά — Πυρετός (με φάρμακο), Φάρμακο, Συμβάν (σύμπτωμα, ενόχληση, σημείωση: όλα ένα), Φωτογραφία, Οδηγίες, Άλλο
const ADD = () => [['temp', '🌡️', 'Πυρετός'], ['med', '💊', 'Φάρμακο'], ['sym', '🤒', 'Συμβάν'], ['photo', '📷', 'Φωτογραφία'], ['guides', '📋', `Οδηγίες ${DR()}`], ['more', '＋', 'Άλλο']];
const tiles = (more = true) => `<div class="h-tiles">${ADD().filter(([k]) => more || k !== 'more').map(([k, i, l]) => `<button class="h-tile" data-add="${k}"><span>${i}</span>${l}</button>`).join('')}</div>`;
function addMenu() {
  const ad = H.isAdult();
  const row = (a, i, l, sub = '') => `<button class="item click" data-a="${a}" style="width:100%;border:0;background:none;text-align:left;font:inherit;color:inherit"><div class="dot">${i}</div><div class="grow"><div class="t">${l}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div></button>`;
  sheet(`<div class="row"><div class="mid grow">＋ Νέο${H.profiles().length > 1 ? ` · ${esc(H.firstName(H.profile()))}` : ''}</div><button class="btn sm ghost" data-x style="width:auto;margin:0">✕</button></div>
    <div style="margin-top:8px">${tiles(false)}</div>
    <div class="list" style="margin-top:10px">
      ${row('visit', '🩺', 'Επίσκεψη γιατρού', 'διάγνωση, φάρμακα, βάρος/ύψος')}
      ${row('lab', '🧪', 'Εξετάσεις', 'τιμές, όρια, φύλλο')}
      ${ad ? '' : row('vac', '💉', 'Εμβόλιο')}
      ${row('log:growth', '📏', 'Μέτρηση', 'βάρος, ύψος')}
      ${row('docf', '📎', 'Αρχείο', 'PDF ή φωτογραφία από τη συσκευή')}</div>`, (el, close) => {
    el.querySelector('[data-x]').onclick = close;
    el.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => { close(); doAdd(b.dataset.add); }));
    el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const a = b.dataset.a; close();
      if (a === 'docf') pickFile(false); else if (a === 'visit') visitSheet(); else if (a === 'lab') labSheet(); else if (a === 'vac') vacSheet(); else logSheet(a.slice(4)); }));
  });
}
function doAdd(k) {
  if (k === 'more') addMenu(); else if (k === 'temp') feverNow(); else if (k === 'guides') guidesSheet(); else if (k === 'ev') evSheet(); else if (k === 'visit') visitSheet(); else if (k === 'photo') pickFile(true); else logSheet(k);
}
/** 📷 camera (or 📎 a file) → crop/rotate if it is a photo → the document sheet */
function pickFile(camera) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = camera ? 'image/*' : 'application/pdf,image/*'; if (camera) i.setAttribute('capture', 'environment');
  i.style.display = 'none'; document.body.appendChild(i);
  i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; const g = f.type.startsWith('image') ? await editPhoto(f) : f; if (g) docSheet(null, g); };
  i.click();
}
function logLine(x) {
  const v = x.k === 'temp' ? (x.val != null ? `${dec(x.val)}°C` : '') : x.k === 'growth' ? [x.w != null && `${dec(x.w)} kg`, x.h != null && `${dec(x.h)} cm`, x.hc != null && `Π.Κ. ${dec(x.hc)}`].filter(Boolean).join(' · ') : x.val ? `${dec(x.val)} ${x.unit || ''}`.trim() : '';
  return [x.title, v].filter(Boolean).join(' · ') || H.LOGK[x.k]?.[1] || '';
}
const part = (x) => `${H.LOGK[x.k]?.[0] || '•'} ${hl(logLine(x))}`;
const txLink = (x) => (x.tx && store.state.data[x.tx.split('/')[0]]?.recs.get(x.tx.split('/')[1]) ? `<a class="small" href="#/edit/${esc(x.tx)}" data-txlink style="display:inline-block;margin-top:3px;color:var(--brand);text-decoration:none">💶 ${esc(eur(x.cost || 0))} · το έξοδο ›</a>` : '');
const drBox = (x) => (x.dr ? `<div class="small" style="margin-top:4px;white-space:pre-line;border-left:3px solid var(--teal);padding-left:7px">👩‍⚕️ ${hl(x.dr)}</div>` : '');
const logRow = (x) => `<div class="h-item" ${x._med ? `data-medopen="${esc(x._med.id)}"` : `data-log="${esc(x.id)}"`}><div class="row" style="gap:8px;align-items:flex-start"><span class="small muted" style="min-width:38px">${esc(x.t.slice(11, 16))}</span><span>${H.LOGK[x.k]?.[0] || '•'}</span>
  <div class="grow"><div style="font-weight:600">${hl(logLine(x))}${x._med ? ' <span class="h-pill h-teal">αγωγή</span>' : ''}</div>${x.text ? `<div class="small" style="margin-top:2px;white-space:pre-line">${hl(x.text)}</div>` : ''}${txLink(x)}${drBox(x)}</div></div></div>`;
/** one row for entries written together (🌡️ 37,5°C · 💊 Depon 7,5 ml): tapping anywhere opens them together (πυρετός + φάρμακο) */
function openGroup(ids) {
  const all = [...H.logs(), ...H.medDoses()]; const g = ids.split(' ').map((id) => all.find((x) => x.id === id)).filter(Boolean); if (!g.length) return;
  if (g.some((x) => x.k === 'temp')) { feverNow(null, g); return; }
  const own = g.find((x) => !x._med); if (own) logSheet(null, own); else medSheet(ui, g[0]._med);
}
function epRow(g) {
  if (g.length === 1) return logRow(g[0]);
  return `<div class="h-item" data-grp="${esc(g.map((x) => x.id).join(' '))}"><div class="row" style="gap:8px;align-items:flex-start"><span class="small muted" style="min-width:38px">${esc(g[0].t.slice(11, 16))}</span>
    <div class="grow"><div class="row wrap" style="gap:4px 6px;font-weight:600">${g.map((x, i) => `${i ? '<span class="muted">·</span>' : ''}<span>${part(x)}${x._med ? ' <span class="h-pill h-teal">αγωγή</span>' : ''}</span>`).join('')}</div>
    ${g.map((x) => (x.text ? `<div class="small" style="margin-top:2px;white-space:pre-line">${hl(x.text)}</div>` : '') + txLink(x) + drBox(x)).join('')}</div></div></div>`;
}
const relDay = (d) => { const t = today(); if (d === t) return 'Σήμερα'; if (d === addDays(t, -1)) return 'Χθες'; return `${d.slice(8, 10)}/${d.slice(5, 7)}${d.slice(0, 4) === t.slice(0, 4) ? '' : '/' + d.slice(0, 4)}`; };
const nowT = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
function logSheet(k, x = null) {
  k = x?.k || k || 'note'; const K = H.LOGK[k];
  // προτάσεις: όσα έχεις ξαναγράψει (πιο πρόσφατα πρώτα)· στα φάρμακα με την τελευταία δόση
  const seen = new Set(); const prev = H.logs().filter((l) => l.k === k && l.title && !seen.has(H.norm(l.title)) && seen.add(H.norm(l.title))).slice(0, 30);
  const amt = ['med', 'food', 'bottle', 'pump'].includes(k);
  sheet(`<div class="mid">${K[0]} ${x ? K[1] : `Νέο: ${K[1]}`}${H.profiles().length > 1 ? ` · ${esc(H.firstName(H.profile()))}` : ''}</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc((x?.t || nowT()).slice(0, 10))}"></label><label class="f"><span>Ώρα</span><input type="time" name="tm" value="${esc((x?.t || nowT()).slice(11, 16))}"></label></div>
    ${k === 'temp' ? `<label class="f"><span>Θερμοκρασία °C</span><input name="val" inputmode="decimal" data-nocalc value="${esc(dec(x?.val))}" placeholder="38,5"></label><div class="chips" style="margin:-4px 0 10px">${['37,5', '38', '38,5', '39', '39,5'].map((t) => `<button type="button" class="chip" data-tv="${t}">${t}</button>`).join('')}</div>` : ''}
    ${k === 'growth' ? `<div class="grid3"><label class="f"><span>Βάρος kg</span><input name="w" inputmode="decimal" data-nocalc value="${dec(x?.w)}"></label><label class="f"><span>Ύψος cm</span><input name="h" inputmode="decimal" data-nocalc value="${dec(x?.h)}"></label><label class="f"><span>Π.Κ. cm</span><input name="hc" inputmode="decimal" data-nocalc value="${dec(x?.hc)}"></label></div>` : ''}
    ${k !== 'temp' && k !== 'growth' ? `<label class="f"><span>${{ med: 'Φάρμακο', sym: 'Τι συμβαίνει', visit: 'Γιατρός / ειδικότητα', vacc: 'Εμβόλιο', exam: 'Εξετάσεις', teeth: 'Δόντι' }[k] || 'Τίτλος'}</span><input name="title" value="${esc(x?.title || '')}" ${k === 'sym' ? 'placeholder="π.χ. βήχας, εξάνθημα, χτύπησε στο γόνατο"' : ''}></label>${k === 'sym' ? '<div data-gm></div>' : ''}` : ''}
    ${amt ? `<div class="grid2"><label class="f"><span>Ποσότητα</span><input name="val" inputmode="decimal" data-nocalc value="${esc(dec(x?.val))}"></label><label class="f"><span>Μονάδα</span><input name="unit" value="${esc(x?.unit || (k === 'med' ? 'ml' : ''))}"></label></div>` : ''}
    <label class="f"><span>Σημειώσεις</span><textarea name="text" rows="${k === 'note' || k === 'visit' ? 5 : 3}" placeholder="${k === 'sym' ? 'π.χ. βήχει τη νύχτα, ανεβάζει πυρετό όταν κοιμάται' : ''}">${esc(x?.text || '')}</textarea></label>
    ${k === 'med' && !x ? '<button type="button" class="btn sm" data-tomed style="width:auto;margin:-2px 0 10px">🔔 Θέλει πρόγραμμα με υπενθυμίσεις;</button>' : ''}
    ${k === 'sym' || k === 'visit' ? `${x?.dr || k === 'visit' ? '' : `<button type="button" class="btn sm" data-showdr style="width:auto;margin:0 0 10px">👩‍⚕️ + Τι είπε ${H.isAdult() ? 'ο γιατρός' : 'η παιδίατρος'}</button>`}
      <div data-drbox ${x?.dr || k === 'visit' ? '' : 'hidden'}><label class="f"><span>👩‍⚕️ ${k === 'visit' || H.isAdult() ? 'Τι είπε ο γιατρός (οδηγίες, φάρμακα)' : 'Τι είπε η παιδίατρος (επικόλληση από το μήνυμα)'}</span><textarea name="dr" rows="4" placeholder="π.χ. Fucicort 2 φορές την ημέρα για 3 ημέρες. Αν πονάει, παυσίπονο.">${esc(x?.dr || '')}</textarea></label>
      <div data-rxp class="small" style="margin:-4px 2px 8px"></div>
      ${x?.guide ? '' : `<label class="row" data-mkgl style="gap:8px;margin:0 2px 12px" hidden><input type="checkbox" name="mkg" ${k === 'sym' ? 'checked' : ''} style="width:auto"> <span class="small">Κράτα το ως οδηγία ${DR()} για την επόμενη φορά</span></label>`}</div>
      ${k === 'visit' ? '<div data-gm></div>' : ''}${k === 'sym' && !x ? `<label class="row" style="gap:8px;margin:0 2px 12px"><input type="checkbox" name="track" style="width:auto"> <span class="small">📈 Θέλω να γράφω κάθε μέρα πώς πάει (π.χ. ένα χτύπημα)</span></label>` : ''}` : ''}
    ${x && k === 'temp' ? '<button class="btn" data-adv>💡 Τι λένε οι οδηγίες γι\' αυτή τη θερμοκρασία</button>' : ''}
    ${x && ['sym', 'visit', 'note'].includes(k) && x.text ? `<button class="btn" data-mkguide>📋 Κάνε το οδηγία ${DR()}</button>` : ''}
    <button class="btn primary" data-ok>Αποθήκευση</button>${x ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`)?.value.trim() ?? ''; const nv = (n) => { const v = H.num(g(n)); return isNaN(v) ? null : v; };
    const ti = el.querySelector('[name=title]');
    ti?.addEventListener('change', () => { if (!amt) return; const last = H.logs().find((l) => l.k === k && l.title === ti.value.trim() && l.val); if (last && !g('val')) { el.querySelector('[name=val]').value = dec(last.val); el.querySelector('[name=unit]').value = last.unit || ''; } });
    // φάρμακο: πάτα «Depon 7,5 ml» και γράφονται όλα· τα αντιπυρετικά των οδηγιών με τη δόση για το βάρος του
    const fill = (val, unit) => () => { const v = el.querySelector('[name=val]'), u = el.querySelector('[name=unit]'); if (v && val != null) v.value = dec(val); if (u && unit) u.value = unit; };
    const fr = k === 'med' && !H.isAdult() ? (H.feverRules()?.drugs || []).filter((d) => d?.name).map((d) => { const ds = H.doseFor(d, H.latestWeight()?.w); return { t: d.name, sub: ds ? `${dec(ds.ml)} ml` : '', pick: fill(ds?.ml, 'ml') }; }) : [];
    const pi = prev.filter((l) => !fr.some((f) => H.norm(f.t) === H.norm(l.title))).map((l) => ({ t: l.title, sub: amt && l.val != null ? `${dec(l.val)} ${l.unit || ''}`.trim() : '', pick: amt ? fill(l.val, l.unit) : null }));
    if (ti) sugg(ti, [...fr, ...pi], { always: !x, max: x ? 8 : 6 });
    sugg(el.querySelector('[name=unit]'), H.UNITS, { max: 6 });
    el.querySelectorAll('[data-tv]').forEach((b) => (b.onclick = () => { el.querySelector('[name=val]').value = b.dataset.tv; }));
    el.querySelector('[data-showdr]')?.addEventListener('click', (e) => { e.currentTarget.remove(); el.querySelector('[data-drbox]').hidden = false; el.querySelector('[name=dr]').focus(); });
    const mkgl = el.querySelector('[data-mkgl]'); const syncMk = () => { if (mkgl) mkgl.hidden = !g('dr'); };
    el.querySelector('[name=dr]')?.addEventListener('input', syncMk); syncMk();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-tomed]')?.addEventListener('click', () => { close(); medSheet(ui, null, { who: H.firstName(H.profile()), ...(g('title') ? { name: g('title') } : {}) }); });
    const gm = el.querySelector('[data-gm]');
    // οι οδηγίες της παιδιάτρου που ταιριάζουν φαίνονται αμέσως, μόλις γράφεις το σύμπτωμα
    const showG = () => { if (!gm) return; const gs = H.guidesFor(`${g('title')} ${g('text')}`); gm.innerHTML = gs.length ? `<div class="small" style="font-weight:700;margin:-4px 2px 0;color:var(--teal)">📋 Τι λένε οι οδηγίες ${DR()}</div>${gs.map(guideCard).join('')}` : ''; };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-grx]'); if (!b) return; const gd = H.guides().find((y) => y.id === b.dataset.grx); if (gd) rxSheet(ui, { who: H.firstName(H.profile()) || null, text: gd.text }); });
    if (gm) { el.querySelector('[name=title]').addEventListener('input', showG); el.querySelector('[name=text]').addEventListener('input', showG); showG(); }
    const rxp = el.querySelector('[data-rxp]');
    const showRx = () => { if (!rxp) return; const l = parseRx(g('dr')); rxp.innerHTML = l.length ? `💊 Θα φτιαχτεί αγωγή στα Φάρμακα: ${l.map((p) => `<b>${esc(p.name)}</b> ${p.perDay}×/ημέρα${p.durN ? ` για ${p.durN} ${p.durU === 'm' ? 'μήνες' : p.durU === 'w' ? 'εβδομάδες' : 'ημέρες'}` : ''}`).join(', ')} — με ειδοποίηση, αφού πατήσεις Αποθήκευση.` : (g('dr') ? '<span class="muted">Δεν βρέθηκε φάρμακο με πρόγραμμα (χρειάζεται π.χ. «2 φορές την ημέρα για 3 ημέρες»).</span>' : ''); };
    el.querySelector('[name=dr]')?.addEventListener('input', showRx); showRx();
    el.querySelector('[data-adv]')?.addEventListener('click', () => adviceSheet(x));
    el.querySelector('[data-mkguide]')?.addEventListener('click', () => { close(); guideSheet(null, { title: x.title || '', text: x.text, src: `${dFull(x.t.slice(0, 10))}` }); });
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm('Διαγραφή της καταχώρισης;', 'Διαγραφή')) { await store.del(H.SP, x.id); close(); } });
    el.querySelector('[data-ok]').onclick = async () => {
      if (k === 'sym' && !x && el.querySelector('[name=track]')?.checked) {   // με εξέλιξη: γίνεται «συμβάν» που ενημερώνεις κάθε μέρα
        if (!g('title')) { ui.toast('Γράψε τι συμβαίνει'); return; }
        const id = await store.put(H.spOf(), null, { ...C(), ups: [], type: 'hevent', title: g('title'), d: g('d') || today(), text: [g('text'), g('dr') && `👩‍⚕️ ${g('dr')}`].filter(Boolean).join('\n') || null });
        close(); ui.toast('Αποθηκεύτηκε ✓'); setTimeout(() => evSheet(H.events().find((y) => y.id === id)), 60); return;
      }
      const rec = { type: 'hlog', k, t: `${g('d') || today()}T${g('tm') || '12:00'}`, title: g('title') || null, text: g('text') || null, val: k === 'temp' || amt ? nv('val') : null, unit: amt ? g('unit') || null : null };
      if (k === 'sym' || k === 'visit') rec.dr = g('dr') || null;
      if (k === 'growth') Object.assign(rec, { w: nv('w'), h: nv('h'), hc: nv('hc') });
      if (k === 'temp' && rec.val == null) { ui.toast('Γράψε θερμοκρασία'); return; }
      if (!rec.title && !rec.text && rec.val == null && k !== 'growth') { ui.toast('Γράψε κάτι'); return; }
      const id = await store.put(H.spOf(), x?.id || null, { ...(x ? {} : C()), ...rec }); close();
      if (!x && k === 'temp' && !H.isAdult()) { adviceSheet({ ...rec, id }); return; }
      if ((k === 'sym' || k === 'visit') && rec.dr) {
        const child = x ? H.childOf(x) : H.cur();
        if (el.querySelector('[name=mkg]')?.checked) {   // 3. keep it as an instruction for next time
          const keys = [...new Set(H.norm(rec.title || '').split(/[^a-zα-ω]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, Math.max(4, w.length - 2))))].join(', ');
          const gid = await store.put(H.spOf(), null, { ...C(), type: 'hguide', title: rec.title || 'Οδηγία', keys: keys || null, text: rec.dr, src: `${H.firstName(H.profile(child))}, ${dFull(rec.t.slice(0, 10))}` });
          await store.put(H.spOf(), id, { guide: gid });
        }
        if (!x || x.dr !== rec.dr) {                      // 2. the medicines → Φάρμακα, with the reminder (preview, times and notification in the next screen)
          if (parseRx(rec.dr).length) { rxSheet(ui, { who: H.firstName(H.profile(child)) || null, text: rec.dr }); return; }
        }
        ui.toast('Αποθηκεύτηκε ✓'); return;
      }
      ui.toast('Αποθηκεύτηκε ✓');
    };
    setTimeout(() => el.querySelector(k === 'temp' ? '[name=val]' : '[name=title]')?.focus(), 50);
  });
}

// ---------- pediatrician's instructions ----------
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const whenTxt = (d) => { const t = new Date(); t.setHours(0, 0, 0, 0); const dd = new Date(d); dd.setHours(0, 0, 0, 0); const diff = Math.round((dd - t) / 864e5); return `${diff === 0 ? '' : diff === 1 ? 'αύριο ' : diff === -1 ? 'χθες ' : dFull(d.toISOString().slice(0, 10)) + ' '}${hhmm(d)}`; };
const guideCard = (g) => `<div class="card" style="background:var(--chip);box-shadow:none;margin:8px 0;padding:10px 12px"><div class="row"><b class="grow">📋 ${esc(g.title)}</b>${g.src ? `<span class="small muted">${esc(g.src)}</span>` : ''}</div><div class="small" style="white-space:pre-line;margin-top:4px">${esc(g.text || '')}</div>
  ${g.id && parseRx(g.text || '').length ? `<button type="button" class="btn sm" data-grx="${esc(g.id)}" style="width:auto;margin:8px 0 0">🔔 Υπενθυμίσεις για ${esc(parseRx(g.text).map((p) => p.name).join(', '))}</button>` : ''}</div>`;
/** after a temperature: what the instructions say (give X ml of Y — with ✓ «Το έδωσα» — or wait) */
function adviceSheet(rec) {
  const at = new Date(rec.t); const a = H.feverAdvice(H.childOf(rec), rec.val, at); const P = H.feverRules();
  const name = H.profiles().length > 1 ? ` · ${esc(H.firstName(H.profile(H.childOf(rec))))}` : '';
  let body = `<div class="mid">🌡️ ${dec(rec.val)}°C${name}</div><div class="small muted">${dFull(rec.t.slice(0, 10))} ${rec.t.slice(11, 16)}</div>`;
  if (a.state === 'none') {
    body += `<div class="card" style="margin-top:10px">Δεν έχεις γράψει ακόμα τις οδηγίες της παιδιάτρου για τον πυρετό (από πόσο, ποιο φάρμακο, πόσο ανά κιλό, κάθε πόσες ώρες).<button class="btn primary" data-fe style="margin-top:10px">📋 Γράψε τις οδηγίες πυρετού</button></div>`;
  } else if (a.state === 'ok') {
    body += `<div class="card" style="margin-top:10px">✅ ${esc(a.reason)}</div>`;
  } else if (a.state === 'give') {
    const w = a.weight; const old = w && (new Date() - new Date(w.d)) / 864e5 > 90;
    body += `<div class="card" style="margin-top:10px;border:2px solid var(--teal)"><div class="small muted">Σύμφωνα με τις οδηγίες:</div>
      <div style="font-size:22px;font-weight:800;margin:4px 0">💊 ${esc(a.drug.name)} ${a.dose ? `${dec(a.dose.ml)} ml` : ''}</div>
      ${a.dose ? `<div class="small muted">${esc(a.dose.how)}${w ? ` · βάρος από ${dFull(w.d)}` : ''}</div>` : `<div class="small" style="color:var(--red)">${w ? 'Λείπει κάτι από τη δόση στις οδηγίες.' : 'Δεν υπάρχει βάρος — γράψε μια 📏 Μέτρηση.'}</div>`}
      ${old ? `<div class="small" style="color:#a86a10;margin-top:4px">⚠️ Το βάρος είναι παλιό (${dFull(w.d)}) — αν έχει αλλάξει, γράψε νέα 📏 Μέτρηση.</div>` : ''}
      <div class="small" style="margin-top:6px">${esc(a.reason)}</div>
      ${a.next.length ? `<div class="small muted" style="margin-top:4px">${a.next.map((n) => `${esc(n.name)}: τελευταία ${whenTxt(new Date(n.last.t))}`).join(' · ')}</div>` : ''}</div>
      ${a.dose ? `<button class="btn primary" data-gave>✓ Το έδωσα (${esc(a.drug.name)} ${dec(a.dose.ml)} ml)</button>` : ''}`;
  } else {
    body += `<div class="card" style="margin-top:10px;border:2px solid var(--red)"><b>⏳ ${esc(a.reason)}</b>
      <div class="small" style="margin-top:6px">${a.next.filter((n) => n.at).map((n) => `${esc(n.name)}: από ${whenTxt(n.at)}`).join('<br>')}</div></div>`;
  }
  if (P?.notes && a.state !== 'none') body += `<div class="small" style="white-space:pre-line;margin:4px 2px 10px">📋 ${esc(P.notes)}</div>`;
  if (a.state !== 'none') body += `<div class="small muted" style="margin:0 2px 10px">Υπολογισμός από τις οδηγίες που έχεις γράψει και το τελευταίο βάρος — αν κάτι δεν σου φαίνεται σωστό, ρώτα την παιδίατρο.</div>`;
  body += `<button class="btn ghost" data-x>Κλείσιμο</button>`;
  sheet(body, (el, close) => {
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('[data-fe]')?.addEventListener('click', () => { close(); feverSheet(); });
    el.querySelector('[data-gave]')?.addEventListener('click', async () => {
      const r = rec.child ? { child: rec.child } : {};
      await store.put(H.spOf(), null, { ...r, type: 'hlog', k: 'med', t: nowT(), title: a.drug.name, val: a.dose.ml, unit: 'ml', text: `Για πυρετό ${dec(rec.val)}°C (οδηγίες)` });
      close(); ui.toast(`✓ ${a.drug.name} ${dec(a.dose.ml)} ml`);
    });
  });
}
/** 🌡️ Πυρετός: θερμοκρασία + (αν δόθηκε) φάρμακο σε ένα βήμα. Δείχνει αμέσως τι λένε οι οδηγίες (ποιο αντιπυρετικό, πόσο, από πότε),
 *  αλλά το τι δόθηκε το γράφεις πάντα εσύ — και όταν οι οδηγίες λένε «όχι ακόμα». edit = οι εγγραφές μιας γραμμής (θερμοκρασία [+ φάρμακο]) για αλλαγή. */
function feverNow(child = null, edit = null) {
  if (child && H.profiles().some((p) => p.id === child)) { H.setCur(child); ui?.render(); }
  const T0 = edit?.find((x) => x.k === 'temp') || null, M0 = edit?.find((x) => x.k === 'med' && !x._med) || null;
  const ago = (t) => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 60 ? `${m}΄` : m < 48 * 60 ? `${Math.floor(m / 60)}ω${m % 60 ? ` ${m % 60}΄` : ''}` : `${Math.floor(m / 1440)} μέρες`; };
  const t0 = T0?.t || nowT();
  // φάρμακα για επιλογή: των οδηγιών (με τη δόση για το βάρος του) + όσα έχετε δώσει πρόσφατα
  const opts = () => {
    const w = H.latestWeight()?.w; const out = [];
    // τα αντιπυρετικά των οδηγιών + ό,τι άλλο δόθηκε τον τελευταίο μήνα (όχι όλα τα παλιά)· χωρίς δόση: τη διαλέγεις από κάτω
    for (const d of (H.feverRules()?.drugs || []).filter((x) => x?.name)) { const ds = H.doseFor(d, w); out.push({ t: d.name, rec: ds?.ml ?? null, unit: 'ml' }); }
    const seen = new Set(out.map((o) => H.norm(o.t))); const from = addDays(today(), -30);
    for (const l of H.logs().filter((x) => x.k === 'med' && x.title && x.t.slice(0, 10) >= from)) { if (seen.has(H.norm(l.title)) || out.length >= 6) continue; seen.add(H.norm(l.title)); out.push({ t: l.title, rec: null, unit: l.unit || 'ml' }); }
    return out;
  };
  let pick = M0 ? { t: M0.title, val: M0.val, unit: M0.unit } : null;
  sheet(`<div class="row"><div class="mid grow">🌡️ ${edit ? 'Πυρετός' : 'Πυρετός'}</div><button class="btn sm ghost" data-x style="width:auto;margin:0">✕</button></div>
    ${edit ? '' : '<div data-kids class="chips" style="margin-top:8px"></div>'}
    <div class="row" style="gap:8px;margin-top:12px"><button type="button" class="btn" data-st="-1" style="width:56px;margin:0;font-size:20px">−</button>
      <input name="val" inputmode="decimal" data-nocalc placeholder="°C" autocomplete="off" value="${esc(dec(T0?.val))}" style="flex:1;min-width:0;width:auto;text-align:center;font-size:26px;font-weight:800;padding:8px">
      <button type="button" class="btn" data-st="1" style="width:56px;margin:0;font-size:20px">+</button></div>
    <div class="chips" style="margin:8px 0 4px;justify-content:center">${['37,5', '38', '38,5', '39', '39,5'].map((t) => `<button type="button" class="chip" data-tv="${t}">${t}</button>`).join('')}</div>
    <div class="row" style="gap:8px;margin:6px 0 2px"><input type="date" name="d" value="${esc(t0.slice(0, 10))}" style="flex:1.3;min-width:0"><input type="time" name="tm" value="${esc(t0.slice(11, 16))}" style="flex:1;min-width:0"></div>
    <div data-adv></div>
    <div class="card" style="background:var(--chip);box-shadow:none;padding:10px 12px;margin:8px 0"><b>💊 Έδωσες φάρμακο;</b>
      <div class="chips" data-meds style="margin-top:8px"></div>
      <div data-dose hidden style="margin-top:8px"><div class="small muted" style="margin:0 2px 4px">Πόσο;</div><div class="chips" data-dch></div>
        <div class="row" style="gap:6px;margin-top:6px"><input name="mt" placeholder="Φάρμακο" style="flex:2;min-width:0"><input name="mv" inputmode="decimal" data-nocalc placeholder="ml" style="flex:1;min-width:0"></div></div></div>
    <label class="f"><span>Σημείωση (προαιρετικά)</span><input name="text" value="${esc(T0?.text || '')}" placeholder="π.χ. πολύ ζεστός, τον έδωσα για τον ύπνο"></label>
    <button class="btn primary" data-save>Αποθήκευση</button>${edit ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}`, (el, close) => {
    const inp = el.querySelector('[name=val]');
    const T = () => { const v = H.num(inp.value); return isNaN(v) ? null : v; };
    const kids = () => { const box = el.querySelector('[data-kids]'); if (!box) return; const ps = H.profiles(); box.innerHTML = ps.length > 1 ? ps.map((p) => `<button class="chip ${p.id === H.cur() ? 'on' : ''}" data-fc="${esc(p.id)}">${H.face(p)} ${esc(H.firstName(p))}</button>`).join('') : ''; box.querySelectorAll('[data-fc]').forEach((b) => (b.onclick = () => { H.setCur(b.dataset.fc); ui?.render(); kids(); meds(); draw(); })); };
    const meds = () => {
      const o = opts(); const box = el.querySelector('[data-meds]'); const other = pick && (pick.other || !o.some((x) => H.norm(x.t) === H.norm(pick.t)));
      box.innerHTML = `<button type="button" class="chip ${pick ? '' : 'on'}" data-mi="-1">Όχι</button>${o.map((x, i) => `<button type="button" class="chip ${pick && !other && H.norm(pick.t) === H.norm(x.t) ? 'on' : ''}" data-mi="${i}">${esc(x.t)}</button>`).join('')}<button type="button" class="chip ${other ? 'on' : ''}" data-mi="o">Άλλο…</button>`;
      // η δόση: την επιλέγεις εσύ — πρόταση των οδηγιών και όσες έχεις ξαναδώσει από αυτό
      const dz = el.querySelector('[data-dose]'), mt = el.querySelector('[name=mt]'), mv = el.querySelector('[name=mv]');
      dz.hidden = !pick; mt.hidden = !other; if (pick) { mt.value = pick.t || ''; mv.value = dec(pick.val); }
      const cur = pick && !other ? o.find((x) => H.norm(x.t) === H.norm(pick.t)) : null; const dv = new Map();
      if (cur?.rec != null) dv.set(dec(cur.rec), 'οδηγίες');
      if (pick && pick.t) for (const l of H.logs().filter((x) => x.k === 'med' && x.val != null && H.norm(x.title || '') === H.norm(pick.t))) { if (dv.size >= 4) break; if (!dv.has(dec(l.val))) dv.set(dec(l.val), ''); }
      el.querySelector('[data-dch]').innerHTML = [...dv].map(([v, why]) => `<button type="button" class="chip ${mv.value === v ? 'on' : ''}" data-dv="${esc(v)}">${esc(v)} ${esc(cur?.unit || pick?.unit || 'ml')}${why ? ` <span class="small muted">· ${why}</span>` : ''}</button>`).join('');
      el.querySelectorAll('[data-dv]').forEach((b) => (b.onclick = () => { mv.value = b.dataset.dv; el.querySelectorAll('[data-dv]').forEach((x) => x.classList.toggle('on', x === b)); }));
      box.querySelectorAll('[data-mi]').forEach((b) => (b.onclick = () => { const v = b.dataset.mi;
        if (v === '-1') pick = null; else if (v === 'o') { pick = { t: '', val: null, unit: 'ml', other: 1 }; meds(); mt.focus(); return; } else pick = { t: o[Number(v)].t, val: null, unit: o[Number(v)].unit };
        meds(); draw(); }));
    };
    const draw = () => {
      const box = el.querySelector('[data-adv]'); const c = edit ? H.childOf(edit[0]) : H.cur(); const P = H.feverRules(); const t = T();
      const last = !edit && H.logs(c).filter((x) => x.k === 'temp' || x.k === 'med')[0];
      let h = last ? `<div class="small muted center" style="margin:6px 0">Τελευταία: ${H.episodes(H.logs(c).filter((x) => x.k === 'temp' || x.k === 'med'))[0].map((x) => `${H.LOGK[x.k][0]} ${esc(logLine(x))}`).join(' · ')} · ${relDay(last.t.slice(0, 10)).toLowerCase()} ${last.t.slice(11, 16)} (πριν ${ago(last.t)})</div>` : '';
      if (edit || H.isAdult(c) || !P || !(P.drugs || []).some((d) => d?.name)) { box.innerHTML = h + (!edit && !H.isAdult(c) && !P ? `<div class="small muted center" style="margin:4px 0">Δεν έχουν γραφτεί οδηγίες πυρετού · <button class="h-lnk" data-fe>γράψ' τες</button></div>` : ''); el.querySelector('[data-fe]')?.addEventListener('click', () => { close(); feverSheet(); }); return; }
      const a = H.feverAdvice(c, t ?? undefined, new Date()); const w = a.weight;
      if (a.state === 'ok') h += `<div class="h-adv ok card">✅ ${esc(a.reason)}</div>`;
      else if (a.state === 'give') h += `<div class="h-adv give card"><div class="small muted">${t == null ? 'Αν χρειαστεί αντιπυρετικό τώρα:' : 'Σύμφωνα με τις οδηγίες:'}</div><div style="font-size:21px;font-weight:800;margin:2px 0">💊 ${esc(a.drug.name)}${a.dose ? ` ${dec(a.dose.ml)} ml` : ''}</div><div class="small">${esc(a.reason)}</div>${w && (new Date() - new Date(w.d)) / 864e5 > 90 ? `<div class="small" style="color:var(--amber)">⚠️ Το βάρος είναι παλιό (${dFull(w.d)})</div>` : ''}</div>`;
      else { const nx = (a.all || []).filter((n) => n.at).sort((x, y) => x.at - y.at)[0]; h += `<div class="h-adv wait card"><b>⏳ Όχι ακόμα αντιπυρετικό</b>${nx ? `<div class="small" style="margin-top:3px">Το επόμενο: <b>${esc(nx.name)}</b> από <b>${whenTxt(nx.at)}</b></div>` : ''}</div>`; }
      h += `<div class="small muted" style="margin:4px 2px">${(a.all || []).map((n) => { const okNow = !n.at || n.at <= new Date(); return `${esc(n.name)}: ${n.last ? `τελ. ${whenTxt(new Date(n.last.t))}` : '—'} → <b style="color:${okNow ? 'var(--green)' : 'var(--red)'}">${okNow ? 'τώρα' : whenTxt(n.at)}</b>`; }).join(' · ')}</div>`;
      box.innerHTML = h;
      // η πρόταση των οδηγιών φαίνεται πάνω στο κουμπί του φαρμάκου
      el.querySelectorAll('[data-meds] [data-mi]').forEach((b) => b.classList.toggle('h-sug', a.state === 'give' && b.textContent.startsWith(a.drug.name)));
    };
    kids(); meds(); draw();
    inp.addEventListener('input', draw);
    el.querySelectorAll('[data-tv]').forEach((b) => (b.onclick = () => { inp.value = b.dataset.tv; draw(); }));
    el.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { const v = T() ?? 37.5; inp.value = dec(Math.round((v + Number(b.dataset.st) / 10) * 10) / 10); draw(); }));
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await ui.confirm('Διαγραφή της θερμοκρασίας και του φαρμάκου της;', 'Διαγραφή'))) return; for (const x of [T0, M0].filter(Boolean)) await store.del(x._sp || H.SP, x.id); close(); });
    el.querySelector('[data-save]').onclick = async () => {
      const tv = T(); if (tv == null && !pick) { ui.toast('Γράψε θερμοκρασία'); inp.focus(); return; }
      if (pick) { const v = H.num(el.querySelector('[name=mv]').value); pick = { ...pick, t: pick.other ? el.querySelector('[name=mt]').value.trim() : pick.t, val: isNaN(v) ? null : v }; }
      if (pick && !pick.t) { ui.toast('Γράψε ποιο φάρμακο'); return; }
      const at = `${el.querySelector('[name=d]').value || today()}T${el.querySelector('[name=tm]').value || nowT().slice(11)}`; const note = el.querySelector('[name=text]').value.trim() || null;
      const r = edit ? (edit[0].child ? { child: edit[0].child } : {}) : C(); const sp = T0?._sp || M0?._sp || H.spOf();
      if (tv != null) await store.put(sp, T0?.id || null, { ...(T0 ? {} : r), type: 'hlog', k: 'temp', t: at, val: tv, text: note });
      else if (T0) await store.del(sp, T0.id);
      if (pick) await store.put(sp, M0?.id || null, { ...(M0 ? {} : r), type: 'hlog', k: 'med', t: at, title: pick.t, val: pick.val, unit: pick.unit || 'ml', ...(tv == null ? { text: note } : {}) });
      else if (M0) await store.del(sp, M0.id);
      close(); ui.toast(`✓ ${[tv != null && `${dec(tv)}°C`, pick && `${pick.t}${pick.val != null ? ` ${dec(pick.val)} ml` : ''}`].filter(Boolean).join(' · ')}`);
    };
  });
}
// ---------- 📤 οι πυρετοί για την παιδίατρο (μόνο από το 📤 πάνω δεξιά) ----------
function reportSheet() {
  const t = today(); const yd = addDays(t, -1); const st = H.illnessStart() || t;
  const R = [['t', 'Σήμερα', t, t], ['y', 'Χθες', yd, yd], ['2', 'Χθες + σήμερα', yd, t], ['all', 'Όλη η αρρώστια', st, t]];
  let rg = 't';
  sheet(`<div class="row"><div class="mid grow">🌡️ Πυρετοί για ${H.isAdult() ? 'τον γιατρό' : 'την παιδίατρο'} · ${esc(H.firstName(H.profile()))}</div><button class="btn sm ghost" data-x style="width:auto;margin:0">✕</button></div>
    <div class="chips" data-rg style="margin:10px 0 8px">${R.map(([k, l]) => `<button type="button" class="chip ${k === rg ? 'on' : ''}" data-r="${k}">${l}</button>`).join('')}</div>
    <label class="f"><span>Λίγα λόγια (προαιρετικά)</span><textarea name="desc" rows="2" placeholder="π.χ. βήχει πολύ, ανεβάζει πυρετό όταν κοιμάται"></textarea></label>
    <pre data-pv style="white-space:pre-wrap;font:14px/1.5 system-ui;background:var(--chip);border-radius:12px;padding:10px 12px;max-height:40vh;overflow:auto;margin:6px 0 10px"></pre>
    <button class="btn primary" data-sh>💬 Στείλε (Viber, email…)</button><button class="btn ghost" data-cp>📋 Αντιγραφή</button>`, (el, close) => {
    let txt = '';
    const draw = () => { const r = R.find((x) => x[0] === rg); txt = H.feverText(H.cur(), r[2], r[3], el.querySelector('[name=desc]').value); el.querySelector('[data-pv]').textContent = txt.trim() ? txt : 'Δεν υπάρχουν θερμοκρασίες σε αυτό το διάστημα.'; };
    draw();
    el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { rg = b.dataset.r; el.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    el.querySelector('[name=desc]').addEventListener('input', draw);
    el.querySelector('[data-x]').onclick = close;
    const copy = async () => { try { await navigator.clipboard.writeText(txt); ui.toast('Αντιγράφηκε ✓'); } catch { ui.toast('Δεν αντιγράφηκε'); } };
    el.querySelector('[data-cp]').onclick = copy;
    el.querySelector('[data-sh]').onclick = async () => { try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e?.name === 'AbortError') return; } copy(); };
  });
}
function feverSheet() {
  const P = H.feverRules() || {}; const D = [...(P.drugs || []), {}, {}].slice(0, 2);
  const drugHtml = (d, i) => `<div class="card" style="padding:10px;margin:8px 0;background:var(--chip);box-shadow:none" data-drug="${i}">
    <b>${i === 0 ? '1ο φάρμακο (πρώτα)' : '2ο φάρμακο (αν δεν επιτρέπεται ακόμα το 1ο)'}</b>
    <div class="grid2" style="margin-top:6px"><label class="f"><span>Όνομα</span><input data-f="name" value="${esc(d.name || '')}" placeholder="${i ? 'π.χ. Algofren' : 'π.χ. Depon'}"></label><label class="f"><span>Άλλα ονόματα (,)</span><input data-f="alias" value="${esc(d.alias || '')}" placeholder="${i ? 'αλγκοφρεν, ibuprofen' : 'ντεπον, παρακεταμόλη'}"></label></div>
    <label class="f"><span>Δόση</span><select data-f="mode">${[['kgdiv', 'ml = κιλά ÷ αριθμό (π.χ. ½ των κιλών → 2)'], ['mgkg', 'mg ανά κιλό (+ συγκέντρωση σιροπιού)'], ['mlkg', 'ml ανά κιλό'], ['fixed', 'σταθερά ml']].map(([v, l]) => `<option value="${v}" ${(d.mode || 'kgdiv') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="grid3" data-m="mgkg mlkg"><label class="f" data-m="mgkg mlkg"><span data-pl>${d.mode === 'mlkg' ? 'ml/kg' : 'mg/kg'}</span><input data-f="perKg" inputmode="decimal" data-nocalc value="${esc(d.perKg || '')}"></label><label class="f" data-m="mgkg"><span>mg στο σιρόπι</span><input data-f="concMg" inputmode="decimal" data-nocalc value="${esc(d.concMg || '')}" placeholder="π.χ. 120"></label><label class="f" data-m="mgkg"><span>ανά ml</span><input data-f="concMl" inputmode="decimal" data-nocalc value="${esc(d.concMl || '')}" placeholder="π.χ. 5"></label></div>
    <div data-m="kgdiv"><label class="f"><span>Κιλά διά</span><input data-f="div" inputmode="decimal" data-nocalc value="${esc(d.div || '')}" placeholder="${i ? 'π.χ. 3' : 'π.χ. 2'}"></label></div>
    <div data-m="fixed"><label class="f"><span>ml</span><input data-f="fixed" inputmode="decimal" data-nocalc value="${esc(d.fixed || '')}"></label></div>
    <div class="grid2"><label class="f"><span>Ίδιο φάρμακο κάθε (ώρες)</span><input data-f="everyH" inputmode="decimal" data-nocalc value="${esc(d.everyH || '')}"></label><label class="f"><span>Μέγιστο ml ανά δόση (αν υπάρχει)</span><input data-f="maxMl" inputmode="decimal" data-nocalc value="${esc(d.maxMl || '')}"></label></div></div>`;
  sheet(`<div class="mid">📋 Οδηγίες πυρετού</div><div class="small muted" style="margin:4px 2px 8px">Γράψε τα όπως τα είπε η παιδίατρος (ή όπως γράφει η συσκευασία για το βάρος του). Ισχύουν για όλα τα παιδιά — η δόση βγαίνει από το βάρος του καθενός.</div>
    <div class="grid2"><label class="f"><span>Αντιπυρετικό από (°C)</span><input name="threshold" inputmode="decimal" data-nocalc value="${esc(P.threshold || '')}" placeholder="π.χ. 38"></label><label class="f"><span>Διαφορά ανάμεσα στα 2 φάρμακα (ώρες)</span><input name="crossH" inputmode="decimal" data-nocalc value="${esc(P.crossH || '')}" placeholder="π.χ. 4"></label></div>
    ${D.map(drugHtml).join('')}
    <label class="f"><span>Άλλες οδηγίες (π.χ. πότε να την πάρετε τηλέφωνο)</span><textarea name="notes" rows="3">${esc(P.notes || '')}</textarea></label>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const sync = () => el.querySelectorAll('[data-drug]').forEach((c) => { const m = c.querySelector('[data-f=mode]').value; c.querySelectorAll('[data-m]').forEach((x) => { x.style.display = x.dataset.m.split(' ').includes(m) ? '' : 'none'; }); c.querySelector('[data-pl]').textContent = m === 'mlkg' ? 'ml/kg' : 'mg/kg'; });
    el.querySelectorAll('[data-f=mode]').forEach((x) => x.addEventListener('change', sync)); sync();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const drugs = [...el.querySelectorAll('[data-drug]')].map((c) => Object.fromEntries([...c.querySelectorAll('[data-f]')].map((i) => [i.dataset.f, i.value.trim() || null]))).filter((d) => d.name);
      const v = (n) => el.querySelector(`[name=${n}]`).value.trim() || null;
      if (!v('threshold') || !drugs.length) { ui.toast('Γράψε το όριο πυρετού και τουλάχιστον ένα φάρμακο'); return; }
      await store.put(H.SP, 'hfever', { type: 'hfever', threshold: v('threshold'), crossH: v('crossH'), withinH: null, notes: v('notes'), drugs }); close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function guideSheet(g = null, pre = {}) {
  const v = g || pre;
  sheet(`<div class="mid">📋 ${g ? `Οδηγία ${DR()}` : `Νέα οδηγία ${DR()}`}</div>
    <label class="f" style="margin-top:10px"><span>Για τι (π.χ. Λαρυγγίτιδα)</span><input name="title" value="${esc(v.title || '')}"></label>
    <label class="f"><span>Λέξεις που τη φέρνουν (,) — π.χ. βήχας, λαρυγγ, κρουπ</span><input name="keys" value="${esc(v.keys || '')}"></label>
    <label class="f"><span>Τι είπε η παιδίατρος</span><textarea name="text" rows="7">${esc(v.text || '')}</textarea></label>
    <label class="f"><span>Από πότε / ποιος</span><input name="src" value="${esc(v.src || '')}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${g ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const val = (n) => el.querySelector(`[name=${n}]`).value.trim() || null;
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Διαγραφή «${esc(g.title)}»;`, 'Διαγραφή')) { await store.del(H.SP, g.id); close(); } });
    el.querySelector('[data-ok]').onclick = async () => {
      if (!val('title') || !val('text')) { ui.toast('Γράψε τίτλο και οδηγία'); return; }
      await store.put(g?._sp || H.spOf(), g?.id || null, { ...(g ? {} : C()), type: 'hguide', title: val('title'), keys: val('keys'), text: val('text'), src: val('src') }); close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function guidesSheet() {
  const P = H.feverRules(); const w = H.latestWeight();
  const doses = (P?.drugs || []).map((d) => { const x = H.doseFor(d, w?.w); return `${esc(d.name)}: ${x ? `<b>${dec(x.ml)} ml</b>` : '—'}${d.everyH ? ` · κάθε ${esc(d.everyH)}ω` : ''}`; }).join('<br>');
  sheet(`<div class="row"><div class="mid grow">📋 Οδηγίες ${DR()}</div><button class="btn sm ghost" data-x style="width:auto;margin:0">✕</button></div>
    <div class="card" style="margin-top:10px"><div class="row"><b class="grow">🌡️ Πυρετός</b><button class="btn sm" data-fe style="width:auto;margin:0">${P ? '✎' : '+ Γράψε'}</button></div>
    ${P ? `<div class="small" style="margin-top:6px">Αντιπυρετικό από ${esc(P.threshold)}°C${P.crossH ? ` · ${esc(P.drugs?.[0]?.name || '')} ↔ ${esc(P.drugs?.[1]?.name || '')}: διαφορά ${esc(P.crossH)}ω` : ''}</div>
      <div class="small" style="margin-top:6px">${esc(H.firstName(H.profile()))}${w ? ` (${dec(w.w)} kg, ${dFull(w.d)})` : ' (χωρίς βάρος)'}:<br>${doses}</div>` : '<div class="small muted" style="margin-top:6px">Δεν έχουν γραφτεί ακόμα.</div>'}</div>
    <div class="row" style="margin:12px 2px 4px"><b class="grow">Για συμπτώματα</b><button class="btn sm" data-ng style="width:auto;margin:0">+ Οδηγία</button></div>
    ${H.guides().map((g) => guideCard(g).replace('<b class="grow">', `<b class="grow" data-g="${esc(g.id)}" style="cursor:pointer">`).replace('</b>', ' <span class="small muted" style="font-weight:400">✎</span></b>')).join('') || '<div class="small muted" style="margin:4px 2px">Καμία ακόμα. Γράψε μία εδώ ή στο «Τι είπε η παιδίατρος» ενός Συμβάντος.</div>'}`, (el, close) => {
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-grx]'); if (!b) return; const gd = H.guides().find((y) => y.id === b.dataset.grx); if (gd) { close(); rxSheet(ui, { who: H.firstName(H.profile()) || null, text: gd.text }); } });
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('[data-fe]').onclick = () => { close(); feverSheet(); };
    el.querySelector('[data-ng]').onclick = () => { close(); guideSheet(); };
    el.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { close(); guideSheet(H.guides().find((x) => x.id === b.dataset.g)); }));
  });
}

// ---------- tabs ----------
// εξετάσεις σε κάρτες: ανά κατηγορία, τελευταία τιμή (χρώμα αν είναι εκτός), μικρό διάγραμμα, προηγούμενη τιμή
function spark(vals) {
  const v = vals.filter((x) => !isNaN(x)); if (v.length < 2) return '';
  const W = 74, Hh = 22, lo = Math.min(...v), hi = Math.max(...v), k = hi - lo || 1;
  const pts = v.map((y, i) => `${(i / (v.length - 1)) * (W - 4) + 2},${Hh - 2 - ((y - lo) / k) * (Hh - 4)}`).join(' ');
  return `<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" style="display:block"><polyline points="${pts}" fill="none" stroke="var(--teal)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${pts.split(' ').pop().split(',')[0]}" cy="${pts.split(' ').pop().split(',')[1]}" r="2.6" fill="var(--teal)"/></svg>`;
}
function labCards(res, dates) {
  const last = H.labs()[0]; const keys = [...new Set(res.map((r) => r.key))];
  const groups = [...H.GROUPS, ...new Set(keys.filter((k) => !H.ANALYTES[k]).map(H.aGroup))];
  const out = res.filter((r) => r.lab.d === dates[0] && r.flag);
  let h = `<div class="card"><div class="row"><div class="grow"><b>Τελευταίες: ${dFull(dates[0])}</b><div class="small muted">${esc(last?.place || '')} · ${dates.length} ${dates.length === 1 ? 'φορά' : 'φορές'} συνολικά</div></div>
    <button class="btn sm" data-lab="${dates[0]}" style="width:auto">Όλο το φύλλο</button></div>
    ${out.length ? `<div class="row wrap" style="gap:6px;margin-top:8px">${out.map((r) => `<button class="h-pill h-${r.flag === 'hi' ? 'red' : 'blue'}" data-trend="${esc(r.key)}" style="border:0;cursor:pointer">${esc(H.aName(r.key).replace(/\s*\(.*\)/, ''))} ${r.flag === 'hi' ? '↑' : '↓'}</button>`).join('')}</div>` : '<div class="small" style="margin-top:6px;color:var(--green)">✓ Όλα μέσα στα όρια</div>'}</div>`;
  for (const g of groups) {
    const ks = keys.filter((k) => H.aGroup(k) === g).sort((a, b) => Object.keys(H.ANALYTES).indexOf(a) - Object.keys(H.ANALYTES).indexOf(b)); if (!ks.length) continue;
    h += `<h2>${esc(g)}</h2><div class="list">`;
    for (const k of ks) {
      const rs = res.filter((x) => x.key === k).sort((a, b) => (a.lab.d < b.lab.d ? -1 : 1)); const L = rs[rs.length - 1], P = rs[rs.length - 2];
      const n = (r) => H.num(r?.value); const d = P && !isNaN(n(L)) && !isNaN(n(P)) ? n(L) - n(P) : null;
      h += `<div class="item click" data-trend="${esc(k)}" style="gap:10px">
        <div class="grow" style="min-width:0"><div class="t" style="white-space:normal">${esc(H.aName(k))}</div>
          <div class="s">${L.lab.d !== dates[0] ? `${dFull(L.lab.d)} · ` : ''}${L.ref ? `όρια ${esc(L.ref)}` : ''}${P ? ` · πριν ${esc(P.value)}` : ''}</div></div>
        ${spark(rs.map(n))}
        <div style="text-align:right;min-width:78px"><b class="h-${L.flag}" style="font-size:16px">${esc(String(L.value).length > 16 ? String(L.value).slice(0, 16) + '…' : L.value)}${L.flag === 'hi' ? ' ↑' : L.flag === 'lo' ? ' ↓' : ''}</b>
          <div class="small muted">${esc(L.unit)}${d ? ` <span style="color:var(--muted)">${d > 0 ? '▲' : '▼'}</span>` : ''}</div></div></div>`;
    }
    h += '</div>';
  }
  return h;
}
// ενοχλήσεις (hevent) μέσα στο ημερολόγιο
const evDays = (d) => Math.round((new Date(today()) - new Date(d)) / 864e5);
function evRow(e) {
  const last = (e.ups || []).slice(-1)[0]; const fe = EVF.find((x) => x[0] === last?.f);
  return `<div class="h-item" data-ev="${esc(e.id)}" style="padding:9px 2px"><div class="row" style="gap:8px;align-items:flex-start"><span>🩹</span><div class="grow"><div style="font-weight:600">${hl(e.title)} <span class="small muted" style="font-weight:400">· ${evDays(e.d) === 0 ? 'από σήμερα' : `${evDays(e.d)} ${evDays(e.d) === 1 ? 'μέρα' : 'μέρες'}`}</span></div>
    ${last ? `<div class="small muted">${fe ? fe[1] + ' ' : ''}${esc((last.text || '').slice(0, 70))}</div>` : ''}</div><span class="small" style="color:var(--teal);white-space:nowrap">Πώς είναι; ›</span></div></div>`;
}
function evDayRow(x) {
  const e = x._ev, u = x._evu; const fe = u && EVF.find((f) => f[0] === u.f);
  return `<div class="h-item" data-ev="${esc(e.id)}"><div class="row" style="gap:8px;align-items:flex-start"><span class="small muted" style="min-width:38px"></span><span>🩹</span><div class="grow">
    <div style="font-weight:600">${hl(e.title)}${u ? '' : e.done ? ` <span class="small muted" style="font-weight:400">· έγινε καλά${e.done !== true ? ' ' + dFull(e.done) : ''}</span>` : ''}</div>
    ${u ? `<div class="small">${fe ? fe[1] + ' ' : ''}${hl(u.text || '')}</div>` : e.text ? `<div class="small">${hl(e.text)}</div>` : ''}</div></div></div>`;
}
/** a day's items: diary entries written together become one group (array); labs, visits, ενοχλήσεις stay single */
function dayGroups(xs) {
  const out = []; let run = [];
  const flush = () => { if (run.length) out.push(...H.episodes(run).map((g) => (g.length > 1 ? g : g[0]))); run = []; };
  for (const x of xs) { if (x._lab || x._visit || x._ev) { flush(); out.push(x); } else run.push(x); }
  flush(); return out;
}
const TAB = {
  meds() {
    const l = H.medsFor(); const on = l.filter((m) => !MD.status(m).over), off = l.filter((m) => MD.status(m).over);
    return `<div class="grid2" style="margin-bottom:10px"><button class="btn primary" data-newmed style="margin:0">+ Φάρμακο</button><button class="btn" data-rxmed style="margin:0">📋 Από συνταγή</button></div>
      ${l.length ? '' : `<div class="card muted small">Φάρμακα με ώρες και υπενθύμιση για ${esc(H.firstName(H.profile()))}: «3 φορές την ημέρα για 10 μέρες», «κάθε 6 ώρες», «χωρίς τέλος». Πατάς ✓ όταν δίνεις τη δόση και μπαίνει και στο Ημερολόγιο.</div>`}
      ${on.length ? `<h2>Τώρα</h2><div class="list">${on.map((m) => medCard(m)).join('')}</div>` : ''}
      ${off.length ? `<h2>Τελείωσαν</h2><div class="list">${off.slice(0, 20).map((m) => medCard(m)).join('')}</div>` : ''}
      <a class="small muted" href="#/meds" style="display:block;margin:10px 2px;color:var(--muted)">Όλα τα φάρμακα του σπιτιού μαζί ›</a>`;
  },
  guides() {
    const gs = H.guides();
    return `${gs.length ? `<div class="list">${gs.map((g) => `<div class="item click" data-gid="${esc(g.id)}" style="align-items:flex-start"><div class="grow"><div class="t" style="white-space:normal">📋 ${esc(g.title)}</div>
      <div class="s" style="white-space:pre-wrap">${esc(g.text || '')}</div>${g.src ? `<div class="small muted" style="margin-top:3px">${esc(g.src)}</div>` : ''}</div></div>`).join('')}</div>`
      : '<div class="card muted center">Εδώ μπαίνουν οι οδηγίες του γιατρού (δόσεις, τι να προσέχεις, πότε ο επόμενος έλεγχος). Πάτα «+ Οδηγία».</div>'}`;
  },
  sum() {
    const p = H.profile(), pend = H.vacPending(), late = pend.filter((x) => x.st !== 'fut'), next = pend.find((x) => x.st === 'fut');
    const g = H.growth(), gw = [...g].reverse().find((x) => x.w != null), gh = [...g].reverse().find((x) => x.h != null);
    const lab = H.labs().find((l) => (l.rows || []).some((r) => H.ANALYTES[r[0]]?.[1] !== 'Αλλεργία'));
    const ill = H.visits().filter((v) => v.kind === 'Νόσος').slice(0, 8);
    const fev = H.lastFever(), recent = H.episodes([...H.logs(), ...H.medDoses()].sort((a, b) => (a.t < b.t ? 1 : -1))).slice(0, 4), open = H.events().filter((e) => !e.done);
    const fevTxt = fev && !recent.some((g) => g.includes(fev.last)) ? `<div class="small" style="margin-top:10px">🌡️ <b>Τελευταίος πυρετός:</b> ${fev.from !== fev.to ? `${relDay(fev.from)} – ` : ''}${relDay(fev.to)} · έως ${dec(fev.max)}°C${fev.meds.length ? ` · ${esc(fev.meds.join(', '))}` : ''}</div>` : '';
    const diary = `<div class="card">${tiles()}
      ${open.map((e) => evRow(e)).join('')}
      ${H.medsFor().filter((m) => !MD.status(m).over).map((m) => `<div class="h-medon">${medCard(m, true)}</div>`).join('')}
      ${recent.length ? `<div class="list h-recent" style="margin-top:8px">${recent.map((g) => `<div class="h-item" ${g.length > 1 ? `data-grp="${esc(g.map((x) => x.id).join(' '))}"` : g[0]._med ? `data-medopen="${esc(g[0]._med.id)}"` : `data-log="${esc(g[0].id)}"`} style="padding:9px 2px"><div class="row" style="gap:8px;align-items:flex-start"><span class="small muted" style="min-width:74px">${relDay(g[0].t.slice(0, 10))} ${g[0].t.slice(11, 16)}</span>
        <div class="grow row wrap" style="gap:2px 6px">${g.map((x, i) => `${i ? '<span class="muted">·</span>' : ''}<span>${part(x)}</span>`).join('')}</div><span class="muted">›</span></div></div>`).join('')}</div>` : ''}
      ${fevTxt}</div>`;
    return `${diary}<div class="card"><div class="row"><b class="grow">Στοιχεία</b><button class="btn sm ghost" data-prof style="width:auto">✎</button></div>
      <table class="t" style="font-size:13.5px;margin-top:4px">
        ${p.name ? `<tr><td class="muted">Όνομα</td><td>${esc(p.name)}</td></tr>` : ''}
        ${p.birth ? `<tr><td class="muted">Γέννηση</td><td>${dFull(p.birth)} (${H.ageAt(today())})</td></tr>` : ''}
        ${p.blood ? `<tr><td class="muted">Ομάδα αίματος</td><td>${esc(p.blood)}</td></tr>` : ''}
        ${p.pediatrician ? `<tr><td class="muted">${H.isAdult() ? 'Γιατρός' : 'Παιδίατρος'}</td><td>${esc(p.pediatrician)}</td></tr>` : ''}
        ${p.allergies ? `<tr><td class="muted">Αλλεργίες</td><td>${esc(p.allergies)}</td></tr>` : ''}
        ${gw ? `<tr ${H.isAdult() ? '' : 'class="click" data-gotab="growth"'}><td class="muted">Βάρος</td><td>${dec(gw.w)} kg <span class="small muted">(${dFull(gw.d)})</span></td></tr>` : ''}
        ${gh ? `<tr ${H.isAdult() ? '' : 'class="click" data-gotab="growth"'}><td class="muted">Ύψος</td><td>${dec(gh.h)} cm <span class="small muted">(${dFull(gh.d)})</span></td></tr>` : ''}
        ${p.birthInfo ? `<tr><td class="muted">Τοκετός</td><td class="small">${esc(p.birthInfo)}</td></tr>` : ''}
      </table>
      <div class="row wrap" style="gap:8px;margin-top:10px">
      <label class="btn sm" style="width:auto;margin:0">📥 Εισαγωγή (.json)<input type="file" accept=".json,application/json" data-imp hidden></label></div></div>
    ${late.length || next ? `<div class="card click" data-gotab="vac"><b class="tap-h">Εμβόλια</b>${late.map((x) => `<div class="row" style="margin-top:8px;align-items:flex-start"><span class="h-dot ${x.st}"></span><div class="grow"><b>${esc(x.v.disease)} — ${esc(x.d.b || '')}</b><div class="small muted">${x.st === 'late' ? 'Έληξε το διάστημα' : 'Τώρα'} ${dFull(x.d.from)} – ${dFull(x.d.to)}${x.st === 'late' ? ' — δεν έχει καταγραφεί δόση' : ''}</div></div></div>`).join('')}
      ${next ? `<div class="row" style="margin-top:8px;align-items:flex-start"><span class="h-dot fut"></span><div class="grow"><b>Επόμενο: ${esc(next.v.disease)}</b><div class="small muted">${esc(next.d.b || '')} · ${dFull(next.d.from)} – ${dFull(next.d.to)}</div></div></div>` : ''}</div>` : ''}
    ${lab ? `<div class="card"><div class="row"><b class="grow">Τελευταίες εξετάσεις — ${dFull(lab.d)}</b><button class="h-lnk" data-lab="${esc(lab.d)}">όλες ›</button></div>
      ${(lab.rows || []).filter((r) => H.flag(r)).map((r) => `<div class="row wrap" style="margin-top:7px;gap:6px"><button class="h-lnk" data-trend="${esc(r[0])}">${esc(H.aName(r[0]))}</button><span class="h-pill h-${H.flag(r) === 'hi' ? 'red' : 'blue'}">${esc(r[1])} ${esc(r[2] || '')} ${H.flag(r) === 'hi' ? '↑' : '↓'}</span><span class="small muted">όρια ${esc(r[3] === '!' ? '' : r[3] || '')}</span></div>`).join('') || '<div class="small muted" style="margin-top:6px">Όλα εντός ορίων.</div>'}</div>` : ''}
    ${ill.length ? `<div class="card"><b>Πρόσφατα επεισόδια</b>${ill.map((v) => `<div class="small click" style="margin-top:7px" data-visit="${esc(v.id)}"><b>${dFull(v.d)}</b> · ${esc(v.title)}${v.meds?.length ? `<div class="muted">${esc(v.meds.join(', '))}</div>` : ''}</div>`).join('')}</div>` : ''}
    ${(() => { const qc = H.quick(14); return qc.length ? `<div class="card"><b>Γρήγορη αναζήτηση</b><div class="chips" style="margin-top:8px">${qc.map((c) => `<button class="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>` : ''; })()}`;
  },
  log() {
    const L = H.logs();   // όλα μαζί, χωρίς χωρισμό σε «υγεία / φροντίδα»
    const days = new Map(); const push = (d, x) => { if (!days.has(d)) days.set(d, []); days.get(d).push(x); };
    for (const x of L) push(x.t.slice(0, 10), x);
    for (const x of H.medDoses()) push(x.t.slice(0, 10), x);   // δόσεις από τα 💊 Φάρμακα (αγωγές)
    // ενοχλήσεις / τραυματισμοί: τα ανοιχτά πάνω· η αρχή και κάθε «πώς είναι» στη μέρα τους
    const EV = H.events();
    for (const e of EV) { push(e.d, { _ev: e, t: `${e.d}T00:02` }); for (const u of e.ups || []) if (u.d !== e.d) push(u.d, { _evu: u, _ev: e, t: `${u.d}T00:03` }); }
    // εξετάσεις και επισκέψεις μπαίνουν κι αυτές στη μέρα τους· πατάς και ανοίγουν
    { for (const l of H.labs()) push(l.d, { _lab: l, t: `${l.d}T00:00` }); for (const v of H.visits()) push(v.d, { _visit: v, t: `${v.d}T00:01` }); }
    for (const [d, xs] of days) xs.sort((a, b) => (a.t < b.t ? 1 : -1)); const ord = [...days.keys()].sort().reverse(); const days2 = new Map(ord.map((d) => [d, days.get(d)]));
    let h = `<div class="card" style="padding:12px">${tiles()}</div>
      ${EV.filter((e) => !e.done).length ? `<div class="card" style="padding:4px 14px"><div class="small muted" style="margin-top:8px">Σε εξέλιξη</div>${EV.filter((e) => !e.done).map(evRow).join('')}</div>` : ''}
`;
    if (!days2.size) return h + '<div class="card muted center">Τίποτα ακόμα.</div>';
    let shown = 0;
    for (const [d, xs] of days2) {
      if (shown++ > 120) { h += '<div class="small muted center">… για παλαιότερα, γράψε στην αναζήτηση (π.χ. τη χρονιά)</div>'; break; }
      const temps = xs.filter((x) => x.k === 'temp').map((x) => H.num(x.val)).filter((v) => !isNaN(v)); const mx = temps.length ? Math.max(...temps) : null;
      h += `<div class="row" style="margin:12px 2px 4px;gap:6px"><b class="grow">${dFull(d)} <span class="small muted" style="font-weight:400">${esc(H.ageAt(d))}</span></b>${mx != null ? `<span class="h-pill ${mx >= 38 ? 'h-red' : 'h-grey'}">🌡️ ${dec(mx)}°</span>` : ''}</div>
        <div class="list">${dayGroups(xs).map((x) => (Array.isArray(x) ? epRow(x) : x._lab ? `<div class="h-item click" data-lab="${esc(x._lab.d)}"><div class="row" style="gap:8px"><span class="small muted" style="min-width:38px"></span><span>🧪</span><div class="grow"><div style="font-weight:600">Εξετάσεις${x._lab.place ? ` · ${esc(x._lab.place)}` : ''}</div><div class="small muted">${H.results().filter((r) => r.lab === x._lab && r.flag).length ? `${H.results().filter((r) => r.lab === x._lab && r.flag).length} εκτός ορίων` : 'όλα μέσα στα όρια'} ›</div></div></div></div>`
          : x._visit ? `<div class="h-item click" data-visit="${esc(x._visit.id)}"><div class="row" style="gap:8px"><span class="small muted" style="min-width:38px"></span><span>🩺</span><div class="grow"><div style="font-weight:600">${esc(x._visit.title || x._visit.kind || 'Γιατρός')}</div>${x._visit.doctor ? `<div class="small muted">${esc(x._visit.doctor)}</div>` : ''}</div></div></div>`
          : x._ev ? evDayRow(x)
          : logRow(x))).join('')}</div>`;
    }
    return h;
  },
  hist() {
    const kinds = [...new Set(H.visits().map((v) => v.kind).filter(Boolean))];
    const l = H.visits().filter((v) => !kindF || v.kind === kindF);
    return `<div class="chips" style="margin-bottom:10px"><button class="chip ${kindF ? '' : 'on'}" data-kind="">Όλα</button>${kinds.map((k) => `<button class="chip ${kindF === k ? 'on' : ''}" data-kind="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <div class="list">${l.map(visitRow).join('') || '<div class="item muted">Τίποτα ακόμα</div>'}</div>`;
  },
  labs() {
    const res = H.results(); const dates = [...new Set(H.labs().map((l) => l.d))].sort().reverse();
    if (!dates.length) return '<div class="card muted center">Καμία εξέταση ακόμα.</div>';
    const sw = `<div class="row" style="gap:6px;margin:0 0 10px"><div class="seg grow" style="margin:0"><button data-labv="cards" class="${labView === 'cards' ? 'on' : ''}">Κάρτες</button><button data-labv="table" class="${labView === 'table' ? 'on' : ''}">Πίνακας</button></div></div>`;
    if (labView === 'cards') return sw + labCards(res, dates);
    let h = `${sw}<div class="card" style="padding:0;overflow:auto;max-height:72vh"><table class="t h-mx"><tr><th>Εξέταση</th>${dates.map((d) => `<th><button class="h-lnk" data-lab="${d}">${dFull(d)}</button><br><span class="muted" style="font-weight:400">${H.ageAt(d)}</span></th>`).join('')}</tr>`;
    const keys = [...new Set(res.map((r) => r.key))];
    const groups = [...H.GROUPS, ...new Set(keys.filter((k) => !H.ANALYTES[k]).map(H.aGroup))];
    for (const g of groups) {
      const ks = keys.filter((k) => H.aGroup(k) === g).sort((a, b) => Object.keys(H.ANALYTES).indexOf(a) - Object.keys(H.ANALYTES).indexOf(b)); if (!ks.length) continue;
      h += `<tr class="h-grp"><td>${esc(g)}</td>${dates.map(() => '<td></td>').join('')}</tr>`;
      for (const k of ks) h += `<tr class="click" data-trend="${esc(k)}"><td>${esc(H.aName(k))}</td>${dates.map((d) => { const r = res.find((x) => x.key === k && x.lab.d === d); if (!r) return '<td></td>'; const v = String(r.value); return r ? `<td class="r h-${r.flag}" title="${esc(v)} ${esc(r.unit)} · ${esc(r.ref)}">${esc(v.length > 12 ? v.slice(0, 11) + '…' : v)}</td>` : '<td></td>'; }).join('')}</tr>`;
    }
    return h + '</table></div>';
  },
  vac() {
    const pend = H.vacPending().filter((x) => x.st !== 'fut');
    return `${pend.length ? `<div class="card">${pend.map((x) => `<div class="row" style="margin:4px 0;align-items:flex-start"><span class="h-dot ${x.st}"></span><div class="grow"><b>${esc(x.v.disease)} — ${esc(x.d.b || '')}</b><div class="small muted">${x.st === 'late' ? 'Έληξε το διάστημα' : 'Τώρα'}: ${dFull(x.d.from)} – ${dFull(x.d.to)}</div></div></div>`).join('')}</div>` : ''}
      <div class="card" style="padding:6px">${vacTable(H.vaccines())}</div><div class="small muted" style="margin:0 2px">Πάτα ένα εμβόλιο για να γράψεις δόση ή να αλλάξεις κάτι.</div>`;
  },
  growth() {
    const g = H.growth(); const mk = (f) => g.filter((x) => x[f] != null).map((x) => ({ x: H.monthsAt(x.d), y: Number(x[f]), t: `${dFull(x.d)}: ${dec(x[f])}` }));
    return `<div class="card"><b>Βάρος (kg)</b>${chart(mk('w'))}</div><div class="card"><b>Ύψος (cm)</b>${chart(mk('h'))}</div><div class="card"><b>Περίμετρος κεφαλής (cm)</b>${chart(mk('hc'))}</div>
      <div class="card"><table class="t" style="font-size:13.5px"><tr><th>Ημ/νία</th><th>Ηλικία</th><th class="r">kg</th><th class="r">cm</th><th class="r">Π.Κ.</th></tr>
      ${[...g].reverse().map((x) => `<tr><td>${dFull(x.d)}</td><td class="muted">${H.ageAt(x.d)}</td><td class="r">${dec(x.w)}</td><td class="r">${dec(x.h)}</td><td class="r">${dec(x.hc)}</td></tr>`).join('')}</table>
      <div class="small muted" style="margin-top:6px">Οι μετρήσεις έρχονται από τις επισκέψεις και από το Ημερολόγιο (📏 Μέτρηση).</div></div>`;
  },
  docs() {
    return `<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn" data-add="photo" style="margin:0">📷 Φωτογραφία</button><button class="btn" data-pickf style="margin:0">📎 Αρχείο</button></div>
      <div class="list">${H.docs().map(docRow).join('') || '<div class="item muted">Κανένα έγγραφο</div>'}</div>
      <div class="small muted" style="margin:8px 2px">Τα αρχεία είναι στο OneDrive, στον φάκελο «${esc(store.spaceById(H.SP)?.folder || '')}/${esc(H.docDir())}».</div>`;
  },
};

// ---------- search ----------
function search() {
  TOK = H.norm(q).split(/\s+/).filter(Boolean);
  const m = (s) => { const n = H.norm(s); return TOK.every((t) => n.includes(t)); };
  const res = H.results(); let h = '';
  const keys = [...new Set(res.map((r) => r.key))].filter((k) => m(`${H.aName(k)} ${H.aGroup(k)} ${H.ANALYTES[k]?.[2] || ''} ${k}`));
  if (keys.length) h += `<h2>Εξετάσεις (${keys.length})</h2>` + keys.map((k) => `<div class="card"><b>${hl(H.aName(k))}</b> <span class="small muted">· ${esc(H.aGroup(k))}</span>${trend(k, keys.length <= 4)}</div>`).join('');
  const ls = keys.length ? [] : H.labs().filter((l) => m(`${dFull(l.d)} ${l.d.slice(5, 7)}/${l.d.slice(0, 4)} ${l.place} ${l.note || ''} εξετασεις αιματος`));
  if (ls.length) h += `<h2>Φύλλα εξετάσεων (${ls.length})</h2><div class="list">${ls.map((l) => `<div class="item" data-lab="${esc(l.d)}"><div class="grow"><div class="t">${hl(dFull(l.d))} · ${hl(l.place)}</div><div class="s">${hl(l.note || '')}</div></div></div>`).join('')}</div>`;
  const vs = H.vaccines().filter((v) => m(`${v.disease} ${v.tags || ''} ${v.note || ''} ${(v.doses || []).map((d) => `${d.b || ''} ${d.d ? dFull(d.d) : ''}`).join(' ')} εμβολια εμβολιο`));
  if (vs.length) h += `<h2>Εμβόλια (${vs.length})</h2><div class="card" style="padding:6px">${vacTable(vs)}</div>`;
  if (TOK.some((t) => t.length >= 3 && ['βαρο', 'υψο', 'μηκο', 'κεφαλ', 'αναπτυξ', 'κιλα', 'περιμετρ'].some((w) => t.startsWith(w) || w.startsWith(t)))) h += '<h2>Ανάπτυξη</h2>' + TAB.growth();
  const vis = H.visits().filter((v) => m(`${dFull(v.d)} ${v.d.slice(5, 7)}/${v.d.slice(0, 4)} ${v.kind} ${v.title} ${v.text || ''} ${(v.meds || []).join(' ')}`));
  if (vis.length) h += `<h2>Ιστορικό (${vis.length})</h2><div class="list">${vis.map(visitRow).join('')}</div>`;
  const lg = H.logs().filter((x) => m(`${dFull(x.t.slice(0, 10))} ${x.t.slice(5, 7)}/${x.t.slice(0, 4)} ${H.LOGK[x.k]?.[1] || ''} ${x.title || ''} ${x.text || ''} ${x.dr || ''} ${x.val != null ? dec(x.val) : ''} ${x.unit || ''}`));
  if (lg.length) h += `<h2>Ημερολόγιο (${lg.length})</h2><div class="list">${lg.slice(0, 200).map((x) => logRow(x).replace('<span class="small muted" style="min-width:38px">', `<span class="small muted" style="min-width:38px">${dFull(x.t.slice(0, 10))}<br>`)).join('')}</div>`;
  const evs = H.events().filter((e) => m(`${dFull(e.d)} ${e.title} ${e.text || ''} ${(e.ups || []).map((u) => u.text || '').join(' ')}`));
  if (evs.length) h += `<h2>Ενοχλήσεις (${evs.length})</h2><div class="list">${evs.map((e) => evDayRow({ _ev: e })).join('')}</div>`;
  const ds = H.docs().filter((d) => m(`${d.title} ${dFull(d.d)} ${d.file || ''} εγγραφο`));
  if (ds.length) h += `<h2>Έγγραφα (${ds.length})</h2><div class="list">${ds.map(docRow).join('')}</div>`;
  return h || `<div class="card muted center">Δεν βρέθηκε κάτι για «${esc(q)}».</div>`;
}

// ---------- sheets ----------
function info(title, body) { sheet(`<div class="row"><div class="mid grow">${title}</div><button class="btn sm ghost" data-x style="width:auto;margin:0">✕</button></div><div style="margin-top:8px" data-ib>${body}</div>`, (el, close) => { const me = reopen; reopen = null; el.querySelector('[data-x]').onclick = () => { close(); if (back) { const b = back; back = null; b(); } }; bindBody(el, close, me); }); }
// ✕ στην πορεία μιας εξέτασης → πίσω στο φύλλο από όπου την άνοιξες (όχι στη σελίδα)
let reopen = null, back = null;
function showTrend(k, from = null) { TOK = []; back = from; reopen = () => showTrend(k); info(esc(H.aName(k)), trend(k)); }
function showLab(d) {
  TOK = []; reopen = () => showLab(d);
  info(`Εξετάσεις ${dFull(d)} <span class="small muted">${H.ageAt(d)}</span>`, H.labs().filter((l) => l.d === d).map((l) => `<div class="row wrap"><div class="small muted grow">${esc(l.place)}${l.note ? ' · ' + esc(l.note) : ''}</div><button class="btn sm" data-labedit="${esc(l.id)}" style="width:auto;margin:0">✎</button></div>
    ${l.docs?.length ? `<div class="small" style="margin-top:4px">${docLinks(l.docs)}</div>` : ''}
    <table class="t" style="font-size:13.5px;margin:6px 0 16px"><tr><th>Εξέταση</th><th>Τιμή</th><th>Όρια</th></tr>
    ${(l.rows || []).map((r) => `<tr class="click" data-trend="${esc(r[0])}"><td>${esc(H.aName(r[0]))}</td><td class="h-${H.flag(r)}">${esc(r[1])} <span class="small muted">${esc(r[2] || '')}</span></td><td class="small muted">${esc(r[3] === '!' ? '' : r[3] || '')}</td></tr>`).join('')}</table>`).join(''));
}
let ui;
async function openDoc(id) {
  const d = H.docs().find((x) => x.id === id); if (!d) return;
  const close = sheet(`<div class="mid">${esc(d.title)}</div><div class="small muted">${dFull(d.d)}</div><div data-dv style="margin-top:10px" class="muted">Φόρτωση από το OneDrive…</div><button class="btn ghost" data-x>Κλείσιμο</button>`, (el, cl) => { el.querySelector('[data-x]').onclick = cl; });
  const el = [...document.querySelectorAll('.sheet [data-dv]')].pop();
  try {
    const b = await H.fileOf(d);
    if (!b) { el.innerHTML = `Το αρχείο «${esc(d.file)}» δεν είναι ακόμα στον φάκελο.<br><button class="btn primary" data-up>📎 Ανέβασέ το τώρα</button>`; el.querySelector('[data-up]').onclick = () => { close(); docSheet(d); }; return; }
    const url = URL.createObjectURL(b);
    el.innerHTML = `${b.type.startsWith('image') ? `<img src="${url}" style="width:100%;border-radius:10px"><button class="btn" data-ed style="width:100%;margin-top:8px">✂️ Περικοπή / περιστροφή</button>` : ''}<a class="btn primary" href="${url}" target="_blank" rel="noopener" style="width:100%;margin-top:8px">Άνοιγμα</a><a class="btn" href="${url}" download="${esc(d.file)}" style="width:100%;margin-top:8px">Λήψη</a>`;
    el.querySelector('[data-ed]')?.addEventListener('click', async () => {
      const f = await editPhoto(new File([b], d.file, { type: b.type })); if (!f) return;
      ui.toast('Ανέβασμα…', 6000);
      try { const name = await H.upload(f, d.d, d.title, d.file); await store.put(d._sp || H.SP, d.id, { file: name, mime: 'image/jpeg' }); close(); ui.toast('Αποθηκεύτηκε ✓'); } catch (er) { ui.toast('Δεν ανέβηκε: ' + er.message, 4000); }
    });
  } catch (e) { el.textContent = 'Δεν άνοιξε: ' + e.message; }
}
/** attached documents widget: shows chips with ✕, + upload */
function attachHtml(ids) { return `<div class="f" style="margin-bottom:10px"><span class="small muted" style="font-weight:600">Έγγραφα</span><div data-att class="row wrap" style="gap:6px;margin-top:4px"></div>
  <div class="row" style="gap:6px;margin-top:6px"><label class="btn sm" style="width:auto;margin:0">📷 Φωτογραφία<input type="file" accept="image/*" capture="environment" data-file hidden></label><label class="btn sm" style="width:auto;margin:0">📎 Αρχείο<input type="file" accept="application/pdf,image/*" data-file hidden></label></div>
  <select data-pick style="margin-top:6px"><option value="">…ή διάλεξε υπάρχον έγγραφο</option>${H.docs().map((d) => `<option value="${esc(d.id)}">${dFull(d.d)} · ${esc(d.title)}</option>`).join('')}</select></div>`; }
function attachMount(el, ids, getDate, getTitle) {
  const draw = () => { el.querySelector('[data-att]').innerHTML = ids.map((id) => { const d = H.docs().find((x) => x.id === id); return d ? `<span class="h-med">📄 ${esc(d.title)} <button type="button" data-rm="${esc(id)}" style="border:0;background:none;color:var(--red);cursor:pointer">✕</button></span>` : ''; }).join('') || '<span class="small muted">—</span>'; el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { ids.splice(ids.indexOf(b.dataset.rm), 1); draw(); })); };
  el.querySelector('[data-pick]').onchange = (e) => { if (e.target.value && !ids.includes(e.target.value)) ids.push(e.target.value); e.target.value = ''; draw(); };
  el.querySelectorAll('[data-file]').forEach((inp) => inp.onchange = async (e) => {
    let f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.type.startsWith('image')) { f = await editPhoto(f); if (!f) return; } const d = getDate() || today(); const title = getTitle() || f.name.replace(/\.\w+$/, '');
    ui.toast('Ανέβασμα στο OneDrive…', 6000);
    try { const name = await H.upload(f, d, title); const id = await store.put(H.spOf(), null, { type: 'hdoc', d, title, file: name, mime: f.type || null, ...C() }); ids.push(id); draw(); ui.toast('Ανέβηκε ✓'); } catch (er) { ui.toast('Δεν ανέβηκε: ' + er.message, 4000); }
  });
  draw();
}
function visitSheet(v = null) {
  const docs = [...(v?.docs || [])];
  sheet(`<div class="mid">${v ? '🩺 Επίσκεψη' : '🩺 Νέα επίσκεψη γιατρού'}</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(v?.d || today())}"></label>
    <label class="f"><span>Είδος</span><select name="kind">${H.KINDS.map((k) => `<option ${k === (v?.kind || 'Νόσος') ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <label class="f"><span>Τίτλος / διάγνωση</span><input name="title" value="${esc(v?.title || '')}" placeholder="π.χ. Ίωση, MMR (2η δόση)"></label>
    <label class="f"><span>Σημειώσεις (ευρήματα, οδηγίες)</span><textarea name="text" rows="4">${esc(v?.text || '')}</textarea></label>
    <label class="f"><span>Φάρμακα (ένα σε κάθε γραμμή)</span><textarea name="meds" rows="3" placeholder="π.χ. Depon σιρόπι 5 ml 3×/ημ × 5 ημ">${esc((v?.meds || []).join('\n'))}</textarea></label>
    <div class="grid3"><label class="f"><span>Βάρος kg</span><input name="w" inputmode="decimal" data-nocalc value="${dec(v?.w)}"></label><label class="f"><span>Ύψος cm</span><input name="h" inputmode="decimal" data-nocalc value="${dec(v?.h)}"></label><label class="f"><span>Π.Κ. cm</span><input name="hc" inputmode="decimal" data-nocalc value="${dec(v?.hc)}"></label></div>
    ${attachHtml()}
    <button class="btn primary" data-ok>Αποθήκευση</button>${v ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`).value.trim(); const nv = (n) => { const x = H.num(g(n)); return isNaN(x) ? null : x; };
    attachMount(el, docs, () => g('d'), () => g('title'));
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Διαγραφή «${esc(v.title)}»;`, 'Διαγραφή')) { await store.del(H.SP, v.id); close(); } });
    el.querySelector('[data-ok]').onclick = async () => {
      if (!g('title')) { ui.toast('Γράψε τίτλο'); return; }
      await store.put(H.spOf(), v?.id || null, { ...(v ? {} : C()), type: 'hvisit', d: g('d') || today(), kind: g('kind'), title: g('title'), text: g('text') || null, meds: g('meds') ? g('meds').split('\n').map((s) => s.trim()).filter(Boolean) : null, w: nv('w'), h: nv('h'), hc: nv('hc'), docs });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function labSheet(l = null) {
  const docs = [...(l?.docs || [])]; const rows = (l?.rows || [['', '', '', '']]).map((r) => [...r]);
  const names = [...new Set([...Object.keys(H.ANALYTES), ...H.results().map((r) => r.key)])].map(H.aName);
  const lastOf = (k) => H.results().filter((r) => r.key === k).sort((a, b) => (a.lab.d < b.lab.d ? 1 : -1))[0];
  sheet(`<div class="mid">${l ? 'Εξετάσεις' : 'Νέες εξετάσεις'}</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(l?.d || today())}"></label>
    <label class="f"><span>Εργαστήριο</span><input name="place" value="${esc(l?.place || '')}"></label></div><div data-plsug></div>
    <label class="f"><span>Σημείωση</span><input name="note" value="${esc(l?.note || '')}"></label>
    <div class="small muted" style="margin:0 2px 4px">Εξέταση · Τιμή · Μονάδα · Όρια (π.χ. 11-14,5 ή &lt;25)</div><div data-rows></div>
    <button class="btn sm" data-addrow style="width:auto">+ Γραμμή</button>
    ${attachHtml()}
    <button class="btn primary" data-ok>Αποθήκευση</button>${l ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`).value.trim();
    const box = el.querySelector('[data-rows]');
    const read = () => box.querySelectorAll('.h-lr').forEach((r, i) => { rows[i] = [r.querySelector('[data-k]').value.trim(), r.querySelector('[data-v]').value.trim(), r.querySelector('[data-u]').value.trim(), r.querySelector('[data-r]').value.trim()]; });
    const draw = () => {
      box.innerHTML = rows.map((r, i) => `<div class="h-lr"><input data-k value="${esc(r[0] ? H.aName(r[0]) : '')}" placeholder="Εξέταση"><input data-v data-nocalc value="${esc(r[1])}" placeholder="Τιμή" inputmode="decimal" data-nocalc><input data-u value="${esc(r[2])}" placeholder="Μονάδα"><input data-r value="${esc(r[3] === '!' ? '!' : r[3])}" placeholder="Όρια"><button type="button" data-rm="${i}">✕</button></div>`).join('');
      box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { read(); rows.splice(Number(b.dataset.rm), 1); draw(); }));
      box.querySelectorAll('[data-k]').forEach((inp) => sugg(inp, names, { after: inp.closest('.h-lr'), max: 6 }));
      box.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('change', () => { const row = inp.closest('.h-lr'); const k = H.aKey(inp.value); const last = k && lastOf(k); if (last) { if (!row.querySelector('[data-u]').value) row.querySelector('[data-u]').value = last.unit; if (!row.querySelector('[data-r]').value) row.querySelector('[data-r]').value = last.ref; } }));
    };
    draw();
    sugg(el.querySelector('[name=place]'), [...new Set(H.labs().map((x) => x.place).filter((x) => x && x !== '—'))], { after: el.querySelector('[data-plsug]'), max: 5 });
    el.querySelector('[data-addrow]').onclick = () => { read(); rows.push(['', '', '', '']); draw(); box.lastElementChild?.querySelector('input')?.focus(); };
    attachMount(el, docs, () => g('d'), () => `Εξετάσεις ${g('place')}`.trim());
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Διαγραφή των εξετάσεων ${dFull(l.d)};`, 'Διαγραφή')) { await store.del(H.SP, l.id); close(); document.querySelectorAll('.sheet-bg').forEach((x) => x.remove()); } });
    el.querySelector('[data-ok]').onclick = async () => {
      read(); const out = rows.filter((r) => r[0] && r[1]).map((r) => [H.aKey(r[0]), r[1], r[2], r[3]]);
      if (!out.length) { ui.toast('Γράψε τουλάχιστον μία τιμή'); return; }
      await store.put(H.spOf(), l?.id || null, { ...(l ? {} : C()), type: 'hlab', d: g('d') || today(), place: g('place') || '—', note: g('note') || null, rows: out, docs });
      document.querySelectorAll('.sheet-bg').forEach((x) => x.remove()); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function vacSheet(v = null) {
  const doses = (v?.doses || []).map((d) => ({ ...d }));
  sheet(`<div class="mid">${v ? esc(v.disease) : 'Νέο εμβόλιο'}</div>
    <label class="f" style="margin-top:10px"><span>Νόσος / εμβόλιο</span><input name="disease" value="${esc(v?.disease || '')}"></label>
    <div data-doses></div><button class="btn sm" data-add style="width:auto">+ Δόση</button>
    <label class="f" style="margin-top:10px"><span>Σημείωση</span><input name="note" value="${esc(v?.note || '')}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${v ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const box = el.querySelector('[data-doses]');
    const read = () => box.querySelectorAll('.h-dr').forEach((r, i) => { const done = r.querySelector('[data-st]').value === 'done'; doses[i] = done ? { d: r.querySelector('[data-d]').value || today(), b: r.querySelector('[data-b]').value.trim() } : { from: r.querySelector('[data-f]').value, to: r.querySelector('[data-t]').value || r.querySelector('[data-f]').value, b: r.querySelector('[data-b]').value.trim() }; });
    const draw = () => {
      box.innerHTML = doses.map((d, i) => `<div class="h-dr card" style="padding:10px;margin:8px 0;background:var(--chip);box-shadow:none"><div class="row"><b class="grow">${i + 1}η δόση</b><button type="button" class="btn sm ghost" data-rm="${i}" style="width:auto;margin:0;color:var(--red)">✕</button></div>
        <div class="grid2"><select data-st><option value="done" ${d.d ? 'selected' : ''}>✓ Έγινε</option><option value="plan" ${d.d ? '' : 'selected'}>Προγραμματισμένη</option></select><input data-b value="${esc(d.b || '')}" placeholder="Σκεύασμα"></div>
        <div data-dn ${d.d ? '' : 'hidden'} style="margin-top:6px"><input type="date" data-d value="${esc(d.d || '')}"></div>
        <div data-pl class="grid2" ${d.d ? 'hidden' : ''} style="margin-top:6px"><input type="date" data-f value="${esc(d.from || '')}" title="από"><input type="date" data-t value="${esc(d.to || '')}" title="έως"></div></div>`).join('');
      box.querySelectorAll('[data-st]').forEach((s) => (s.onchange = () => { const r = s.closest('.h-dr'); r.querySelector('[data-dn]').hidden = s.value !== 'done'; r.querySelector('[data-pl]').hidden = s.value === 'done'; if (s.value === 'done' && !r.querySelector('[data-d]').value) r.querySelector('[data-d]').value = today(); }));
      box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { read(); doses.splice(Number(b.dataset.rm), 1); draw(); }));
    };
    draw();
    el.querySelector('[data-add]').onclick = () => { read(); const last = doses.filter((d) => d.d).pop(); doses.push({ d: today(), b: last?.b || '' }); draw(); };
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Διαγραφή «${esc(v.disease)}»;`, 'Διαγραφή')) { await store.del(H.SP, v.id); close(); } });
    el.querySelector('[data-ok]').onclick = async () => {
      read(); const disease = el.querySelector('[name=disease]').value.trim(); if (!disease) { ui.toast('Γράψε το εμβόλιο'); return; }
      const ds = doses.filter((d) => d.d || d.from); const done = ds.filter((d) => d.d).sort((a, b) => (a.d < b.d ? -1 : 1)), plan = ds.filter((d) => !d.d).sort((a, b) => (a.from < b.from ? -1 : 1));
      await store.put(H.spOf(), v?.id || null, { ...(v ? {} : C()), type: 'hvac', disease, note: el.querySelector('[name=note]').value.trim() || null, doses: [...done, ...plan], ...(v ? {} : { ord: H.vaccines().length }) });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function docSheet(d = null, pre = null) {
  let f = pre;   // ο φάκελος: από την κάμερα / επιλογή (ήδη περικομμένη) ή από τα κουμπιά εδώ
  const prevHtml = () => (f ? `${f.type.startsWith('image') ? `<img src="${URL.createObjectURL(f)}" style="max-width:100%;max-height:220px;border-radius:10px;display:block;margin:0 auto">` : `<div class="h-med" style="display:inline-block">📄 ${esc(f.name)}</div>`}` : d ? `<div class="small muted">Αρχείο: ${esc(d.file || '—')}</div>` : '');
  sheet(`<div class="mid">${d ? 'Έγγραφο' : 'Νέο έγγραφο'}${H.profiles().length > 1 ? ` · ${esc(H.firstName(H.profile(d ? H.childOf(d) : H.cur())))}` : ''}</div>
    <div data-prev style="margin:10px 0"></div>
    <div class="row" style="gap:8px"><label class="btn" style="margin:0">📷 ${f || d ? 'Νέα φωτογρ.' : 'Φωτογραφία'}<input type="file" accept="image/*" capture="environment" data-cam hidden></label><label class="btn" style="margin:0">📎 ${f || d ? 'Άλλο αρχείο' : 'Αρχείο'}<input type="file" accept="application/pdf,image/*" data-fl hidden></label></div>
    <button type="button" class="btn sm" data-crop style="width:auto" hidden>✂️ Περικοπή / περιστροφή</button>
    <label class="f" style="margin-top:10px"><span>Τίτλος</span><input name="title" value="${esc(d?.title || '')}" placeholder="π.χ. Συνταγή, ακτινογραφία, εξετάσεις"></label>
    <label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(d?.d || today())}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${d ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`);
    let orig = f;   // η αρχική φωτογραφία, για να ξαναπεράσεις από την περικοπή
    const draw = () => { el.querySelector('[data-prev]').innerHTML = prevHtml(); el.querySelector('[data-crop]').hidden = !(orig && orig.type.startsWith('image')); };
    const take = async (file) => { if (!file) return; orig = file; f = file.type.startsWith('image') ? (await editPhoto(file)) || null : file; if (!f) orig = null; draw(); };
    el.querySelector('[data-cam]').onchange = (e) => take(e.target.files[0]);
    el.querySelector('[data-fl]').onchange = (e) => take(e.target.files[0]);
    el.querySelector('[data-crop]').onclick = async () => { const x = await editPhoto(orig); if (x) { f = x; draw(); } };
    draw(); if (!d && pre) setTimeout(() => g('title').focus(), 80);
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (await ui.confirm(`Διαγραφή «${esc(d.title)}» από τη λίστα; (το αρχείο μένει στο OneDrive)`, 'Διαγραφή')) { await store.del(H.SP, d.id); close(); } });
    el.querySelector('[data-ok]').onclick = async (e) => {
      const title = g('title').value.trim(), dd = g('d').value || today();
      if (!title) { ui.toast('Γράψε τίτλο'); g('title').focus(); return; } if (!d && !f) { ui.toast('Τράβηξε φωτογραφία ή διάλεξε αρχείο'); return; }
      e.target.disabled = true; e.target.textContent = 'Ανέβασμα…';
      try {
        let file = d?.file || null, mime = d?.mime || null;
        if (f) { file = await H.upload(f, dd, title, d?.file); mime = f.type || mime; }
        await store.put(H.spOf(), d?.id || null, { type: 'hdoc', title, d: dd, file, mime, ...(d ? {} : C()) });
        close(); ui.toast('Αποθηκεύτηκε ✓');
      } catch (er) { e.target.disabled = false; e.target.textContent = 'Αποθήκευση'; ui.toast('Δεν ανέβηκε: ' + er.message, 4000); }
    };
  });
}
function profSheet(isNew = false, adult0 = false) {
  const p = isNew ? {} : H.profile(); const adult = isNew ? adult0 : !!p.adult; const F = [['name', 'Όνομα'], ['birth', 'Γέννηση', 'date'], ['blood', 'Ομάδα αίματος'], ['pediatrician', 'Παιδίατρος'], ['allergies', 'Αλλεργίες'], ['birthInfo', 'Τοκετός']];
  const vacs = H.vaccines(H.FIRST);
  const FF = adult ? F.filter(([k]) => k !== 'birthInfo').map((f) => (f[0] === 'pediatrician' ? ['pediatrician', 'Γιατρός (π.χ. παθολόγος, ενδοκρινολόγος)'] : f)) : F;
  sheet(`<div class="mid">${isNew ? (adult ? '🧑 Νέος ενήλικας' : '👶 Νέο παιδί') : 'Στοιχεία'}</div><div style="margin-top:10px">${FF.map(([k, l, t]) => `<label class="f"><span>${l}</span><input name="${k}" ${t ? `type="${t}"` : ''} value="${esc(p[k] || '')}"></label>`).join('')}</div>
    ${isNew && !adult && vacs.length ? `<label class="row" style="gap:8px;margin:0 2px 12px"><input type="checkbox" name="cpv" checked style="width:auto"> <span class="small">Με τη λίστα εμβολίων (κενή, χωρίς δόσεις)</span></label>` : ''}
    ${isNew ? `<div class="small muted" style="margin:0 2px 10px">Τα έγγραφά του πάνε στον φάκελο «Υγεία &lt;όνομα&gt;» του OneDrive.</div>` : ''}
    <button class="btn primary" data-ok>Αποθήκευση</button>${!isNew && H.cur() !== H.FIRST ? `<button class="btn" data-del style="color:var(--red)">${adult ? 'Διαγραφή προφίλ' : 'Διαγραφή παιδιού'}</button>` : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!(await ui.confirm(`Διαγραφή του «${esc(p.name || '')}» και όλων των εγγραφών του;`, 'Διαγραφή'))) return;
      const all = ['hvisit', 'hlab', 'hvac', 'hdoc', 'hlog'].flatMap((t) => store.records(t, [p._sp || H.SP]).filter((r) => H.childOf(r) === p.id));
      await store.putMany(p._sp || H.SP, [...all.map((r) => ({ id: r.id, del: true })), { id: p.id, del: true }]); H.setCur(H.FIRST); close();
    });
    el.querySelector('[data-ok]').onclick = async () => {
      const vals = Object.fromEntries(FF.map(([k]) => [k, el.querySelector(`[name=${k}]`).value.trim() || null]));
      if (isNew && !vals.name) { ui.toast('Γράψε όνομα'); return; }
      if (!isNew) { await store.put(H.spOf(), p.id || H.FIRST, { type: 'hprofile', ...vals }); close(); return; }
      const nid = (H.profiles().length ? 'hprofile-' + Date.now().toString(36) : H.FIRST);
      const nsp = H.SP;   // όλα τα προφίλ στον κοινό χώρο
      H.setCur(nid); await store.put(nsp, nid, { type: 'hprofile', ...vals, ...(adult ? { adult: 1 } : {}) });
      if (el.querySelector('[name=cpv]')?.checked) await store.putMany(H.SP, vacs.map((v, i) => ({ id: `${nid}-x${i}`, set: { type: 'hvac', child: nid === H.FIRST ? null : nid, ord: v.ord ?? i, disease: v.disease, tags: v.tags || null, note: null, doses: [] } })));
      H.setCur(nid); close(); ui.toast(adult ? 'Έτοιμο ✓ — πρόσθεσε εξετάσεις' : 'Νέο παιδί ✓');
    };
  });
}

// ---------- clicks inside any body (tab, search results, info sheets) ----------
// συμβάν: τι έγινε + εξέλιξη (πώς νιώθω, τι έκανα) + «έγινε καλά»
const EVF = [['better', '🙂 Καλύτερα'], ['same', '😐 Ίδια'], ['worse', '😣 Χειρότερα']];
function evSheet(e = null) {
  let f = null;
  sheet(`<div class="mid">${e ? '🩹 ' + esc(e.title) : '🩹 Συμβάν με εξέλιξη'}</div>
    ${e ? `<div class="small muted" style="margin:2px 0 8px">${dFull(e.d)}${e.text ? ' · ' + esc(e.text) : ''} <a href="#" data-evedit style="color:var(--brand)">αλλαγή</a></div>` : ''}
    <div data-evform ${e ? 'hidden' : ''}>
      <label class="f"><span>Τι έγινε</span><input name="title" value="${esc(e?.title || '')}" placeholder="π.χ. Στραμπούληγμα αριστερού αστραγάλου"></label>
      <label class="f"><span>Πότε</span><input type="date" name="d" value="${esc(e?.d || today())}"></label>
      <label class="f"><span>Λεπτομέρειες</span><textarea name="text" rows="3" placeholder="π.χ. παραπάτησα στις σκάλες, πρήστηκε, πονάει όταν στρίβω το πέλμα">${esc(e?.text || '')}</textarea></label>
      <button class="btn primary" data-evsave style="width:100%">Αποθήκευση</button></div>
    ${e ? `<h2 style="margin-top:12px">Εξέλιξη</h2>
      <div class="list">${(e.ups || []).slice().reverse().map((u, i) => `<div class="item"><div class="grow"><div class="t">${(EVF.find((x) => x[0] === u.f) || ['', ''])[1]} <span class="small muted">${dFull(u.d)}</span></div><div class="s">${esc(u.text || '')}</div></div><button class="btn sm ghost" data-updel="${(e.ups || []).length - 1 - i}">✕</button></div>`).join('') || '<div class="item muted">Τίποτα ακόμα</div>'}</div>
      <div class="card" style="margin-top:8px"><div class="small muted">Πώς είσαι σήμερα;</div>
        <div class="chips" style="margin:6px 0">${EVF.map(([k, l]) => `<button class="chip" data-upf="${k}">${l}</button>`).join('')}</div>
        <textarea name="up" rows="2" placeholder="τι έκανες / τι νιώθεις (π.χ. γύρισα στο CrossFit χωρίς άλματα, πονάει λίγο στο στρίψιμο)"></textarea>
        <button class="btn" data-upadd style="width:100%;margin-top:6px">+ Προσθήκη</button></div>
      <button class="btn ${e.done ? '' : 'primary'}" data-evdone style="width:100%;margin-top:10px">${e.done ? '↺ Δεν έχει περάσει ακόμα' : '✅ Έγινε καλά'}</button>
      <button class="btn ghost red" data-evdel style="width:100%;margin-top:6px">Διαγραφή</button>` : ''}
    <button class="btn ghost" data-no style="width:100%;margin-top:6px">Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    const reopen = () => { close(); setTimeout(() => evSheet(H.events().find((x) => x.id === e.id)), 60); };
    el.querySelector('[data-evedit]')?.addEventListener('click', (ev) => { ev.preventDefault(); el.querySelector('[data-evform]').hidden = false; });
    el.querySelector('[data-evsave]').onclick = async () => {
      const g = (n) => el.querySelector(`[name=${n}]`).value.trim(); if (!g('title')) { ui.toast('Γράψε τι έγινε'); return; }
      const id = await store.put(e?._sp || H.spOf(), e?.id || null, { ...(e ? {} : { ...C(), ups: [] }), type: 'hevent', title: g('title'), d: g('d') || today(), text: g('text') || null });
      close(); ui.toast('Αποθηκεύτηκε ✓'); if (!e) setTimeout(() => evSheet(H.events().find((x) => x.id === id)), 60);
    };
    if (!e) return;
    el.querySelectorAll('[data-upf]').forEach((b) => b.addEventListener('click', () => { f = b.dataset.upf; el.querySelectorAll('[data-upf]').forEach((x) => x.classList.toggle('on', x === b)); }));
    el.querySelector('[data-upadd]').onclick = async () => {
      const t = el.querySelector('[name=up]').value.trim(); if (!t && !f) { ui.toast('Γράψε κάτι ή διάλεξε πώς είσαι'); return; }
      await store.put(e._sp, e.id, { ups: [...(e.ups || []), { d: today(), text: t || null, f }] }); reopen();
    };
    el.querySelectorAll('[data-updel]').forEach((b) => b.addEventListener('click', async () => { const ups = (e.ups || []).filter((_, i) => i !== Number(b.dataset.updel)); await store.put(e._sp, e.id, { ups }); reopen(); }));
    el.querySelector('[data-evdone]').onclick = async () => { await store.put(e._sp, e.id, { done: e.done ? null : today() }); close(); ui.toast(e.done ? 'Ξανά ανοιχτό' : 'Περαστικά πια ✅'); };
    el.querySelector('[data-evdel]').onclick = async () => { if (!(await ui.confirm('Διαγραφή με όλη την εξέλιξη;', 'Διαγραφή', false))) return; await store.del(e._sp, e.id); close(); };
  });
}

function bindBody(root, closeInfo, me = null) {
  const on = (sel, fn) => root.querySelectorAll(sel).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); fn(b, e); }));
  on('[data-trend]', (b) => { closeInfo?.(); showTrend(b.dataset.trend, closeInfo ? me : null); });
  on('[data-lab]', (b) => { closeInfo?.(); showLab(b.dataset.lab); });
  on('[data-doc]', (b) => openDoc(b.dataset.doc));
  on('[data-docedit]', (b) => docSheet(H.docs().find((x) => x.id === b.dataset.docedit)));
  on('[data-visit]', (b, e) => { if (e.target.closest('button')) return; visitSheet(H.visits().find((x) => x.id === b.dataset.visit)); });
  on('[data-vac]', (b) => vacSheet(H.vaccines().find((x) => x.id === b.dataset.vac)));
  on('[data-labedit]', (b) => labSheet(H.labs().find((x) => x.id === b.dataset.labedit)));
  on('[data-log]', (b, e) => { if (e.target.closest('[data-txlink]')) return; const x = H.logs().find((y) => y.id === b.dataset.log); if (!x) return; if (x.k === 'temp') feverNow(null, [x]); else logSheet(null, x); });
  on('[data-newlog]', (b) => logSheet(b.dataset.newlog));
  on('[data-guides]', () => guidesSheet());
  on('[data-ev]', (b) => evSheet(H.events().find((x) => x.id === b.dataset.ev)));
  on('[data-add]', (b) => doAdd(b.dataset.add));
  on('[data-grp]', (b) => openGroup(b.dataset.grp));
  on('[data-medopen]', (b) => { const m = MD.all().find((x) => x.id === b.dataset.medopen); if (m) medSheet(ui, m); });
}

const body0 = (root) => root.querySelector('[data-body]');
const tabOf = (TB, p) => (p[0] === 'ev' ? 'log' : TB.some(([k]) => k === p[0]) ? p[0] : 'sum');   // «Συμβάντα» μπήκαν στο Ημερολόγιο
export const healthTitle = () => H.appTitle();
export function healthBadge() { const n = H.profiles().reduce((a, p) => a + H.vacPending(p.id).filter((x) => x.st !== 'fut').length, 0); return n ? `${n} ${n === 1 ? 'εμβόλιο εκκρεμεί' : 'εμβόλια εκκρεμούν'}` : ''; }

export default {
  live: true, keepScroll: true,
  html(p) {
    if (p[1] && p[0] !== 'fever' && p[1] !== H.cur() && H.profiles().some((c) => c.id === p[1])) H.setCur(p[1]);   // από ειδοποίηση: #/health/log/<παιδί>
    const TB = H.isAdult() ? TABS_ADULT : TABS.filter(([k]) => k !== 'growth' || !H.isAdult()); const tab = tabOf(TB, p);
    if (!H.hasData()) {
      return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span></div>
        <div class="card"><b>Ημερολόγιο & βιβλιάριο υγείας</b><div class="small muted" style="margin:6px 0 10px">Πυρετός, φάρμακα, συμπτώματα, επισκέψεις, εξετάσεις, εμβόλια, ανάπτυξη και έγγραφα — με αναζήτηση σε όλα, κοινά για τους δύο. Αν έχεις αρχείο ιστορικού (.json), εισήγαγέ το εδώ· αλλιώς ξεκίνα με τα στοιχεία του παιδιού.</div>
        <label class="btn primary" style="width:100%">📥 Εισαγωγή ιστορικού (.json)<input type="file" accept=".json,application/json" data-seed hidden></label>
        <button class="btn" data-newchild style="width:100%;margin-top:8px">👶 Νέο παιδί</button></div>`;
    }
    const add = { meds: ['data-newmedtop', '+ Φάρμακο'], guides: ['data-newg', '+ Οδηγία'], log: ['data-addmenu', '+ Νέο'], hist: ['data-newv', '+ Επίσκεψη'], labs: ['data-newl', '+ Εξετάσεις'], vac: ['data-newx', '+ Εμβόλιο'], docs: ['data-newd', '+ Έγγραφο'], growth: ['data-newlog="growth"', '+ Μέτρηση'], sum: ['data-addmenu', '+ Νέο'] }[tab];
    const ps = H.profiles();
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span><button class="btn sm ghost" data-hexp title="Εξαγωγή ιστορικού" style="width:auto">📤</button><button class="btn sm primary" ${add[0]} style="width:auto">${add[1]}</button></div>
      <div class="chips" style="margin:0 0 8px">${ps.length > 1 ? ps.map((c) => `<button class="chip ${c.id === H.cur() ? 'on' : ''}" data-child="${esc(c.id)}">${H.face(c)} ${esc(H.firstName(c) || '—')}</button>`).join('') : ''}</div>
      <div class="h-search"><input data-q value="${esc(q)}" placeholder="Αναζήτηση" autocomplete="off" enterkeyhint="search">${q ? '<button data-qx>✕</button>' : ''}</div>
      <div class="tabs" data-tabs ${q ? 'style="opacity:.5"' : ''}>${TB.map(([k, l]) => `<button class="${!q && k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div data-body>${q ? search() : ((TOK = []), TAB[tab]())}</div>`;
  },
  mount(root, p, u) {
    H.linkMedLogs();
    ui = u; const TB = H.isAdult() ? TABS_ADULT : TABS.filter(([k]) => k !== 'growth' || !H.isAdult()); const tab = tabOf(TB, p);
    root.querySelector('[data-back]')?.addEventListener('click', () => (q ? ((q = ''), u.render()) : u.go('#/apps')));
    root.querySelector('[data-hexp]')?.addEventListener('click', () => sheet(`<div class="mid">📤 Εξαγωγή ιστορικού</div>
      ${H.logs().some((x) => x.k === 'temp') ? `<button class="btn primary" data-x="ill" style="width:100%;margin-top:10px">🌡️ Πυρετοί για ${H.isAdult() ? 'τον γιατρό' : 'την παιδίατρο'}</button>` : ''}
      <button class="btn" data-x="pdf" style="width:100%;margin-top:10px">📄 Όλο το ιστορικό σε PDF</button>
      <div class="small muted" style="margin:4px 2px 8px">Ανοίγει η εκτύπωση: διάλεξε «Αποθήκευση ως PDF».</div>
      <button class="btn" data-x="txt" style="width:100%">📝 Αρχείο κειμένου — για να το στείλεις στον Claude</button>
      <button class="btn ghost" data-no style="width:100%;margin-top:6px">Άκυρο</button>`, (el, close) => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-x="ill"]')?.addEventListener('click', () => { close(); reportSheet(); });
      el.querySelector('[data-x="pdf"]').onclick = () => {
        close(); const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
        f.srcdoc = H.exportHtml(); f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { u.toast('Δεν άνοιξε η εκτύπωση'); } setTimeout(() => f.remove(), 60000); };
      };
      el.querySelector('[data-x="txt"]').onclick = async () => {
        close(); const txt = H.exportText(); const name = `Istoriko_ygeias_${(H.firstName(H.profile()) || 'export')}.md`;
        const file = new File([txt], name, { type: 'text/markdown' });
        try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); u.toast('Κατέβηκε ✓');
      };
    }));
    root.querySelector('[data-seed]')?.addEventListener('change', async (e) => { try { const n = await H.importFile(e.target.files[0]); u.toast(`Φορτώθηκαν ${n} εγγραφές ✓`, 4000); } catch (er) { u.toast(er.message, 4000); } });
    if (!body0(root)) { root.querySelector('[data-newchild]')?.addEventListener('click', () => profSheet(true)); root.querySelector('[data-newme]')?.addEventListener('click', () => profSheet(true, true)); return; }
    root.querySelector('[data-newme]')?.addEventListener('click', () => profSheet(true, true));
    root.querySelectorAll('[data-child]').forEach((b) => b.addEventListener('click', () => { H.setCur(b.dataset.child); u.render(); }));
    root.querySelector('.top [data-newlog]')?.addEventListener('click', (e) => { e.stopPropagation(); logSheet(e.currentTarget.dataset.newlog || 'note'); });
    const body = root.querySelector('[data-body]');
    const inp = root.querySelector('[data-q]');
    let tm; inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => {
      const had = !!q; q = inp.value.trim();
      if (!!q !== had) { const pos = inp.selectionStart; u.render(); const ni = document.querySelector('[data-q]'); ni.focus(); ni.setSelectionRange(pos, pos); return; }
      body.innerHTML = q ? search() : ((TOK = []), TAB[tab]()); bindAll();
    }, 150); });
    root.querySelector('[data-qx]')?.addEventListener('click', () => { q = ''; u.render(); });
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { q = ''; u.go(`#/health/${b.dataset.tab}`); if (`#/health/${b.dataset.tab}` === location.hash) u.render(); }));
    root.querySelector('[data-newv]')?.addEventListener('click', () => visitSheet());
    root.querySelector('.top [data-newmedtop]')?.addEventListener('click', () => medSheet(u, null, { who: H.firstName(H.profile()) }));
    root.querySelector('.top [data-addmenu]')?.addEventListener('click', () => addMenu());
    // #/health/fever[/<παιδί>] (widget, συντόμευση): «Πυρετός τώρα» αμέσως
    if (p[0] === 'fever') { try { history.replaceState(history.state, '', '#/health/sum'); } catch (_) { /* */ } setTimeout(() => feverNow(p[1] || null), 30); }
    root.querySelector('[data-newl]')?.addEventListener('click', () => labSheet());
    root.querySelector('[data-newx]')?.addEventListener('click', () => vacSheet());
    root.querySelector('[data-newg]')?.addEventListener('click', () => guideSheet());
    if (!migrated) { migrated = true; H.toShared().then(() => H.ensureAdults()).then(() => H.fixNames()); }
    root.querySelector('[data-newd]')?.addEventListener('click', () => docSheet());
    const bindAll = () => {
      bindBody(body);
      body.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.q; inp.dispatchEvent(new Event('input')); }));
      body.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { kindF = b.dataset.kind; u.render(); }));
      body.querySelector('[data-prof]')?.addEventListener('click', () => profSheet());
      body.querySelector('[data-pickf]')?.addEventListener('click', () => pickFile(false));
      body.querySelector('[data-newmed]')?.addEventListener('click', () => medSheet(u, null, { who: H.firstName(H.profile()) }));
      body.querySelector('[data-rxmed]')?.addEventListener('click', () => rxSheet(u, { who: H.firstName(H.profile()) }));
      if (body.querySelector('[data-med]')) bindMeds(body, u);
      body.querySelectorAll('[data-newchild]').forEach((b) => b.addEventListener('click', () => profSheet(true)));
      body.querySelector('[data-imp]')?.addEventListener('change', async (e) => { try { const n = await H.importFile(e.target.files[0]); u.toast(`Φορτώθηκαν ${n} εγγραφές ✓`, 4000); } catch (er) { u.toast(er.message, 4000); } });
      body.querySelectorAll('[data-labv]').forEach((b) => b.addEventListener('click', () => { labView = b.dataset.labv; u.render(); }));
      body.querySelectorAll('[data-gid]').forEach((b) => b.addEventListener('click', () => guideSheet(H.guides().find((g) => g.id === b.dataset.gid))));
      body.querySelectorAll('[data-logf]').forEach((b) => b.addEventListener('click', () => { logF = b.dataset.logf; u.render(); }));
      body.querySelectorAll('[data-gotab]').forEach((b) => b.addEventListener('click', () => u.go(`#/health/${b.dataset.gotab}`)));
    };
    bindAll();
  },
};
