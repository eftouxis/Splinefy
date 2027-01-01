// #/cars — cars: summary per car, reminders, per-year table, services, fill-ups
import { esc, eur, eur0, today, dFull, parseAmount, addMonths, addDays } from '../util.js';
import * as store from '../store.js';
import * as K from '../cars.js';
import { sheet, afterSheet } from './lessons/ui.js';
import { lst } from '../main.js';
import * as PH from './carphotos.js';

const k0 = (x) => eur0(x).replace(' €', '');
const n1 = (x, d = 1) => (x == null ? '–' : x.toFixed(d).replace('.', ','));
const km = (x) => (x == null ? '–' : Math.round(x).toLocaleString('el-GR'));
// «πριν / μετά» από μια ημερομηνία (π.χ. από τότε που άλλαξε η διαδρομή): ίσα διαστήματα, για να συγκρίνονται
const cmpKey = (id) => `carcmp:${id}`;
const cmpGet = (id) => { try { return localStorage.getItem(cmpKey(id)) || ''; } catch (_) { return ''; } };
const addD = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const daysB = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5) + 1;
function cmpCard(id, t, hasP, hasG) {
  const D = cmpGet(id); const head = `<h2>Πριν και μετά από μια ημερομηνία</h2>`;
  const pick = `<label class="f" style="margin:0"><span>Από πότε άλλαξε κάτι</span><input type="date" data-cmpd value="${esc(D)}" max="${t}"></label>`;
  if (!D || D > t) return `${head}<div class="card">${pick}<div class="small muted" style="margin-top:6px">Διάλεξε ημερομηνία και θα δεις καύσιμα, χιλιόμετρα και κόστος <b>μετά</b> από αυτήν, δίπλα στο ίδιο μήκος διάστημα <b>πριν</b>.</div></div>`;
  const n = daysB(D, t); const A = [addD(D, -n), addD(D, -1)], Bp = [D, t];
  const col = ([a, b]) => { const m = K.money(id, a, b); const k = K.kmIn(id, a, b); const f = K.fills(id).filter((x) => x.d >= a && x.d <= b);
    const q = (ft) => f.filter((x) => x.ft === ft).reduce((s, x) => s + (x.q || 0), 0);
    return { fuel: m.fuel, all: m.total, k, n: f.length, gq: q('Αέριο'), pq: q('Βενζίνη'), cg: hasG ? K.consumption(id, 'Αέριο', a, b) : null, cp: hasP ? K.consumption(id, 'Βενζίνη', a, b) : null }; };
  const x = col(A), y = col(Bp); const mo = (v) => (v / n) * 30.44;
  const diff = (a, b, money = true) => { if (!a || b == null) return ''; const p = ((b - a) / a) * 100; return `<span class="small" style="color:${p > 0 === money ? 'var(--red)' : 'var(--green)'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}%</span>`; };
  const row = (l, a, b, f = (v) => k0(v), money = true) => `<tr><td>${l}</td><td class="r">${a ? f(a) : '–'}</td><td class="r"><b>${b ? f(b) : '–'}</b></td><td class="r">${diff(a, b, money)}</td></tr>`;
  const per = (v, k) => (v && k ? (v / k) * 100 : null);
  return `${head}<div class="card" style="overflow-x:auto">${pick}
    <table class="t st" style="margin-top:10px"><tr><th></th><th class="r">Πριν<div class="small muted" style="font-weight:400">${dFull(A[0]).slice(0, 5)}–${dFull(A[1]).slice(0, 5)}</div></th><th class="r">Μετά<div class="small muted" style="font-weight:400">${dFull(D).slice(0, 5)}–σήμερα</div></th><th></th></tr>
      ${row('⛽ Καύσιμα €', x.fuel, y.fuel)}${row('… τον μήνα', mo(x.fuel), mo(y.fuel))}${row('Γεμίσματα', x.n, y.n, (v) => v)}
      ${hasG ? row('Αέριο (kg)', x.gq, y.gq, (v) => n1(v)) : ''}${hasP ? row('Βενζίνη (l)', x.pq, y.pq, (v) => n1(v)) : ''}
      ${row('Χιλιόμετρα', x.k, y.k, (v) => km(v))}${row('… τον μήνα', mo(x.k || 0), mo(y.k || 0), (v) => km(v))}
      ${row('€ καυσίμων / 100 km', per(x.fuel, x.k), per(y.fuel, y.k), (v) => n1(v, 2))}
      ${hasG ? row('kg / 100 km', x.cg, y.cg, (v) => n1(v)) : ''}${hasP ? row('l / 100 km', x.cp, y.cp, (v) => n1(v)) : ''}
      ${row('Σύνολο (με συνεργεία)', x.all, y.all)}</table>
    <div class="small muted" style="margin-top:6px">${n} μέρες πριν, ${n} μέρες μετά.${!y.k ? ' Για χιλιόμετρα και κατανάλωση γράφε τα km του κοντέρ σε κάθε γέμισμα (ή «+ Χιλιόμετρα»).' : ''}${y.n && !y.gq && !y.pq ? ' Για kg/λίτρα γράφε και την ποσότητα στο γέμισμα.' : ''}</div></div>`;
}
const back = (h) => `<button class="btn sm ghost" data-back="${h}">‹</button>`;
const STATUS = { late: ['⚠', 'neg', 'πέρασε'], soon: ['⏰', 'neg', ''], ok: ['✓', 'pos', 'εντάξει'] };
function remRow(r, withCar) {
  const [ic0, cls] = STATUS[r.status] || ['•', 'muted']; const ic = r.snoozed ? '💤' : ic0;
  const dd = !r.next ? 'χωρίς ημερομηνία' : r.period ? (r.days < 0 ? `έληξε ${dFull(r.next)}` : r.days === 0 ? 'λήγει σήμερα' : r.days <= 30 ? `λήγει σε ${r.days} μέρες (${dFull(r.next)})` : `ισχύει έως ${dFull(r.next)}`)
    : r.days < 0 ? `πέρασε ${dFull(r.next)}` : r.days === 0 ? 'σήμερα' : r.days <= 30 ? `σε ${r.days} μέρες (${dFull(r.next)})` : dFull(r.next);
  // με km: «πέρασαν N km» όταν ξεπεράστηκαν (η ημερομηνία εκεί είναι μόνο εκτίμηση από τα km/μήνα)
  const when = r.kmLeft != null && r.kmLeft <= 0 ? `πέρασαν ${km(-r.kmLeft)} km${r.months || r.until ? ` · ${dd}` : ''}` : r.kmLeft != null && !r.months && !r.until ? `σε ${km(r.kmLeft)} km${r.next ? ` (περίπου ${dFull(r.next)})` : ''}` : dd;
  return `<div class="item" data-rem="${esc(r.id)}"><div class="dot">${ic}</div><div class="grow"><div class="t">${esc(r.what)}${withCar ? ' · ' + esc(K.car(r.car)?.name || '') : ''}</div>
    <div class="s ${r.status === 'ok' || r.snoozed ? '' : cls}">${when}${r.kmLeft != null && r.kmLeft > 0 && (r.months || r.until) ? ` · μένουν ${km(r.kmLeft)} km` : ''}${r.snoozed ? ` · αργότερα (${dFull(r.snooze)})` : ''}${r.fromTx ? ` · από το έξοδο${r.fromTx.d ? ' ' + dFull(r.fromTx.d) : ''}` : ''}</div></div><div class="muted">›</div></div>`;
}
/** «📝 Για το συνεργείο»: (ή «Για επισκευή»): πάνω πάνω στη σελίδα του οχήματος, με ☐ σε κάθε γραμμή */
function notesHtml(c) {
  const id = c.id, sold = c.sold, pic = (n) => { const ps = K.photos(id, n.id); return ps.length ? PH.thumb(ps[0], 44) : ''; };
  const l = K.notes(id), dn = K.notesDone(id), t = today(); if (sold && !l.length && !dn.length) return '';
  return `<h2>📝 ${K.fixName(c)}</h2><div class="list" style="margin-bottom:12px">${l.map((n) => `<div class="item" data-note="${esc(n.id)}">${pic(n)}<div class="grow"><div class="t">${esc(K.noteParts(n).title)}</div>${n.rem ? `<div class="s ${n.rem <= t ? 'neg' : ''}">🔔 ${dFull(n.rem)}</div>` : ''}</div><button class="btn sm ghost" data-ndone="${esc(n.id)}" title="Έγινε" style="width:auto;font-size:22px;padding:2px 8px">☐</button></div>`).join('')}
    <div class="item" data-addnote><div class="dot">+</div><div class="grow t" style="color:var(--teal)">Νέο πρόβλημα ή σημείωση</div></div></div>
    ${dn.length ? `<details class="more"><summary>Έγιναν (${dn.length}) ▾</summary><div class="list" style="margin-bottom:12px">${dn.map((n) => `<div class="item" data-note="${esc(n.id)}"><div class="dot">✓</div><div class="grow"><div class="t">${esc(K.noteParts(n).title)}</div><div class="s">${dFull(n.done)}</div></div></div>`).join('')}</div></details>` : ''}`;
}
/** πιέσεις λάστιχων στη σελίδα του οχήματος: πάτημα = αλλαγή */
function tyresHtml(c) {
  const p = K.tyres(c); if (!p && c.sold) return '';
  const col = (l, x) => `<div style="text-align:center;min-width:78px;align-self:flex-start"><div class="small muted">${l}</div>${x.max ? '<span class="small">έως</span> ' : ''}<b>${x.v}</b> <span class="small">psi</span>${x.bar ? `<div class="small muted">${x.bar} bar</div>` : ''}${x.load ? `<div class="small">φορτωμένο <b>${x.load}</b></div>` : ''}${x.top ? `<div class="small muted">έως ${x.top}</div>` : ''}</div>`;
  return `<div class="list" style="margin-bottom:12px"><div class="item" data-tyres>${p ? `<div class="grow"><div class="t">Πιέσεις λάστιχων</div></div>${col('Μπροστά', p.f)}${col('Πίσω', p.r)}` : '<div class="dot">+</div><div class="grow t" style="color:var(--teal)">Πιέσεις λάστιχων</div>'}</div></div>`;
}
const tyreLine = (c) => { const p = K.tyres(c); return p ? `      <div class="small" style="margin-top:8px">Λάστιχα: μπροστά ${p.f.max ? 'έως ' : ''}<b>${p.f.v}</b> · πίσω ${p.r.max ? 'έως ' : ''}<b>${p.r.v}</b> psi</div>` : ''; };
/** στοιχεία & ανταλλακτικά: φαίνονται μόνο όσα έχει γράψει */
function specsHtml(c) {
  const l = K.specs(c).filter(([k]) => c[k]); if (!l.length && c.sold) return '';
  return `<h2>🔩 Στοιχεία & ανταλλακτικά</h2><div class="list" style="margin-bottom:12px" data-specs>${l.map(([k, n]) => `<div class="item"><div class="grow"><div class="s">${n}</div><div class="t" style="white-space:normal;overflow-wrap:anywhere">${esc(c[k])}</div></div></div>`).join('')}<div class="item"><div class="dot">${l.length ? '✎' : '+'}</div><div class="grow t" style="color:var(--teal)">${l.length ? 'Αλλαγή' : 'Στοιχεία & ανταλλακτικά'}</div></div></div>`;
}
function specSheet(ui, c) {
  const F = K.specs(c);
  sheet(`<div class="mid">${K.icon(c)} Στοιχεία & ανταλλακτικά · ${esc(c.name)}</div><div style="margin-top:10px">${F.map(([k, n]) => `<label class="f"><span>${n}</span><input name="${k}" autocomplete="off" value="${esc(c[k] || '')}"></label>`).join('')}</div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => { await store.put('shared', c.id, Object.fromEntries(F.map(([k]) => [k, el.querySelector(`[name=${k}]`).value.trim() || null]))); close(); ui.toast('Αποθηκεύτηκε ✓'); };
  });
}
function photosHtml(c) {
  const l = K.photos(c.id); if (!l.length && c.sold) return '';
  return `<h2>📷 Φωτογραφίες</h2><div class="cphs">${l.map((p) => PH.thumb(p)).join('')}<button class="cph-add" data-addph aria-label="Νέα φωτογραφία">+</button></div>`;
}
function tyreSheet(ui, c) {
  const val = (k) => (c[k] == null ? '' : String(c[k]).replace('.', ','));
  const two = (title, a, b) => `<div class="small muted" style="margin:10px 2px 6px">${title}</div><div class="grid2">${[[a, 'Μπροστά'], [b, 'Πίσω']].map(([k, l]) => `<label class="f"><span>${l} <span data-h="${k}"></span></span><input name="${k}" inputmode="decimal" data-nocalc autocomplete="off" value="${esc(val(k))}"></label>`).join('')}</div>`;
  sheet(`<div class="mid">${K.icon(c)} Πιέσεις λάστιχων (psi) · ${esc(c.name)}</div>
    ${two('Πίεση (INFLATE TO)', 'tf', 'tr')}${two('Φορτωμένο', 'tfl', 'trl')}${two('Μέγιστο (MAX)', 'tfm', 'trm')}
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (k) => { const v = el.querySelector(`[name=${k}]`).value.trim(); return (v && parseAmount(v, true)) || null; };
    const hint = (k) => { const v = g(k); el.querySelector(`[data-h=${k}]`).innerHTML = v && K.isBar(v) ? `<b style="color:var(--teal)">bar = ${K.toPsi(v)} psi</b>` : ''; };      // 2,3 → κατάλαβε bar και το λέει αμέσως
    K.TYRE.forEach((k) => { hint(k); el.querySelector(`[name=${k}]`).addEventListener('input', () => hint(k)); });
    if (!K.tyres(c)) el.querySelector('[name=tf]').focus();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const x = Object.fromEntries(K.TYRE.map((k) => [k, g(k)])), P = (k) => K.toPsi(x[k]) || 0;
      if ([['tf', 'tfl', 'tfm'], ['tr', 'trl', 'trm']].some(([a, l, m]) => x[m] && Math.max(P(a), P(l)) > P(m))) { ui.toast('Η πίεση είναι πάνω από το μέγιστο του λάστιχου', 4000); return; }
      await store.put('shared', c.id, { ...x, tu: null }); close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
const noteRec = (id) => store.records('cnote', ['shared']).find((x) => x.id === id);
export async function noteDone(ui, id) {
  if (!noteRec(id)) return;
  await store.put('shared', id, { done: today() });
  ui.toast('Έγινε ✓', 5000, { label: 'Αναίρεση', fn: () => store.put('shared', id, { done: null }) });
}
export function noteSnooze(ui, id) {
  const n = noteRec(id); if (n) snoozeSheet(ui, K.noteParts(n).title, null, (d) => store.put('shared', id, { rem: d }));
}
function noteSheet(ui, carId, n) {
  const c = K.car(carId); const p = n ? K.noteParts(n) : { title: '', body: '' };
  sheet(`<div class="mid">📝 ${K.fixName(c)} · ${esc(c?.name || '')}</div>
    <label class="f" style="margin-top:10px"><span>Τίτλος</span><input name="title" value="${esc(p.title)}"></label>
    <label class="f"><span>Περιγραφή (προαιρετικά)</span><textarea name="text" rows="${p.body.length > 120 ? 9 : 4}">${esc(p.body)}</textarea></label>
    <div class="cphs" data-phs hidden></div><div class="grid2" style="margin-bottom:12px">${PH.pickHtml()}</div>
    <label class="f"><span>🔔 Υπενθύμιση στις (προαιρετικά)</span><input type="date" name="rem" value="${esc(n?.rem || '')}"></label>
    <button class="btn primary" data-ok>Αποθήκευση</button>${n?.done ? '<button class="btn" data-undone>Δεν έγινε ακόμα</button>' : ''}${n ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const ti = el.querySelector('[name=title]'), tx = el.querySelector('[name=text]'); if (!n) ti.focus();
    let id = n?.id || null, busy = false; const more = [];            // more = φωτογραφίες που διάλεξε και δεν έχουν ανέβει ακόμα
    const phs = el.querySelector('[data-phs]');
    const draw = () => {
      phs.querySelectorAll('[data-url]').forEach((i) => URL.revokeObjectURL(i.src));
      const l = id ? K.photos(carId, id) : []; phs.hidden = !l.length && !more.length;
      phs.innerHTML = l.map((p) => PH.thumb(p)).join('') + more.map((b, i) => `<span style="position:relative;flex:none"><img class="cph" data-url alt="Φωτογραφία" style="width:84px;height:84px" src="${URL.createObjectURL(b)}"><button type="button" class="cph-x" data-rm="${i}" aria-label="Αφαίρεση">✕</button></span>`).join('');
      PH.paint(phs);
      phs.querySelectorAll('[data-ph]').forEach((i) => (i.onclick = () => PH.view(ui, i.dataset.ph, draw)));
      phs.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { if (!busy) { more.splice(Number(b.dataset.rm), 1); draw(); } }));
    };
    draw(); PH.bindPick(el, ui, (x) => { more.push(...x); draw(); });
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.putMany('shared', [n.id, ...K.photos(carId, n.id).map((p) => p.id)].map((x) => ({ id: x, del: true }))); close(); });      // μαζί και οι φωτογραφίες της: γυρίζουν μαζί
    el.querySelector('[data-undone]')?.addEventListener('click', async () => { await store.put('shared', n.id, { done: null }); close(); });
    el.querySelector('[data-ok]').onclick = async (e) => {
      const title = ti.value.trim(), text = tx.value.trim(); if (busy) return; if (!title && !text) { ui.toast('Γράψε τη σημείωση'); return; }
      busy = true; id = await store.put('shared', id, { type: 'cnote', car: carId, title: title || null, text: text || null, rem: el.querySelector('[name=rem]').value || null });
      if (more.length) {
        const ok = e.currentTarget || el.querySelector('[data-ok]'); ok.disabled = true; ok.textContent = 'Ανέβασμα…';
        const er = await PH.sendAll(more, { car: carId, name: `${c?.name || ''} ${title || K.noteParts({ text }).title}`, note: id });
        if (er) { busy = false; ok.disabled = false; ok.textContent = 'Αποθήκευση'; draw(); ui.toast(`Η σημείωση αποθηκεύτηκε, οι φωτογραφίες όχι: ${er}`, 6000); return; }
      }
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
const listView = {
  html(p, ui, embed = false) {
    const cs = K.cars(); const rems = K.reminders().filter((r) => !K.car(r.car)?.sold);
    const urgent = rems.filter((r) => (r.status === 'late' || r.status === 'soon') && !r.snoozed);
    return `${embed ? `<div class="row" style="margin-bottom:8px"><div class="grow"></div><button class="btn sm" data-addcar>+ Όχημα</button></div>` : `<div class="top">${back('#/apps')}<span class="grow"></span><button class="btn sm" data-addcar>+ Όχημα</button></div>`}
    ${urgent.length ? `<div class="list" style="margin-bottom:12px">${urgent.map((r) => remRow(r, true)).join('')}</div>` : ''}
    ${cs.map((c) => { const s = K.summary(c.id); return `<div class="card" data-go="#/cars/${esc(c.id)}" style="cursor:pointer;${c.sold ? 'opacity:.6' : ''}">
      <div class="row">${K.cover(c) ? PH.thumb(K.cover(c), 56) : ''}<div class="grow"><div class="mid">${K.icon(c)} ${esc(c.name)}</div><div class="small muted">${[c.model, c.plate, K.light(c) ? '' : c.fuel ? 'συνήθως ' + c.fuel : ''].filter(Boolean).map(esc).join(' · ')}${c.sold ? ' · πουλήθηκε' : ''}</div></div><div class="muted">›</div></div>
${K.light(c) ? '' : `      <div class="grid3" style="margin-top:10px">
        <div><div class="small muted">Χιλιόμετρα</div><b>${km(s.last)}</b></div>
        <div><div class="small muted">km / μήνα</div><b>${km(s.kmMonth)}</b></div>
        <div><div class="small muted">€ / km</div><b>${s.perKm ? n1(s.perKm, 2) + ' €' : '–'}</b></div>
        <div><div class="small muted">Βενζίνη l/100</div><b>${n1(s.petrol)}</b></div>
        <div><div class="small muted">Αέριο kg/100</div><b>${n1(s.gas)}</b></div>
        <div><div class="small muted">Καύσιμα €/100km</div><b>${s.eur100 ? n1(s.eur100) + ' €' : '–'}</b></div>
      </div>
`}${tyreLine(c)}${K.notes(c.id).length ? `      <div class="small" style="margin-top:8px">📝 ${K.notes(c.id).map((n) => esc(K.noteParts(n).title)).join(' · ')}</div>` : ''}      <div class="small muted" style="margin-top:8px">${K.light(c) ? `<span ${lst({ q: '', from: `${today().slice(0, 4)}-01-01`, to: today(), car: c.id, ck: 'service', view: 'all' })}>Φέτος: σέρβις & επισκευές <b>${eur0(s.year.service)}</b></span>${s.last ? ` · ${km(s.last)} km` : ''}` : `Φέτος: <span ${lst({ q: '', from: `${today().slice(0, 4)}-01-01`, to: today(), car: c.id, ck: 'fuel', view: 'all' })}>καύσιμα ${eur0(s.year.fuel)}</span> · <span ${lst({ q: '', from: `${today().slice(0, 4)}-01-01`, to: today(), car: c.id, ck: 'service', view: 'all' })}>συνεργεία κ.λπ. ${eur0(s.year.service)}</span> · <span ${lst({ q: '', from: `${today().slice(0, 4)}-01-01`, to: today(), car: c.id, ck: 'all', view: 'all' })}>σύνολο <b>${eur0(s.year.total)}</b></span> · (κατανάλωση, km/μήνα, €/km: τελευταίοι 12 μήνες)`}</div></div>`; }).join('')}
    <h2>Υπενθυμίσεις</h2>
    <div class="list">${rems.map((r) => remRow(r, true)).join('') || '<div class="item muted">Καμία</div>'}<div class="item" data-addrem><div class="dot">+</div><div class="grow t" style="color:var(--teal)">Νέα υπενθύμιση</div></div></div>
    <div class="note small" style="margin-top:12px">Καύσιμα και συνεργεία τα γράφεις στα Έξοδα (Μεταφορικά / Αυτοκίνητο): το αυτοκίνητο διαλέγεται μόνο του από την περιγραφή (π.χ. «CNG» → αυτό με αέριο, «βενζίνη» + όνομα αυτοκινήτου → εκείνο). Αν βάλεις και χιλιόμετρα / λίτρα, βγαίνει η κατανάλωση.</div>`;
  },
  mount(root, p, ui) {
    root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.back)));
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.go)));
    root.querySelectorAll('[data-rem]').forEach((b) => b.addEventListener('click', () => remSheet(ui, remRec(b.dataset.rem))));
    root.querySelector('[data-addrem]')?.addEventListener('click', () => remSheet(ui, null));
    PH.paint(root);
    root.querySelector('[data-addcar]')?.addEventListener('click', () => carSheet(ui, null));
  },
};
const detail = {
  html([id]) {
    const c = K.car(id); if (!c) return `<div class="top">${back('#/cars')}<h1>Δεν βρέθηκε</h1></div>`;
    const t = today(); const Y = Number(t.slice(0, 4));
    const hasP = K.fills(id).some((f) => f.ft === 'Βενζίνη'), hasG = K.fills(id).some((f) => f.ft === 'Αέριο');
    const f0 = K.fills(id)[0]?.d || t; const yrs = []; for (let y = Y; y >= Number(f0.slice(0, 4)); y--) yrs.push(y);
    const bike = K.light(c);
    const rows = yrs.map((y) => {
      const a = `${y}-01-01`, b = y === Y ? t : `${y}-12-31`; const k = K.kmIn(id, a, b); const m = K.money(id, a, b);
      const pl = K.fills(id).filter((f) => f.ft === 'Βενζίνη' && f.d >= a && f.d <= b).reduce((s, f) => s + (f.q || 0), 0);
      const gl = K.fills(id).filter((f) => f.ft === 'Αέριο' && f.d >= a && f.d <= b).reduce((s, f) => s + (f.q || 0), 0);
      if (!k && !m.total) return '';
      const cl = (ck, v) => (v ? lst({ q: '', from: a, to: b, car: id, ck, view: 'all' }) : '');      // ποσό → οι κινήσεις του
      return `<tr><td><b>${y}</b></td><td class="r">${km(k)}</td>${bike ? '' : `<td class="r" ${cl('fuel', m.fuel)}>${k0(m.fuel)}</td>`}${hasP ? `<td class="r">${pl ? n1(K.consumption(id, 'Βενζίνη', a, b)) : ''}</td>` : ''}${hasG ? `<td class="r">${gl ? n1(K.consumption(id, 'Αέριο', a, b)) : ''}</td>` : ''}<td class="r" ${cl('service', m.service)}>${k0(m.service)}</td><td class="r" ${cl('all', m.total)}><b>${k0(m.total)}</b></td><td class="r">${k ? n1(m.total / k, 2) : ''}</td></tr>`;
    }).join('');
    const ev = K.events(id).slice().reverse(); const fl = K.fills(id).slice().reverse().slice(0, 25);
    return `<div class="top">${back('#/cars')}${K.cover(c) ? PH.thumb(K.cover(c), 44) : ''}<h1>${K.icon(c)} ${esc(c.name)}</h1><button class="btn sm" data-editcar>Επεξεργασία</button></div>
    <div class="grid2" style="margin-bottom:12px"><button class="btn" data-odo>+ Χιλιόμετρα (κοντέρ)</button><a class="btn" href="#/add/exp?cat=${K.twoWheel(c) ? 'Δίτροχα' : 'Αυτοκίνητο'}">+ ${K.light(c) ? 'Σέρβις / επισκευή' : 'Συνεργείο / έξοδο'}</a></div>
    ${tyresHtml(c)}
    ${notesHtml(c)}
    ${photosHtml(c)}
    ${specsHtml(c)}
    ${rows ? `<div class="card" style="overflow-x:auto"><table class="t st"><tr><th>Έτος</th><th class="r">km</th>${bike ? '' : '<th class="r">Καύσιμα</th>'}${hasP ? '<th class="r">l/100</th>' : ''}${hasG ? '<th class="r">kg/100</th>' : ''}<th class="r">${bike ? 'Σέρβις' : 'Συνεργ.'}</th><th class="r">Σύνολο</th><th class="r">€/km</th></tr>${rows}</table>
      <div class="small muted" style="margin-top:6px">ποσά σε € · πάτα ένα ποσό για τις κινήσεις του</div></div>` : ''}
    ${K.isBi(id) ? `<div class="note small" style="margin-bottom:12px">⛽ Το ${esc(c.name)} καίει αέριο και βενζίνη. Η κατανάλωση μετράει ανά 100 km συνολικής οδήγησης: π.χ. «kg/100: 5» και «l/100: 1» σημαίνει ότι κάθε 100 km θέλουν περίπου 5 kg αέριο <b>και</b> 1 λίτρο βενζίνη. Το πιο χρήσιμο νούμερο είναι το €/100 km (τι κοστίζουν τα καύσιμα ανά 100 km). Αρκεί να γράφεις σε κάθε γέμισμα τι έβαλες και πόσο, και τα χιλιόμετρα του κοντέρ όποτε μπορείς.</div>` : ''}
    ${bike ? '' : cmpCard(id, t, hasP, hasG)}
    <h2>Υπενθυμίσεις</h2><div class="list">${K.reminders(id).map((r) => remRow(r, false)).join('') || '<div class="item muted">Καμία</div>'}</div>
    <h2>${K.light(c) ? 'Σέρβις & επισκευές' : 'Συνεργεία, ΚΤΕΟ κ.λπ.'}</h2>
    <div class="list">${ev.slice(0, 40).map((e) => `<div class="item" ${e.tx ? `data-edit="${esc(e._sp)}/${esc(e.id)}"` : `data-ev="${esc(e.id)}"`}><div class="dot">🔧</div><div class="grow"><div class="t">${esc(e.title || e.typ || '')}</div>
      <div class="s">${dFull(e.d)}${e.km ? ' · ' + km(e.km) + ' km' : ''}${e.typ ? ' · ' + esc(e.typ) : ''}${e.tx && e.note ? ' · ' + esc(e.note) : ''}</div></div><div class="amt">${e.a ? eur(e.a) : ''}</div></div>`).join('') || '<div class="item muted">—</div>'}</div>
    ${K.light(c) && !fl.length ? '' : `<h2>Γεμίσματα</h2>
    <div class="list">${fl.map((f) => `<div class="item" ${f.tx ? `data-edit="${esc(f._sp)}/${esc(f.id)}"` : ''}><div class="dot">⛽</div><div class="grow"><div class="t">${esc(f.ft)}${f.q ? ' · ' + n1(f.q, 2) + (f.ft === 'Αέριο' ? ' kg' : ' l') : ''}</div>
      <div class="s">${dFull(f.d)}${f.km ? ' · ' + km(f.km) + ' km' : ''}${f.note ? ' · ' + esc(f.note) : ''}</div></div><div class="amt">${eur(f.a)}</div></div>`).join('') || '<div class="item muted">—</div>'}</div>`}`;
  },
  mount(root, [id, act], ui) {
    if (act === 'km') { history.replaceState(null, '', `#/cars/${id}`); setTimeout(() => odoSheet(ui, id), 50); }   // από ειδοποίηση «Γράψε τα km»
    root.querySelector('[data-cmpd]')?.addEventListener('change', (e) => { try { localStorage.setItem(cmpKey(id), e.target.value); } catch (_) { /* */ } ui.render(); });
    root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => ui.go(b.dataset.back)));
    root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => ui.go(`#/edit/${b.dataset.edit}`)));
    root.querySelectorAll('[data-rem]').forEach((b) => b.addEventListener('click', () => remSheet(ui, remRec(b.dataset.rem))));
    root.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => noteSheet(ui, id, noteRec(b.dataset.note))));
    root.querySelectorAll('[data-ndone]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); noteDone(ui, b.dataset.ndone); }));
    PH.paint(root);
    root.querySelectorAll('[data-ph]').forEach((i) => { if (!i.closest('[data-note]')) i.addEventListener('click', () => PH.view(ui, i.dataset.ph)); });
    root.querySelector('[data-addph]')?.addEventListener('click', () => PH.addSheet(ui, K.car(id)));
    root.querySelector('[data-specs]')?.addEventListener('click', () => specSheet(ui, K.car(id)));
    root.querySelector('[data-tyres]')?.addEventListener('click', () => tyreSheet(ui, K.car(id)));
    root.querySelector('[data-addnote]')?.addEventListener('click', () => noteSheet(ui, id, null));
    root.querySelector('[data-editcar]')?.addEventListener('click', () => carSheet(ui, K.car(id)));
    root.querySelector('[data-odo]')?.addEventListener('click', () => odoSheet(ui, id));
  },
};
/** «+ Χιλιόμετρα»: νέα ένδειξη κοντέρ (από τη σελίδα του οχήματος, την υπενθύμιση ή την αρχική) */
export function odoSheet(ui, id) {
  const c = K.car(id); if (!c) return; const lk = K.lastKm(id), ld = K.lastKmDate(id);
  sheet(`<div class="mid">${K.icon(c)} Χιλιόμετρα ${esc(c.name)}</div>${lk ? `<div class="small muted">Τελευταία: ${km(lk)} km (${dFull(ld)})</div>` : ''}
      <div class="grid2" style="margin-top:10px"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${today()}" max="${today()}"></label><label class="f"><span>Κοντέρ (km)</span><input name="km" inputmode="numeric" placeholder="${km(lk)}"></label></div>
      <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[name=km]').focus();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const d = el.querySelector('[name=d]').value || today(); const k = parseAmount(el.querySelector('[name=km]').value); if (!k) return;
      const pr = K.kmProblem(id, d, k); if (pr) { ui.toast(pr, 5000); return; }
      await store.put('shared', null, { type: 'odo', car: id, d, km: k }); close();
      const next = K.reminders(id).filter((r) => r.kmLeft != null && !r.period).sort((a, b) => a.kmLeft - b.kmLeft)[0];
      ui.toast(next ? `Αποθηκεύτηκε ✓ · ${next.what}: ${next.kmLeft > 0 ? `σε ${km(next.kmLeft)} km` : `πέρασαν ${km(-next.kmLeft)} km`}` : 'Αποθηκεύτηκε ✓', 4000);
    };
  });
}
const remRec = (id) => store.records('crem', ['shared']).find((x) => x.id === id);
const remFull = (id) => K.reminders().find((x) => x.id === id);
/** ✓ — περίοδος ισχύος: νέα περίοδος από τη λήξη της τρέχουσας (όχι από την πληρωμή) · αλλιώς: πότε έγινε και στα πόσα km */
export function remDone(ui, id) {
  const r = remFull(id); if (!r) return;
  const num = (x) => (x ? parseAmount(x) : null);
  if (r.period) {
    const p = K.nextPeriod(r);
    sheet(`<div class="mid">${esc(r.what)} · ${esc(K.car(r.car)?.name || '')}</div><div class="small muted" style="margin-bottom:10px">Νέα περίοδος ισχύος</div>
      <div class="grid2"><label class="f"><span>Από</span><input type="date" name="from" value="${p.from}"></label><label class="f"><span>Έως</span><input type="date" name="to" value="${p.to}"></label></div>
      <button class="btn primary" data-ok>✓ Ανανεώθηκε</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
      const from = el.querySelector('[name=from]'), to = el.querySelector('[name=to]');
      from.addEventListener('change', () => { if (from.value) to.value = addMonths(from.value, r.months || r.dur || 12); });
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-ok]').onclick = async () => {
        if (!from.value || !to.value || to.value <= from.value) { ui.toast('Διάλεξε από–έως'); return; }
        await store.put('shared', id, { kind: 'period', last: from.value, until: to.value, renewed: today(), snooze: null }); close(); ui.toast(`Ισχύει έως ${dFull(to.value)} ✓`);
      };
    });
    return;
  }
  const bike = K.light(K.car(r.car));
  sheet(`<div class="mid">${esc(r.what)} · ${esc(K.car(r.car)?.name || '')}</div>
    <div class="grid2" style="margin-top:10px"><label class="f"><span>Πότε έγινε</span><input type="date" name="d" value="${today()}" max="${today()}"></label>${bike && !r.km ? '' : `<label class="f"><span>Κοντέρ (km)</span><input name="km" inputmode="numeric" value="${esc(K.lastKm(r.car) ?? '')}"></label>`}</div>
    <button class="btn primary" data-ok>✓ Έγινε</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const d = el.querySelector('[name=d]').value || today(); const k = num(el.querySelector('[name=km]')?.value);
      await store.put('shared', id, { last: d, lastKm: k ?? K.lastKm(r.car), until: null, snooze: null }); close(); ui.toast('Σημειώθηκε ✓');
    };
  });
}
/** «Αργότερα»: κρύβεται από την αρχική (και τα επείγοντα) μέχρι τότε — η υπενθύμιση μένει όπως είναι */
export function remSnooze(ui, id) {
  const r = remFull(id); if (!r) return;
  const near = r.next && r.days > 1 ? addDays(r.next, -1) : null;        // ή μέχρι την προηγούμενη μέρα της λήξης
  snoozeSheet(ui, r.what, near, (d) => store.put('shared', id, { snooze: d }));
}
function snoozeSheet(ui, what, near, save) {
  const t = today(); const opts = [[7, '1 εβδομάδα'], [14, '2 εβδομάδες'], [30, '1 μήνα']];
  sheet(`<div class="mid">Αργότερα · ${esc(what)}</div><div class="small muted" style="margin-bottom:10px">Να μην εμφανίζεται στην αρχική για</div>
    ${opts.map(([n, l]) => `<button class="btn" data-n="${addDays(t, n)}">${l}</button>`).join('')}
    ${near && !opts.some(([n]) => addDays(t, n) === near) ? `<button class="btn" data-n="${near}">Μέχρι ${dFull(near)} (μια μέρα πριν)</button>` : ''}
    <button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', async () => { await save(b.dataset.n); close(); ui.toast(`Ξανά στις ${dFull(b.dataset.n)}`); }));
  });
}
function remSheet(ui, r) {
  const list = K.cars().filter((c) => !c.sold);
  const full = r ? remFull(r.id) : null;
  let kind = r ? (K.isPeriod(r) ? 'period' : 'every') : 'every';
  sheet(`<div class="mid">${r ? esc(r.what) : 'Νέα υπενθύμιση'}</div>
    ${r ? `<div class="grid2"><button class="btn green" data-done>${kind === 'period' ? '✓ Ανανεώθηκε…' : '✓ Έγινε…'}</button><button class="btn" data-snz>💤 Αργότερα</button></div>` : ''}
    ${r && !K.isPeriod(r) && r.km ? `<button class="btn" data-remodo>+ Χιλιόμετρα (κοντέρ)${full?.kmLeft != null ? ` · ${full.kmLeft > 0 ? `μένουν ${km(full.kmLeft)} km` : `πέρασαν ${km(-full.kmLeft)} km`}` : ''}</button>` : ''}
    ${full?.snoozed ? `<button class="btn ghost" data-unsnz>Κρυμμένη έως ${dFull(full.snooze)} · εμφάνιση ξανά</button>` : ''}
    <label class="f" style="margin-top:10px"><span>Όχημα</span><select name="car">${list.map((c) => `<option value="${esc(c.id)}" ${r?.car === c.id ? 'selected' : ''}>${K.icon(c)} ${esc(c.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Τι</span><input name="what" value="${esc(r?.what || '')}"></label>
    <label class="f"><span>Είδος</span><div class="seg" data-seg="kind"><button type="button" data-val="every">Κάθε τόσο (σέρβις)</button><button type="button" data-val="period">Ισχύει έως (ασφάλεια)</button></div></label>
    <div class="grid2"><label class="f"><span data-l="last"></span><input type="date" name="last" value="${esc(r?.last || '')}"></label><label class="f" data-every><span>km τότε</span><input name="lastKm" inputmode="numeric" value="${esc(r?.lastKm ?? '')}"></label><label class="f" data-period><span>Ισχύει έως</span><input type="date" name="until2" value="${esc(r?.until || '')}"></label></div>
    <div class="grid3"><label class="f"><span data-l="months"></span><input name="months" inputmode="numeric" value="${esc(r?.months ?? '')}"></label><label class="f" data-every><span>Κάθε (km)</span><input name="km" inputmode="numeric" value="${esc(r?.km ?? '')}"></label>
    <label class="f" data-every><span>Ή μέχρι</span><input type="date" name="until" value="${esc(r?.until || '')}"></label></div>
    <button class="btn primary" data-ok>Αποθήκευση</button>${r ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}<button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const g = (n) => el.querySelector(`[name=${n}]`).value.trim();
    const paint = () => {
      const P = kind === 'period';
      el.querySelectorAll('[data-seg=kind] button').forEach((b) => b.classList.toggle('on', b.dataset.val === kind));
      el.querySelectorAll('[data-every]').forEach((x) => { x.hidden = P; }); el.querySelectorAll('[data-period]').forEach((x) => { x.hidden = !P; });
      el.querySelector('[data-l=last]').textContent = P ? 'Ισχύει από' : 'Τελευταία φορά';
      el.querySelector('[data-l=months]').textContent = P ? 'Διάρκεια (μήνες)' : 'Κάθε (μήνες)';
    };
    paint();
    el.querySelector('[data-seg=kind]').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.val; if (v) { kind = v; paint(); } });
    // περίοδος: «από» + μήνες → συμπληρώνεται το «έως»
    const fill = () => { if (kind === 'period' && g('last') && g('months') && !g('until2')) el.querySelector('[name=until2]').value = addMonths(g('last'), parseAmount(g('months')) || 12); };
    el.querySelector('[name=last]').addEventListener('change', fill); el.querySelector('[name=months]').addEventListener('change', fill);
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-done]')?.addEventListener('click', () => { close(); afterSheet(() => remDone(ui, r.id)); });
    el.querySelector('[data-snz]')?.addEventListener('click', () => { close(); afterSheet(() => remSnooze(ui, r.id)); });
    el.querySelector('[data-remodo]')?.addEventListener('click', () => { close(); afterSheet(() => odoSheet(ui, r.car)); });
    el.querySelector('[data-unsnz]')?.addEventListener('click', async () => { await store.put('shared', r.id, { snooze: null }); close(); });
    el.querySelector('[data-del]')?.addEventListener('click', async () => { await store.del('shared', r.id); close(); });
    el.querySelector('[data-ok]').onclick = async () => {
      if (!g('what')) { ui.toast('Γράψε τι'); return; }
      const num = (x) => (x ? parseAmount(x) : null);
      const P = kind === 'period';
      await store.put('shared', r?.id || null, { type: 'crem', kind, car: g('car'), what: g('what'), last: g('last') || null, lastKm: P ? null : num(g('lastKm')), months: num(g('months')), km: P ? null : num(g('km')), until: (P ? g('until2') : g('until')) || null });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
function carSheet(ui, c) {
  let fuel = c?.fuel || 'Βενζίνη', vk = c?.vk || 'car'; const light = () => K.light({ vk });
  sheet(`<div class="mid">${c ? esc(c.name) : 'Νέο όχημα'}</div>
    <label class="f" style="margin-top:10px"><span>Είδος</span><div class="chips" data-seg="vk">${[['car', '🚗 Αυτοκίνητο'], ['moto', '🏍️ Μηχανή'], ['bike', '🚲 Ποδήλατο'], ['scoot', '🛴 Πατίνι']].map(([v, l]) => `<button type="button" data-val="${v}" class="chip ${v === vk ? 'on' : ''}">${l}</button>`).join('')}</div></label>
    <div class="grid2"><label class="f"><span>Όνομα</span><input name="name" value="${esc(c?.name || '')}"></label><label class="f" data-motor><span>Πινακίδα</span><input name="plate" value="${esc(c?.plate || '')}"></label></div>
    <label class="f"><span>Μοντέλο</span><input name="model" value="${esc(c?.model || '')}"></label>
    <label class="f" data-motor><span>Καύσιμο που βάζεις συνήθως</span><div class="seg" data-seg="fuel">${['Βενζίνη', 'Αέριο', 'Diesel'].map((v) => `<button type="button" data-val="${v}" class="${v === fuel ? 'on' : ''}">${v}</button>`).join('')}</div></label>
    ${c ? `<label class="row small"><input type="checkbox" name="sold" style="width:auto" ${c.sold ? 'checked' : ''}> Πουλήθηκε (το ιστορικό μένει)</label>` : ''}
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const motor = () => el.querySelectorAll('[data-motor]').forEach((x) => { x.hidden = light(); });
    motor();
    el.querySelectorAll('[data-seg]').forEach((sg) => sg.addEventListener('click', (e) => {
      const v = e.target.closest('button')?.dataset.val; if (!v) return;
      if (sg.dataset.seg === 'vk') { vk = v; motor(); } else fuel = v;
      sg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.val === v));
    }));
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const g = (n) => el.querySelector(`[name=${n}]`).value.trim(); if (!g('name')) return;
      await store.put('shared', c?.id || null, { type: 'car', vk: vk === 'car' ? null : vk, name: g('name'), plate: light() ? null : g('plate') || null, model: g('model') || null, fuel: light() ? null : fuel, sold: el.querySelector('[name=sold]')?.checked || null });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}
export const carsList = listView;
export default {
  live: true,
  html(p, ui) { return (p[0] ? detail : listView).html(p, ui); },
  mount(root, p, ui) { (p[0] ? detail : listView).mount(root, p, ui); },
};
