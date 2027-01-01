import { PA, PB, KID, AB, oN, ON, ston, tou } from '../who.js';
import { esc, eur, today, parseAmount, norm, MONTHS, MONTHS_GEN, addMonths, dFull, latin, monthLabel } from '../util.js';
import { categories, memory, billType, recurringMovements, efkaMonth, installments, splitRec, isBld, meterUnits, lastMeter, bldPeriod } from '../ledger.js';
import { addDays } from '../util.js';
import * as store from '../store.js';
import * as LS from '../lessons.js';
import * as K from '../cars.js';
import { readOth, rowsOth, forHtml, forPick, bindOth, shareTxt } from './othui.js';
import { label as stuLabel, sheet as choiceSheet, askScope } from './lessons/ui.js';
import * as RO from '../recops.js';
import { calcHtml, bindCalc } from './calc.js';
import * as O from '../office.js';
import * as C from '../chores.js';
import * as S from '../sitter.js';
import * as SC from '../sitcal.js';
import * as FQ from './freq.js';
import * as T from '../trips.js';
import * as P from '../people.js';
import { fx } from '../ledger.js';
import { tsOf } from '../hlc.js';
import { tripSheet } from './trips.js';
import { scanReceipt } from '../scan.js';
import * as DUP from '../dups.js';
import * as H from '../health.js';
import { parseRx } from '../meds.js';
import { rxSheet } from './meds.js';
import { icon } from './common.js';
import { type } from '../keys.js';
import { done } from '../done.js';
import * as RF from '../refund.js';
import * as GW from '../gwallet.js';
import { refundBox, refundBtn, bindRefundForm } from './refund.js';

/** «Καταχωρίστηκε 01/12 12:31 · Α · Αλλαγή …» — ό,τι ξέρουμε (οι κινήσεις από την αρχική εισαγωγή δεν έχουν ώρα) */
function metaTxt(m) {
  if (!m) return '';
  const when = (h) => { const t = tsOf(h); if (!t) return ''; const d = new Date(t); const p = (x) => String(x).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const c = when(m.c), e = when(m.m), parts = [];
  if (c) parts.push(`Καταχωρίστηκε ${c}${m.cu ? ' · ' + esc(m.cu) : ''}`);
  if (e && (!c || tsOf(m.m) - tsOf(m.c) > 60000)) parts.push(`Αλλαγή ${e}${m.u ? ' · ' + esc(m.u) : ''}`);
  return parts.length ? `<div class="small muted center" style="margin-top:8px">${parts.join('<br>')}</div>` : '';
}
/** «όχι μισό-μισό»: ο καθένας γράφει το δικό του μέρος· αποθηκεύεται πάντα το μέρος του Α */
const aShare = (share, a) => { const v = parseAmount(share); if (v == null) return null; return store.state.user === PB ? Math.round(((parseAmount(a) || 0) - v) * 100) / 100 : v; };
/** «με την κάρτα της Μαρίας»: γενική του ονόματος */
const genOf = (n) => { const w = String(n || '').trim(); if (/(α|ά|η|ή)$/.test(w)) return `της ${w}ς`; if (/ος$/.test(w)) return `του ${w.slice(0, -2)}ου`; if (/ός$/.test(w)) return `του ${w.slice(0, -2)}ού`; if (/(ης|ής|ας|άς)$/.test(w)) return `του ${w.slice(0, -1)}`; return w; };
/** «who finally pays what» line under the expense form */
function burdenHtml(f) {
  const amt = parseAmount(f.a); if (f.kind !== 'Έξοδο' || !amt) return '';
  const oth = (f.oth || []).filter((o) => o.p && (o.a != null || o.f));
  const both = f.payer === 'Και οι 2' ? parseAmount(f.both) ?? (parseAmount(f.bothX) != null ? amt - parseAmount(f.bothX) : null) : null;
  const r = { kind: 'Έξοδο', d: '2000-01-01', a: amt, payer: f.payer === 'Και οι 2' ? PA : f.payer, for: f.for || 'Κοινό', both, share: f.for === 'Κοινό' ? aShare(f.share, amt) : null, oth };
  if (f.ofc && f.for === PB && f.payer !== PB && f.payer !== 'Και οι 2' && (f.ooff ?? !f.id)) return `🏢 Έξοδο του γραφείου → <b>το γραφείο ${tou(PB)} χρωστάει ${eur(amt)}</b> ${f.payer === PA ? ston(PA) : 'σε ' + esc(f.payer)} (${oN(PB)} προσωπικά δεν χρωστάει τίποτα).`;
  const x = fx(r, '9999-12-31');
  const credLine = (() => { if (!f.cred) return ''; const c = P.credits(f.id, f.cred).find((z) => z.id === f.cred); if (!c) return ''; const used = Math.min(amt, Math.max(0, c.avail)), rest = amt - used;
    return `💳 Από το πιστωτικό ${esc(c.name)}: <b>${eur(used)}</b>${rest > 0.004 ? ` · τα υπόλοιπα <b>${eur(rest)}</b> τα πληρώνει όποιος διάλεξες στο «Πλήρωσε»` : ` · μένει πιστωτικό ${eur(c.avail - used)}`}`; })();
  const othParts = oth.map((o) => [P.person(o.p)?.name || '—', o.a != null ? o.a : o.f * amt]);
  const parts = (x.O === KID ? [[KID, x.N]] : [[PA, x.Q], [PB, x.S]]).filter(([, v]) => Math.abs(v) > 0.004).concat(othParts);
  const viaP = f.via && f.kind !== 'Έσοδο' ? P.person(f.via) : null;
  const instN = (f.inst === true || f.inst === 'on') && amt >= 100 ? Number(f.instn || 12) : f.inst?.n || 0;
  const viaLine = viaP ? `💳 Γίνεται οφειλή σε: <b>${esc(viaP.name)}</b> (στις Οφειλές)` : '';
  const lines = [...(credLine ? [credLine] : []), ...(viaLine ? [viaLine] : []), `Επιβαρύνονται: ${parts.map(([n, v]) => `<span style="white-space:nowrap">${esc(n)} <b>${eur(v)}</b></span>`).join(' · ') || '—'}`];
  if (x.O === KID) lines.push(`Βγαίνει από τα χρήματα ${tou(KID)} (πορτοφόλι του).`);
  else { const net = x.P - x.Q; if (Math.abs(net) > 0.004) lines.push(net > 0 ? `${ON(PB)} χρωστάει ${ston(PA)} <b style="white-space:nowrap">${eur(net)}</b>` : `${ON(PA)} χρωστάει ${ston(PB)} <b style="white-space:nowrap">${eur(-net)}</b>`); }
  if (instN >= 2 && !f.id) lines.push(`💳 Σε ${instN} δόσεις: τα παραπάνω μοιράζονται ανά μήνα — κάθε μήνα μετράει μόνο η δόση του (${eur(Math.floor(amt * 100 / instN) / 100)})`);
  if (othParts.length) lines.push(r.payer === store.state.user ? `→ ${othParts.map(([n, v]) => `${esc(n)} <b>${eur(v)}</b>`).join(', ')} στα Χρωστούμενα (σου τα χρωστάνε)` : '→ Τα Χρωστούμενα μετράνε μόνο όταν πλήρωσες εσύ.');
  if (parseAmount(f.share) != null && f.for !== 'Κοινό') lines.push('<span class="neg">Το «όχι μισό-μισό» ισχύει μόνο με «Κοινό».</span>');
  return lines.join('<br>');
}

const KIND = { exp: 'Έξοδο', inc: 'Έσοδο', trf: 'Μεταφορά' };
const KEY = { 'Έξοδο': 'exp', 'Έσοδο': 'inc', 'Μεταφορά': 'trf' };
let f = null;          // form state
let onRoot = null;     // listeners on the page itself (it stays, only its contents change): the previous form's are removed, so they don't pile up
// βγαίνεις από τη φόρμα (πίσω, Άκυρο, άλλη σελίδα) → ό,τι είχες αρχίσει να γράφεις ξεχνιέται· την επόμενη φορά ξεκινάει καθαρή
window.addEventListener('hashchange', () => { if (!/^#\/(add|edit)\//.test(location.hash)) setTimeout(() => { if (!/^#\/(add|edit)\//.test(location.hash)) f = null; }, 0); });

const STEMS = ['ιανουαρ', 'φεβρουαρ', 'μαρτ', 'απριλ', 'μαι', 'ιουν', 'ιουλ', 'αυγουστ', 'σεπτεμβρ', 'οκτωβρ', 'νοεμβρ', 'δεκεμβρ'];
/** «μισθός οκτωβρίου» → the month it concerns (nearest one not after the next month) */
function monthFromText(desc, d) {
  const t = norm(desc); const i = STEMS.findIndex((st) => new RegExp(`(^|[^a-zα-ω])${st}`).test(t));
  if (i < 0) return null;
  let y = Number(d.slice(0, 4)); const m = `${y}-${String(i + 1).padStart(2, '0')}`;
  return m > addMonths(d, 1).slice(0, 7) ? `${y - 1}${m.slice(4)}` : m;
}
const eomOf = (m) => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };
function blank(kindKey) {
  const me = store.state.user;
  const pre = new URLSearchParams(location.hash.split('?')[1] || '');
  return { mm: '', kind: KIND[kindKey], d: today(), a: '', desc: '', cat: '', payer: me, for: kindKey === 'exp' ? 'Κοινό' : kindKey === 'trf' ? (me === PA ? PB : PA) : '',
    both: '', share: '', trip: '', note: '', bill: '', period: '', cons: '', toShared: false, id: null, sp: null, touched: {}, ...(pre.get('cat') ? { cat: pre.get('cat') } : {}), ...(pre.get('desc') ? { desc: pre.get('desc') } : {}), ...(pre.get('trip') ? { trip: pre.get('trip'), tripTouched: 1 } : {}), ...(pre.get('for') ? { for: pre.get('for'), touched: { for: 1 } } : {}), ...(pre.get('payer') ? { payer: pre.get('payer') } : {}), ...(pre.get('a') ? { a: pre.get('a') } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(pre.get('d') || '') ? { d: pre.get('d') } : {}), ...(pre.get('ce') ? { ce: pre.get('ce') } : {}), ...(pre.get('note') ? { note: pre.get('note') } : {}), ...(pre.get('gw') ? { gw: pre.get('gw'), gws: pre.get('gws') || '', gwL: true } : {}) };
}
/** where a movement is stored: personal space only when it concerns the user alone */
function targetSpace(x) {
  const me = store.state.user;
  if (x.stu && x.kind === 'Έσοδο' && x.cat === 'Ιδιαίτερα') return LS.LSP;
  const personal = store.state.spaces.find((s) => s.owner === me && s.members.length === 1);
  if (!personal || x.toShared) return 'shared';
  if (x.kind === 'Μεταφορά' || x.payer !== me) return 'shared';
  if (x.kind === 'Έξοδο' && x.for !== me) return 'shared';
  if (x.kind === 'Έσοδο' && x.for && x.for !== me) return 'shared';
  if (parseAmount(x.both) != null || parseAmount(x.share) != null) return 'shared';
  return personal.id;
}
/** κατηγορία με «Ποιο όχημα» (σέρβις/επισκευή): αυτοκίνητο, ή δίτροχα όταν υπάρχει δίτροχο */
/** σέρβις/επισκευή με όχημα (όχι καύσιμα, όχι ασφάλεια/ΚΤΕΟ/τέλη) */
const svcOf = (f) => f.kind === 'Έξοδο' && (f.cat === 'Αυτοκίνητο' || f.cat === 'Δίτροχα') && !(K.isFuelText(f.desc) && f.cat !== 'Αυτοκίνητο') && K.cars().length && f.car && !K.isPeriodText(`${f.desc} ${f.bill || billType(f.desc)}`);
const svcMain = (f) => svcOf(f) && (f.km || f.note);           // km / «τι έκαναν» στο κουτί του οχήματος
const svcMore = (f) => svcOf(f) && !(f.km || f.note);          // κενά → στα «Περισσότερα»
const svcFields = (f) => `<label class="f"><span>Χιλιόμετρα κοντέρ (προαιρετικά)</span><input name="km" inputmode="numeric" value="${esc(f.km ?? '')}" placeholder="${K.lastKm(f.car) ? 'από ' + Math.round(K.lastKm(f.car)).toLocaleString('el-GR') : ''}"></label>
  <label class="f" style="margin:0 0 10px"><span>Τι έκαναν (προαιρετικά)</span><textarea name="note" rows="2">${esc(f.note || '')}</textarea></label>`;
/** «Κατανάλωση» μόνο σε λογαριασμούς που μετράνε κάτι (ρεύμα, νερό, θέρμανση, αέριο) ή αν γράφτηκε ήδη */
const hasCons = (f) => f.cons || /ρευμ|νερ|θερμ|αεριο|δεη|ευδαπ/.test(norm(f.bill || billType(f.desc)));
/** κοινόχρηστα: μήνας, μετρητής πριν/μετά, πάγιο και κατανάλωση, όπως στο Excel */
const isBldF = (f) => f.kind === 'Έξοδο' && !f.occ && isBld(f.bill || billType(f.desc));
const cm2 = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : v ?? '');      // αριθμός → «12,5»· ό,τι έγραψε ο χρήστης μένει όπως είναι
const n2 = (v, d = 2) => v.toLocaleString('el-GR', { maximumFractionDigits: d });
function bldMeter(f) {                       // κενό «πριν» = η τελευταία ένδειξη που έχει περαστεί
  const m1 = parseAmount(cm2(f.m1)); const m0 = parseAmount(cm2(f.m0)) ?? (m1 == null ? null : lastMeter(f.d || today(), f.id));
  const u = meterUnits(m0, m1);
  return { m0, m1, u: u ?? (f.consOnly && m0 == null && m1 == null ? parseAmount(f.cons) : null) };
}
function bldInfo(f) {
  const { u } = bldMeter(f), heat = parseAmount(cm2(f.heat));
  if (u == null) return '';
  if (u < 0) return '<span class="neg">Οι μονάδες «μετά» είναι λιγότερες από τις «πριν»</span>';
  return `<b>${n2(u)}</b> μονάδες${u && heat ? ` · <b>${n2(heat / u, 3)}</b> €/μονάδα` : ''}`;
}
function bldHtml(f) {
  const ms = [-3, -2, -1, 0, 1].map((k) => monthLabel(addMonths(`${(f.d || today()).slice(0, 7)}-01`, k).slice(0, 7)));
  const cur = f.period || bldPeriod(f.d || today(), f.id), last = lastMeter(f.d || today(), f.id);
  const inp = (n, l, ph = '') => `<label class="f"><span>${l}</span><input name="${n}" inputmode="decimal" data-nocalc value="${esc(cm2(f[n]))}"${ph ? ` placeholder="${ph}"` : ''}></label>`;
  return `<div class="note" style="margin-bottom:10px">${f.id ? `<div class="row small" style="margin-bottom:6px"><span class="grow"></span><a href="#/bills/${encodeURIComponent(f.bill || billType(f.desc))}?all" style="color:var(--brand);text-decoration:none;font-weight:600">Καρτέλα ›</a></div>` : ''}
    <label class="f"><span>Για τον μήνα</span><select name="period">${[...new Set([...ms, cur])].map((m) => `<option ${m === cur ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <div class="grid2">${inp('m0', 'Μονάδες πριν', last != null ? cm2(last) : '')}${inp('m1', 'Μονάδες μετά')}</div>
    <div class="grid2">${inp('fix', 'Πάγιο €')}${inp('heat', 'Κατανάλωση €')}</div>
    <div class="small muted" data-bldinfo>${bldInfo(f)}</div></div>`;
}
const vehCat = (f) => f.cat === 'Αυτοκίνητο' || (f.cat === 'Δίτροχα' && K.cars().some(K.twoWheel));
const ftOf = (f) => (f.touched?.ft && f.ft ? f.ft : K.fuelFromText(f.desc, f.car));
/** suggestions under «Περιγραφή» while typing (most used first) */
let AC = { v: -1, list: [] };
function acList() {
  if (AC.v === store.state.version) return AC.list;
  const m = new Map();
  for (const r of store.records('tx')) { if (!r.desc) continue; const k = norm(r.desc).trim(); const x = m.get(k) || { d: r.desc.trim(), n: 0, last: '', cat: r.cat, kind: r.kind }; x.n++; if (r.d > x.last) { x.last = r.d; x.d = r.desc.trim(); x.cat = r.cat; x.kind = r.kind; } m.set(k, x); }
  for (const r of store.records('rec')) { const k = norm(r.name).trim(); if (!m.has(k)) m.set(k, { d: r.name, n: 1, last: r.start || '', cat: r.cat, kind: r.kind }); }
  AC = { v: store.state.version, list: [...m.values()].map((x) => ({ ...x, k: norm(x.d).trim() })).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)) };
  return AC.list;
}
function bindAc(root, input, kind) {
  const box = root.querySelector('[data-ac]'); if (!box || !input) return;
  const show = () => {
    let q = norm(input.value).trim(); if (!q) { box.hidden = true; return; }
    const ql = latin(q);          // ελληνικά ή αγγλικά πληκτρολόγιο: «sklav» βρίσκει «Σκλαβενίτης», «ζεν» βρίσκει «Zenith»
    const all = acList().filter((x) => x.kind === kind || kind === 'Μεταφορά');
    const st = [], inc = [];
    for (const x of all) {
      const key = x.k, kl = (x.l ||= latin(x.d)); if (key === q || kl === ql) continue;
      if (key.startsWith(q) || kl.startsWith(ql)) { st.push(x); if (st.length >= 7) break; } else if (inc.length < 7 && (key.includes(q) || kl.includes(ql))) inc.push(x);
    }
    const hits = [...st, ...inc].slice(0, 5);
    if (!hits.length) { box.hidden = true; return; }
    box.innerHTML = hits.map((x) => `<button type="button" data-acv="${esc(x.d)}"><b>${esc(x.d)}</b><span class="small muted">${esc(x.cat || '')} · ${x.n}×</span></button>`).join('');
    box.hidden = false;
  };
  let tm = 0; input.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(show, 150); });     // not on every key: typing stays smooth
  input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
  box.addEventListener('pointerdown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acv]'); if (!b) return; input.value = b.dataset.acv; box.hidden = true; input.blur(); input.dispatchEvent(new Event('change'));
    setTimeout(() => { if (document.querySelector('[name=a]')?.value.trim()) document.querySelector('[data-save]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350);     // κλείνει το πληκτρολόγιο και φέρνει την «Καταχώριση» στην οθόνη
  });
}
const cm = (x) => (x == null || x === '' ? '' : String(x).replace('.', ','));
const seg = (name, opts, val, cls = '') => `<div class="seg ${cls}" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-val="${esc(v)}" class="${v === val ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

/** «Είσαι σίγουρος;» όταν το ποσό ξεφεύγει: από ό,τι έδινες για την ίδια περιγραφή, από τον μαθητή, ή από την κατηγορία */
function amountWarning(f, amt) {
  const all = store.records('tx').filter((r) => r.kind === f.kind && r.a > 0 && !r._x);
  const n = norm(f.desc || '').trim();
  const fmt = (x) => eur(x).replace(',00 €', ' €');
  if (f.kind === 'Έσοδο' && f.stu && LS.hasLessons()) {             // ιδιαίτερα: χρέος ή τιμή μαθήματος
    const st = LS.student(f.stu); const bal = LS.balance(f.stu); const pr = st ? LS.priceAt(st).price || 0 : 0; const ref = Math.max(bal, pr);
    if (ref > 0 && amt > ref * 3 && amt > 50) return `Ο μαθητής ${bal > 0.005 ? `χρωστάει <b>${fmt(bal)}</b>` : `έχει τιμή <b>${fmt(pr)}</b> το μάθημα`}.<br>Σίγουρα <b>${fmt(amt)}</b>;`;
  }
  if (n) {                                                          // ίδια περιγραφή: τουλάχιστον 3 φορές πριν
    const same = all.filter((r) => norm(r.desc || '').trim() === n).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 20).map((r) => r.a);
    if (same.length >= 3) {
      const lo = Math.min(...same), hi = Math.max(...same);
      if (amt > hi * 3 || amt < lo / 3) return `«${esc(f.desc.trim())}» είναι συνήθως <b>${lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`}</b>.<br>Σίγουρα <b>${fmt(amt)}</b>;`;
      return '';
    }
  }
  if (f.cat) {                                                      // κατηγορία: πάνω από 1,5× το μεγαλύτερο που μπήκε ποτέ
    const cat = all.filter((r) => r.cat === f.cat).map((r) => r.a);
    if (cat.length >= 10) { const hi = Math.max(...cat); if (amt > hi * 1.5 && amt > 30) return `Το μεγαλύτερο ποσό σε «${esc(f.cat)}» μέχρι τώρα είναι <b>${fmt(hi)}</b>.<br>Σίγουρα <b>${fmt(amt)}</b>;`; }
  }
  return '';
}
// ---- «🩺 Σημειώσεις γιατρού» on a medical expense: written here, kept in the health booklet (Ημερολόγιο → 🩺 Γιατρός), linked both ways ----
const isMed = (cat) => /ιατρ|υγει/.test(norm(cat || ''));          // «Ιατρικά» (or any category with ιατρ- / υγεία in its name)
const DOCW = /ιατρ|γιατρ|παιδιατρ|ενδοκριν|παθολογ|καρδιολ|δερματολ|ορθοπ|οφθαλμ|γυναικολ|ουρολογ|ωρλ|οδοντ|ψυχιατρ|ψυχολογ|νευρολογ|γαστρεντερ|αλλεργιολ|πνευμον|ρευματολ|επισκεψ|ραντεβου/;
const hlogOf = (id) => (id ? store.records('hlog', H.SPS()).find((x) => x.id === id) || null : null);
/** the booklet it goes to: the one used last time for the same description, else the person it is for / who paid (by first name) */
function hvGuess(f) {
  const ps = H.profiles(); if (!ps.length) return null;
  const n = norm(f.desc || '').trim();
  if (n) { const prev = store.records('tx').filter((r) => r.hv && norm(r.desc || '').trim() === n).sort((a, b) => (a.d < b.d ? 1 : -1))[0]; const hl = prev && hlogOf(prev.hv); if (hl) return H.childOf(hl); }
  const by = (name) => ps.find((p) => name && norm(H.firstName(p)) === norm(String(name).split(/\s+/)[0]));
  return (by(f.for !== 'Κοινό' ? f.for : null) || by(f.payer) || ps[0]).id;
}
const hvAuto = (f) => { const n = norm(f.desc || ''); return DOCW.test(n) || store.records('tx').some((r) => r.hv && norm(r.desc || '').trim() === n.trim() && n.trim()); };
function hvHtml(f) {
  const ps = H.profiles(); if (!ps.length) return '';
  if (f.hv && f.hvT == null) { const hl = hlogOf(f.hv); if (hl) { f.hvT = hl.dr || ''; f.hvC = H.childOf(hl); f.hvOn = 1; } }
  if (f.hvOn == null) f.hvOn = f.hv || hvAuto(f) ? 1 : 0;
  if (!f.hvOn) return `<button type="button" class="btn sm" data-hvon style="width:auto;margin:-2px 0 12px">🩺 + Σημειώσεις γιατρού</button>`;
  const c = f.hvC || hvGuess(f); f.hvC = c; const nm = H.firstName(H.profile(c)) || '';
  const n = parseRx(f.hvT || '').length;
  return `<div class="note" style="margin:-2px 0 12px">
    <div class="row" style="margin-bottom:6px"><b class="grow">🩺 Σημειώσεις γιατρού</b>${f.hv ? `<a class="small" href="#/health" data-hvgo style="color:var(--brand)">στο βιβλιάριο ›</a>` : ''}</div>
    ${ps.length > 1 ? `<div style="margin-bottom:8px">${seg('hvC', ps.map((p) => [p.id, H.firstName(p) || 'Βιβλιάριο']), c)}</div>` : ''}
    <textarea name="hvT" rows="4">${esc(f.hvT || '')}</textarea>
    <div class="small muted" data-hvrx style="margin-top:6px">${hvHint(n, nm)}</div></div>`;
}
const hvHint = (n, nm) => `Μπαίνουν στο βιβλιάριο${nm ? ` ${esc(nm.endsWith('ς') ? 'του ' + nm.slice(0, -1) : nm.endsWith('α') || nm.endsWith('η') ? 'της ' + nm + 'ς' : nm)}` : ''} (Ημερολόγιο → 🩺 Γιατρός), μαζί με το ποσό.${n ? ` <b>💊 Βρέθηκαν ${n} φάρμακα</b> — μετά την αποθήκευση τα βλέπεις και διαλέγεις ποια μπαίνουν στα Φάρμακα.` : ''}`;
/** after the expense is saved: write / update the booklet entry; returns the medicines text to confirm (or null) */
async function hvSave(f, rec, txSp, txId) {
  if (rec.kind !== 'Έξοδο' || !isMed(rec.cat) || f.occ || !txId) return null;
  const txt = String(f.hvT || '').trim(); const hl = hlogOf(f.hv);
  if (!txt && !hl) return null;
  const c = f.hvC || hvGuess(f); if (!c) return null;
  const set = { type: 'hlog', k: 'visit', child: c === H.FIRST ? null : c, t: hl && hl.t.slice(0, 10) === rec.d ? hl.t : `${rec.d}T12:00`, title: rec.desc || hl?.title || 'Γιατρός', dr: txt || null, tx: `${txSp}/${txId}`, cost: rec.a };
  const sp = hl?._sp || H.spOf(c);
  const hid = await store.put(sp, hl?.id || null, hl ? set : { ...set, text: null });
  if (!hl || f.hv !== hid) await store.put(txSp, txId, { hv: hid });
  return txt && txt !== (hl?.dr || '') && parseRx(txt).length ? { text: txt, who: H.firstName(H.profile(c)) || null } : null;
}

// ---- «✅ Έγινε και η εργασία»: το έξοδο κλείνει την αντίστοιχη εργασία, που πάει στην επόμενη ημερομηνία ----
/** {c, on, linked} ή null: η συνδεδεμένη, αλλιώς αυτή που διάλεξες, αλλιώς αυτή που ταιριάζει στην περιγραφή */
function choreOf(f) {
  if (f.kind !== 'Έξοδο' || f.occ) return null;
  const pick = (x) => (f.chOn && f.chOn.id === x.c.id ? { ...x, on: f.chOn.v } : x);
  const lk = C.find(f.chd); if (lk && C.hist(lk).some((e) => e.d === f.chd.d)) return pick({ c: lk, on: true, linked: true });
  if ((f.d || today()) > today()) return null;
  const pc = f.chPick && C.all().find((c) => c.id === f.chPick); if (pc) return pick({ c: pc, on: true });
  const m = C.forExpense({ desc: f.desc, d: f.d || today(), who: f.for && f.for !== 'Κοινό' ? f.for : f.payer });
  return m ? pick({ c: m.c, on: m.auto && !f.id }) : null;                  // παλιό έξοδο που ανοίγεις: μόνο πρόταση
}
const choreHtml = (f) => { const x = choreOf(f); if (!x) return ''; const bell = (x.c.mailTo || []).includes(store.state.user);
  return `<label class="note row small" style="margin-bottom:10px;gap:8px;align-items:flex-start"><input type="checkbox" data-chon="${esc(x.c.id)}" style="width:auto;margin-top:2px" ${x.on ? 'checked' : ''}>
    <span class="grow">✅ Έγινε και η εργασία <b>${esc(x.c.name)}</b><br><span class="muted">${x.linked ? `σημειώθηκε ${dFull(f.chd.d)} · επόμενη ${dFull(x.c.due)}` : `επόμενη ${dFull(C.nextIf(x.c, f.d || today()))}`}${bell ? ', με υπενθύμιση' : ''}</span></span></label>`; };
const chorePick = (f) => { if (f.occ || (f.d || today()) > today() || choreOf(f)?.linked) return ''; const l = C.all(); if (!l.length) return '';
  return `<label class="f"><span>✅ Έγινε και εργασία (πάει στην επόμενη ημερομηνία)</span><select data-chpick><option value="">${choreOf(f) && !f.chPick ? 'αυτή που φαίνεται πιο πάνω' : 'Καμία'}</option>${l.map((c) => `<option value="${esc(c.id)}" ${c.id === f.chPick ? 'selected' : ''}>${esc(c.name)} · ${dFull(c.due)}</option>`).join('')}</select></label>`; };
/** μετά την αποθήκευση: σημειώνει / μετακινεί / ξεσημειώνει την εργασία. Δίνει το μήνυμα για το toast */
async function choreSave(f, x, d, txSp, txId) {
  const link = (v) => (txId ? store.put(txSp, txId, { chd: v }) : null);
  if (f.chd && (!x || !x.linked)) { await link(null); }                     // η εργασία ή η φορά της σβήστηκε από αλλού
  if (!x) return null;
  if (x.linked) {
    if (!x.on) { await C.unlink(f.chd); await link(null); return { text: `«${x.c.name}»: δεν μετράει πια ως έγινε` }; }
    if (d !== f.chd.d && d <= today()) await link(await C.moveBy(f.chd, d));
    return null;
  }
  if (!x.on) return null;
  const l = await C.doneBy(x.c, d); if (!l) return null;
  await link(l); const c = C.find(l);
  return { text: `Καταχωρίστηκε ✓ «${x.c.name}» έγινε, επόμενη ${dFull(c.due)}`, undo: async () => { await C.unlink(l); await link(null); } };
}

/** ο μήνας που βγαίνει μόνος του για αυτή τη φορά ενός επαναλαμβανόμενου (ΕΦΚΑ), αλλιώς null */
const autoPm = (x) => { const [rid, d] = x.id.split('@'); const def = store.state.data[x.sp]?.recs.get(rid); return def && d ? efkaMonth(def.name, d, def.unit || 'm', def.every || 1) : null; };
export default {
  html([a, b]) {
    if (a === 'inc' && b === undefined && O.hasOffice() && !location.hash.includes('personal') && !(f && f.kindKey === 'inc' && !f.id)) { setTimeout(() => location.replace('#/office/in/new'), 0); return ''; }
    const me = store.state.user;
    let occ = null;
    if (b !== undefined) {                       // edit
      const sp = a, id = decodeURIComponent(b);
      if (!f || f.id !== id) {
        let r = null;
        if (id.includes('@')) { occ = recurringMovements('2100-01-01', 'all').find((x) => x.id === id); r = occ; }   // όχι το σκέτο recx (✓ / αλλαγή): έχει μόνο ό,τι άλλαξε
        if (!r) r = store.state.data[sp]?.recs.get(id);
        if (r) r = RF.orig(r);                       // μετά από επιστροφή χρημάτων: η φόρμα δείχνει τα αρχικά ποσά, η επιστροφή ξαναμπαίνει στην αποθήκευση
        if (!r) return `<h1>Δεν βρέθηκε</h1><a class="btn" href="#/">Αρχική</a>`;
        f = { ...blank(KEY[r.kind] || 'exp'), ...Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_'))), a: cm(r.gross ?? r.a), both: cm(r.both), share: cm(store.state.user === PB && r.share != null ? (r.gross ?? r.a) - r.share : r.share), cons: cm(r.cons), consOnly: r.m1 == null, q: cm(r.q), id, sp, occ: id.includes('@'), touched: { cat: 1, for: 1, payer: 1, ft: r.ft ? 1 : 0 }, tripTouched: 1, withOth: r.oth && r.oth.length ? 1 : 0, mm: r.md ? r.md.slice(0, 7) : '', meta: { c: r._t?.type || r._t?.d, cu: r._cu, m: r._m, u: r._u } };
        if (r.kind === 'Έξοδο' && r.both != null) { f.payer = 'Και οι 2'; f.bothX = String(Math.round(((r.a || 0) - r.both) * 100) / 100).replace('.', ','); }
      }
    } else if (!f || f.id || f.kindKey !== a || location.hash.includes('?')) { f = blank(a); f.kindKey = a; if (f.desc) { const m0 = memory().get(norm(f.desc)); if (m0 && m0.kind === f.kind) { if (!f.cat && m0.cat) f.cat = m0.cat; if (!f.touched.for) f.for = m0.for ?? f.for; } } if (location.hash.includes('?')) history.replaceState(null, '', `#/add/${a}`); }
    const k = f.kind, kk = KEY[k];
    const people = [PA, PB];
    const cats = categories(k);
    const descs = [...new Set(store.records('tx').sort((x, y) => (x.d < y.d ? 1 : -1)).map((r) => r.desc).filter(Boolean))].slice(0, 400);
    const trips = store.records('trip').map((t) => t.name);
    const target = f.id ? f.sp : targetSpace(f);
    // lesson payment: the student is found from the description (whichever was filled first), no extra tap
    if (k === 'Έσοδο' && f.cat === 'Ιδιαίτερα' && !f.stu && !f.stuOff && f.desc && LS.hasLessons()) {
      const n = norm(f.desc).trim(); const hit = LS.students().filter((s) => n && (norm(s.full || '').trim() === n || norm(s.name).trim() === n || (n.length > 3 && (norm(s.full || '').startsWith(n) || n.startsWith(norm(s.full || '').trim() || '~')))));
      const act = hit.filter((s) => LS.isActive(s)); const one = act.length === 1 ? act[0] : hit.length === 1 ? hit[0] : null;
      if (one) { f.stu = one.id; if (!parseAmount(f.a)) { const b = LS.balance(one.id); f.a = String(b > 0.005 ? b : LS.priceAt(one).price || '').replace('.', ','); } }
    }
    if (k === 'Έξοδο' && !f.id && !f.tripTouched) { const on = T.tripOn(f.d || today()); f.trip = on ? on.name : ''; f.tripAuto = !!on; }
    const tripPicks = k === 'Έξοδο' ? [...new Set([...(f.trip ? [f.trip] : []), ...T.recentTrips(f.d || today())])] : [];
    const lesPay = k === 'Έσοδο' && f.cat === 'Ιδιαίτερα' && LS.hasLessons() && LS.students().length > 0;     // a lesson payment: only what matters
    if (f.occ) {
      return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1>${esc(f.desc)} <span class="small muted">↻ επαναλαμβανόμενο</span></h1></div>
      <div class="card"><div class="muted small" style="margin-bottom:6px">Αυτή η φορά: ${esc(f.d.split('-').reverse().join('/'))}</div>
        <label class="f"><span>Ποσό</span><input class="amount" name="a" inputmode="decimal" value="${esc(f.a)}">${calcHtml()}</label>
        <div class="grid2"><label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(f.d)}"></label>
        <label class="f"><span>Σημείωση</span><input name="note" value="${esc(f.note || '')}"></label></div>
        ${(() => { const m0 = autoPm(f); if (!m0) return '';
          const ms = [-2, -1, 0, 1, 2].map((n) => addMonths(`${m0}-01`, n).slice(0, 7)); if (f.pm && !ms.includes(f.pm)) ms.unshift(f.pm);
          return `<label class="f"><span>Για τον μήνα</span><select name="pm">${ms.map((m) => `<option value="${m}" ${m === f.pm ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}<option value="" ${f.pm ? '' : 'selected'}>Χωρίς μήνα</option></select></label>`; })()}
        <label class="f"><span>${k === 'Έσοδο' ? 'Πήρε' : 'Πλήρωσε'}</span>${seg('payer', people.map((p) => [p, p]), f.payer)}</label>
        ${k === 'Έσοδο' ? `<label class="f"><span>Για ποιον</span>${seg('for', [['', f.payer || me], ['Κοινό', AB], [KID, KID]], f.for || '', 'fit')}</label>` : forHtml(f, seg)}
        <a class="btn ghost sm" href="#/rec/${esc(f.sp)}/${esc(f.rec)}" style="width:100%;margin-top:4px;color:var(--brand);text-decoration:none">⚙️ Κατηγορία, συχνότητα και άλλα ›</a></div>
      <button class="btn primary" style="width:100%" data-save>Αποθήκευση</button>
      ${f.skipped ? '<button class="btn" style="width:100%;margin-top:8px" data-skip>Επαναφορά (έγινε κανονικά)</button>' : ''}
      <button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-odel>Διαγραφή</button>
      ${metaTxt(f.meta)}
      <button class="btn ghost" style="width:100%;margin-top:4px" data-cancel>Άκυρο</button>`;
    }
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow">${f.id ? 'Επεξεργασία' : { Έξοδο: '− Νέο έξοδο', Έσοδο: '+ Νέο έσοδο', Μεταφορά: '⇄ Νέα μεταφορά' }[k] || 'Νέα κίνηση'}</h1>${f.id || f.showKind ? '' : '<button class="btn sm ghost" data-showkind>αλλαγή είδους</button>'}</div>
    ${f.id || !f.showKind ? '' : seg('kind', [['Έξοδο', 'Έξοδο'], ['Έσοδο', 'Έσοδο'], ['Μεταφορά', 'Μεταφορά']], k, kk)}
    ${!f.id && k === 'Έξοδο' ? `<div class="grid2" style="margin-top:8px"><label class="btn" style="display:block;text-align:center" data-scanlbl>📷 Φωτογραφία απόδειξης<input type="file" accept="image/*" capture="environment" data-scan hidden></label><label class="btn" style="display:block;text-align:center">📄 PDF απόδειξης<input type="file" accept="application/pdf,.pdf" data-scan hidden></label></div>
      ${f.scanned ? `<div class="note small" style="margin-top:6px">📷 Από την απόδειξη: ${esc(f.scanned)} — έλεγξε ποσό, ημερομηνία και περιγραφή πριν την καταχώριση. <a href="#" data-scaninfo>Τι διάβασε ›</a>${f.scanInfo?.qr && f.scanInfo.via !== 'qr' ? `<br>Δεν βγήκε σωστά; <a href="${esc(f.scanInfo.qr)}" target="_blank" rel="noopener">🔗 Άνοιξε τη σελίδα της απόδειξης</a> → Αποθήκευση → PDF, και μετά πάτα «📄 PDF απόδειξης».` : ''}</div>` : ''}` : ''}
    ${f.id ? refundBox(f.sp, f.id) : ''}
    <div class="card" style="margin-top:10px">
      <input class="amount" name="a" inputmode="decimal" placeholder="€" value="${esc(f.a)}" autocomplete="off">
      ${calcHtml()}
      <div class="grid2" style="margin-top:10px">
        <label class="f"><span>Ημερομηνία</span><input type="date" name="d" value="${esc(f.d)}"></label>
        ${k === 'Μεταφορά' ? '<div></div>' : `<label class="f"><span>Κατηγορία</span><select name="cat"><option value="" disabled hidden ${f.cat ? '' : 'selected'}>Διάλεξε…</option>${cats.map((c) => `<option ${c === f.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`}
      </div>
      ${k === 'Έσοδο' && f.cat === 'Ιδιαίτερα' && LS.hasLessons() && LS.students().length ? `<label class="f"><span>Μαθητής</span>
        <div class="chips" data-stu>${LS.students().filter((s) => (f.id && f.stu && !f.chStu ? s.id === f.stu : f.allStu || LS.isActive(s) || s.id === f.stu)).map((s) => `<button type="button" class="chip ${s.id === f.stu ? 'on' : ''}" data-id="${esc(s.id)}">${esc(stuLabel(s))}</button>`).join('')}
        ${f.id && f.stu && !f.chStu ? '<button type="button" class="chip" data-chstu>Άλλος μαθητής…</button>' : f.allStu ? '' : '<button type="button" class="chip" data-allstu title="μαθητές που σταμάτησαν — για παλιά χρέη">+ ανενεργοί</button>'}</div></label>` : ''}
      ${k === 'Έσοδο' && (f.cat === 'Μισθός' || f.cat === 'Ιδιαίτερα') ? (() => {
        const base = f.d || today(); const auto = monthFromText(`${f.desc} ${f.note || ''}`, base); const sel = f.mm || auto || base.slice(0, 7);
        const opts = [-3, -2, -1, 0, 1].map((n) => addMonths(`${base.slice(0, 7)}-01`, n).slice(0, 7));
        if (!opts.includes(sel)) opts.unshift(sel);
        return `<label class="f"><span>Αφορά μήνα</span><select name="mm">${opts.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</option>`).join('')}</select></label>
          ${f.cat === 'Μισθός' ? `<label class="row small" style="margin:-2px 2px 10px"><input type="checkbox" name="extra" style="width:auto" ${f.extra ? 'checked' : ''}> Έκτακτο (αναδρομικά, δώρο κ.λπ.) — μετράει επιπλέον του μισθού</label>` : ''}`;
      })() : ''}
      ${lesPay && f.stu ? '' : `<label class="f"><span>Περιγραφή</span><span class="ac"><input name="desc" value="${esc(f.desc)}" autocomplete="off"><span class="ac-list" data-ac hidden></span></span></label>`}
      ${isBldF(f) ? bldHtml(f) : ''}
      ${k === 'Μεταφορά' ? `
        <label class="f"><span>Έδωσε</span>${seg('payer', [...people, KID].map((p) => [p, p]), f.payer)}</label>
        <label class="f"><span>Πήρε</span>${seg('for', [...people, KID].map((p) => [p, p]), f.for)}</label>`
      : lesPay ? (f.stu ? `<label class="f"><span>📌 Για την επόμενη φορά</span><input name="nimp" value="${esc(f.nimp || '')}"></label>
        <label class="f"><span>📝 Σημείωση</span><input name="nnote" value="${esc(f.nnote || '')}"></label>` : '')
      : `${k === 'Έσοδο' && (!f.id || f.payer === me) ? '' : `<label class="f"><span>${k === 'Έσοδο' ? 'Πήρε' : 'Πλήρωσε'}</span>${seg('payer', (k === 'Έξοδο' ? [...people, 'Και οι 2'] : people).map((p) => [p, p]), f.payer)}</label>`}
        ${(() => { if (k !== 'Έξοδο' || f.occ) return ''; if (!f.cred && !norm(`${f.desc || ''} ${f.cat || ''}`).includes('κοινοχρηστ')) return ''; const cl = P.bldCredits(f.id, f.cred); if (!cl.length) return '';
          return `<label class="f"><span>💳 Πληρωμή από πιστωτικό</span>${seg('cred', [['', 'Όχι'], ...cl.map((c) => [c.id, `${c.name} · ${eur(c.avail)}`])], f.cred || '')}</label>`; })()}
        ${(() => { if (k !== 'Έξοδο' || f.occ || f.payer !== me) return ''; const cp = P.cardPeople(); if (!cp.length && !f.via) return '';
          return `<div style="margin:-2px 2px 10px">${cp.map((p) => `<label class="row small" style="margin:4px 0"><input type="checkbox" data-via="${esc(p.id)}" style="width:auto" ${f.via === p.id ? 'checked' : ''}> 💳 Με την κάρτα ${esc(genOf(p.name))}</label>`).join('')}</div>`; })()}
        ${k === 'Έξοδο' && f.payer === 'Και οι 2' ? `<div class="grid2"><label class="f"><span>Έδωσε ${oN(PA)} (€)</span><input name="both" inputmode="decimal" value="${esc(f.both)}"></label>
          <label class="f"><span>Έδωσε ${oN(PB)} (€)</span><input name="bothX" inputmode="decimal" value="${esc(f.bothX ?? '')}"></label></div>` : ''}
        ${k === 'Έσοδο' ? `<label class="f"><span>Για ποιον</span>${seg('for', [['', f.payer || me], ['Κοινό', AB], [KID, KID]], f.for || '', 'fit')}</label>${f.for === KID ? `<div class="small muted" style="margin:-6px 2px 10px">👶 Μπαίνει στα λεφτά ${tou(KID)}</div>` : f.for === 'Κοινό' ? `<div class="burden muted" data-incsplit>${parseAmount(f.a) ? `Μοιράζεται: ${PA} <b>${eur(parseAmount(f.a) / 2)}</b> · ${PB} <b>${eur(parseAmount(f.a) / 2)}</b>` : ''}</div>` : ''}` : forHtml(f, seg)}
        ${k === 'Έξοδο' && f.for === PB && !f.withOth ? `<label class="row small" style="margin:-4px 2px 10px"><input type="checkbox" name="ofc" style="width:auto" ${f.ofc ? 'checked' : ''}> 🏢 Έξοδο του γραφείου ${tou(PB)} (μετράει στο γραφείο, όχι στα προσωπικά της)</label>
          ${f.ofc ? `<div class="note" style="margin:-4px 0 10px">
            ${f.payer !== PB && f.payer !== 'Και οι 2' ? `<label class="row small" style="margin:0 0 6px"><input type="checkbox" name="ooff" style="width:auto" ${(f.ooff ?? !f.id) ? 'checked' : ''}> <span>Το χρωστάει το γραφείο ${f.payer === PA ? ston(PA) : 'σε ' + esc(f.payer)} (όχι ${oN(PB)})</span></label>` : ''}
            <label class="row small" style="margin:0"><input type="checkbox" name="inv" style="width:auto" ${f.inv ? 'checked' : ''}> <span>📑 Κόπηκε τιμολόγιο στο ΑΦΜ του γραφείου</span></label>
            ${f.inv ? `<label class="f" style="margin:6px 0 0"><span>Ο ΦΠΑ που γράφει το τιμολόγιο, σε €</span><input name="ivat" inputmode="decimal" value="${esc(f.ivat ?? '')}"></label><div class="small muted" style="margin-top:4px">Αν το αφήσεις κενό, μετράει ΦΠΑ 24% μέσα στο ποσό (= ${String(Math.round(((parseAmount(f.a) || 0) - (parseAmount(f.a) || 0) / 1.24) * 100) / 100).replace('.', ',')} €). Γράψε ποσό μόνο αν το τιμολόγιο έχει άλλο ΦΠΑ.</div>` : ''}</div>` : ''}` : ''}
        ${k === 'Έξοδο' ? `<div class="burden muted" data-burden>${burdenHtml(f)}</div>` : ''}`}
      ${k === 'Έξοδο' && isMed(f.cat) && !f.occ ? hvHtml(f) : ''}
      ${k === 'Έξοδο' ? choreHtml(f) : ''}
      ${k === 'Έξοδο' && f.trip && f.tripAuto && !f.tripTouched ? `<div class="note trip-on" style="margin-bottom:10px"><span class="grow">✈️ Μπαίνει στο ταξίδι <b>${esc(f.trip)}</b> (είσαι σε ταξίδι αυτές τις μέρες)</span><button type="button" class="btn sm" data-notrip>Όχι</button></div>` : ''}
      ${k === 'Έξοδο' && K.cars().length && (K.isFuelText(f.desc) || f.cat === 'Αυτοκίνητο' || (f.cat === 'Δίτροχα' && K.cars().some(K.twoWheel)) || f.car) ? (() => {
        const fuel = K.isFuelText(f.desc) && f.cat !== 'Αυτοκίνητο', service = !fuel && (f.cat === 'Αυτοκίνητο' || f.cat === 'Δίτροχα');
        if (!f.carTouched && !f.id) f.car = K.carFromText(f.desc, f.cat) || null;
        // ασφάλεια, ΚΤΕΟ, τέλη: χωρίς km και «τι έκαναν» · σέρβις: km και «τι έκαναν» εδώ μόνο αν έχουν κάτι, αλλιώς στα «Περισσότερα»
        const svcHere = svcMain(f);
        const cc = f.car && K.car(f.car);
        if (cc && !f.pickCar) return `<div class="row small" style="margin:-2px 2px 10px;gap:8px"><span class="grow">${K.icon(cc)} <b>${esc(cc.name)}</b></span><button type="button" class="btn sm ghost" data-pickcar style="width:auto">Άλλο όχημα</button></div>
          ${fuel && K.isBi(f.car) ? `<label class="f"><span>Τι έβαλες</span>${seg('ft', [['Αέριο', 'Αέριο (CNG)'], ['Βενζίνη', 'Βενζίνη']], ftOf(f))}</label>` : ''}
          ${fuel ? `<div class="grid2"><label class="f"><span>Χιλιόμετρα κοντέρ (προαιρετικά)</span><input name="km" inputmode="numeric" value="${esc(f.km ?? '')}" placeholder="${K.lastKm(f.car) ? 'από ' + Math.round(K.lastKm(f.car)).toLocaleString('el-GR') : ''}"></label>
            <label class="f"><span>${ftOf(f) === 'Αέριο' ? 'Κιλά' : 'Λίτρα'} (προαιρετικά)</span><input name="q" inputmode="decimal" value="${esc(f.q ?? '')}"></label></div>` : ''}
          ${svcHere ? svcFields(f) : ''}`;
        return `<div class="note" style="margin-bottom:10px"><label class="f"><span>${fuel ? '⛽ Καύσιμα για' : '🔧 Ποιο όχημα'}</span><div class="chips" data-car>${K.cars().filter((c) => (!c.sold || c.id === f.car) && (f.cat === 'Δίτροχα' ? K.twoWheel(c) : f.cat === 'Αυτοκίνητο' ? !K.twoWheel(c) : !K.light(c)) || c.id === f.car).map((c) => `<button type="button" class="chip ${c.id === f.car ? 'on' : ''}" data-id="${esc(c.id)}">${K.icon(c)} ${esc(c.name)}</button>`).join('')}
          ${service ? '' : `<button type="button" class="chip ${f.car ? '' : 'on'}" data-id="">Κανένα</button>`}</div></label>
          ${fuel && f.car && K.isBi(f.car) ? `<label class="f"><span>Τι έβαλες</span>${seg('ft', [['Αέριο', 'Αέριο (CNG)'], ['Βενζίνη', 'Βενζίνη']], ftOf(f))}</label>` : ''}
          ${fuel && f.car ? `<div class="grid2"><label class="f"><span>Χιλιόμετρα κοντέρ (προαιρετικά)</span><input name="km" inputmode="numeric" value="${esc(f.km ?? '')}" placeholder="${K.lastKm(f.car) ? 'από ' + Math.round(K.lastKm(f.car)).toLocaleString('el-GR') : ''}"></label>
            <label class="f"><span>${ftOf(f) === 'Αέριο' ? 'Κιλά' : 'Λίτρα'} (προαιρετικά)</span><input name="q" inputmode="decimal" value="${esc(f.q ?? '')}"></label></div>` : ''}
          ${svcHere ? svcFields(f) : ''}</div>`;
      })() : ''}
      ${k === 'Έξοδο' && (f.bill || billType(f.desc)) && !isBld(f.bill || billType(f.desc)) ? `<div class="note" style="margin-bottom:10px"><div class="row small" style="font-weight:600;margin-bottom:6px"><span class="grow">📄 Λογαριασμός (προαιρετικά)</span>${f.id ? `<a href="#/bills/${encodeURIComponent(f.bill || billType(f.desc))}?all" style="color:var(--brand);text-decoration:none;font-weight:600">Καρτέλα ›</a>` : ''}</div>
        <div class="${hasCons(f) ? 'grid3' : 'grid2'}"><label class="f"><span>Είδος</span><input name="bill" value="${esc(f.bill || billType(f.desc))}"></label>
        <label class="f"><span>Περίοδος</span><input name="period" value="${esc(f.period || '')}"></label>
        ${hasCons(f) ? `<label class="f"><span>${({ 'Ρεύμα': 'kWh', 'Νερό': 'm³', 'Θέρμανση': 'Μονάδες' })[f.bill || billType(f.desc)] || 'Κατανάλωση'}</span><input name="cons" inputmode="decimal" value="${esc(f.cons ?? '')}"></label>` : ''}</div></div>` : ''}
      ${!f.id && k !== 'Μεταφορά' && !lesPay ? (() => {
        const n = norm(f.desc).trim(); const t0 = f.d || today();
        const defs = n ? store.records('rec').filter((r) => norm(r.name).trim() === n) : [];
        const occ = defs.length ? recurringMovements(addMonths(t0, 2)).find((m) => defs.some((x) => x.id === m.rec) && Math.abs((new Date(m.d) - new Date(t0)) / 864e5) <= 20) : null;
        const def = occ ? defs.find((x) => x.id === occ.rec) : null;
        if (occ) return `<div class="note" style="margin-bottom:10px">↻ Το «${esc(def.name)}» είναι επαναλαμβανόμενο και μπαίνει μόνο του (${esc(occ.d.split('-').reverse().join('/'))}, ${eur(occ.a)}). Για νέο ποσό <a href="#/edit/${esc(def._sp)}/${esc(occ.id)}">πάτα εδώ</a> και διάλεξε «Από εδώ και πέρα» — αλλιώς θα μετρηθεί δύο φορές.</div>`;
        return `<label class="row small" style="margin:0 2px 10px;flex-wrap:wrap"><input type="checkbox" name="rep" style="width:auto" ${f.rep ? 'checked' : ''}> ↻ Επαναλαμβάνεται
          ${FQ.freqHtml('repf', { fq: f.repf || 'm1', cn: f.repfn, cu: f.repfu }, 'width:auto;padding:6px 8px;font-size:14px;margin-left:6px')}</label>
          ${k === 'Έξοδο' ? `<div class="row small" data-instrow style="margin:0 2px 10px;gap:6px;flex-wrap:wrap;${(parseAmount(f.a) || 0) >= 100 ? '' : 'display:none'}">
            <label class="row" style="gap:6px"><input type="checkbox" name="inst" style="width:auto" ${f.inst ? 'checked' : ''}> 💳 Σε δόσεις</label>
            <select name="instn" style="width:auto;padding:6px 8px;font-size:14px">${[2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => `<option value="${n}" ${String(f.instn || 12) === String(n) ? 'selected' : ''}>${n} δόσεις</option>`).join('')}</select>
            <span class="muted" data-instinfo></span></div>` : ''}`;
      })() : ''}
      ${f.id && f.inst && f.inst.n ? `<div class="note" style="margin-bottom:10px">💳 Δόση ${f.inst.i}/${f.inst.n} · σύνολο ${eur(f.inst.total)}
        <button type="button" class="btn sm ghost red" data-instdel style="margin-left:6px">Διαγραφή όλων των δόσεων</button></div>` : ''}
      ${lesPay ? '' : `<details class="more" ${f.trip || f.share || (f.oth && f.oth.length) || f.moreOpen || (f.note && !svcMain(f)) ? 'open' : ''}><summary>Περισσότερα ▾</summary>
        ${k === 'Έξοδο' && (f.for === 'Κοινό' || parseAmount(f.share) != null) ? `<label class="f"><span>Κοινό, όχι μισό-μισό: πόσα είναι ${me === PA ? tou(PA) : tou(PB)};</span><input name="share" inputmode="decimal" value="${esc(f.share)}">
            <div class="small muted" style="margin:4px 2px 0">Π.χ. έξοδο 50 €, τα 10 € είναι ${me === PA ? tou(PA) : tou(PB)}: γράψε 10. Τα άλλα 40 € είναι ${me === PA ? tou(PB) : tou(PA)}.</div></label>` : ''}
        ${k === 'Έξοδο' && svcMore(f) ? svcFields(f) : k === 'Έξοδο' && svcMain(f) ? '' : `<label class="f"><span>Σημείωση</span><textarea name="note" rows="2">${esc(f.note || '')}</textarea></label>`}
        ${k === 'Έξοδο' ? chorePick(f) : ''}
        ${k === 'Έξοδο' && !(f.trip || T.tripOn(f.d || today()) || f.showTrip) ? '<button type="button" class="btn sm ghost" data-showtrip style="margin-bottom:8px">✈️ Σε ταξίδι…</button>' : ''}
        ${k === 'Έξοδο' && (f.trip || T.tripOn(f.d || today()) || f.showTrip) ? `<label class="f"><span>✈️ Ταξίδι</span>
          ${tripPicks.length ? `<div class="chips" data-trips style="margin-bottom:6px">${tripPicks.map((t) => `<button type="button" class="chip ${t === f.trip ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}${f.trip ? '<button type="button" class="chip" data-t="">Κανένα</button>' : ''}</div>` : ''}
          <div class="row"><input name="trip" list="trips" value="${esc(f.trip)}" autocomplete="off" class="grow"><button type="button" class="btn sm" data-newtrip>+ Νέο</button></div></label>
          <datalist id="trips">${trips.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>` : ''}
        ${!f.id && target !== 'shared' ? `<label class="row small"><input type="checkbox" name="toShared" style="width:auto" ${f.toShared ? 'checked' : ''}> Να μπει στο Κοινό (να το βλέπει και ${oN(PB)})</label>` : ''}
      </details>
`}
    </div>
    ${k === 'Έξοδο' && f.gws ? `<label class="row small" style="margin:0 2px 12px;gap:8px"><input type="checkbox" name="gwL" style="width:auto" ${f.gwL ? 'checked' : ''}> <span class="grow" style="overflow-wrap:anywhere">${f.id ? 'Να το θυμάται έτσι' : 'Από εδώ και πέρα να μπαίνει μόνο του'} για «${esc(f.gws)}»</span></label>` : ''}
    <button class="btn primary" style="width:100%" data-save>${f.id ? 'Αποθήκευση' : 'Καταχώριση'}</button>
    ${f.id ? `${refundBtn(f.sp, f.id)}<button class="btn" style="width:100%;margin-top:8px;color:var(--red)" data-del>Διαγραφή</button>
      ${metaTxt(f.meta)}` : `<button class="btn" style="width:100%;margin-top:8px" data-saveadd>Καταχώριση και νέα</button>`}
    <button class="btn ghost" style="width:100%;margin-top:8px" data-cancel>Άκυρο</button>`;
  },
  mount(root, [a, b], ui) {
    if (!f || !root.querySelector('[data-save]')) return;               // redirected (e.g. Β: income → Γραφείο)
    onRoot?.abort(); onRoot = new AbortController(); const { signal } = onRoot;
    const read = () => {
      root.querySelectorAll('input[name],select[name],textarea[name]').forEach((el) => { if (el.name === 'othp' || el.name === 'otha') return; f[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      if (root.querySelector('[data-othrow]')) f.oth = rowsOth(root);
    };
    if (f.id && !f.occ) bindRefundForm(root, ui, f.sp, f.id, (rf) => { if (!f) return; read(); f.rf = rf; ui.render(); });
    bindOth(root, f, read, () => ui.render());
    root.querySelector('[data-back]')?.addEventListener('click', () => { f = null; ui.back(); });
    // δόσεις: εμφανίζεται από 100 € και πάνω, με «12 × 20,50 €»
    const updInst = () => { const row = root.querySelector('[data-instrow]'); if (!row) return; const a = parseAmount(root.querySelector('[name=a]')?.value) || 0; row.style.display = a >= 100 ? '' : 'none';
      const n = Number(root.querySelector('[name=instn]')?.value || 12); const info = row.querySelector('[data-instinfo]'); if (info) info.textContent = a >= 100 ? `${n} × ${eur(Math.floor(a * 100 / n) / 100)}` : ''; };
    root.addEventListener('input', updInst, { signal }); root.addEventListener('change', updInst, { signal }); root.addEventListener('click', () => setTimeout(updInst, 0), { signal }); updInst();
    root.querySelector('[data-instdel]')?.addEventListener('click', async () => {
      const g = f.inst.g; const all = store.records('tx').filter((r) => r.inst && r.inst.g === g);
      if (!(await ui.confirm(`Να διαγραφούν και οι ${all.length} δόσεις (${eur(f.inst.total)});`, 'Διαγραφή', false))) return;
      for (const r of all) await store.del(r._sp, r.id, { quiet: true });
      f = null; ui.toast(`Διαγράφηκαν ${all.length} δόσεις (υπάρχουν στα «Πρόσφατα διαγραμμένα»)`); ui.back();
    });
    root.querySelector('[data-cancel]')?.addEventListener('click', () => { f = null; ui.back(); });
    root.querySelectorAll('[data-via]').forEach((c) => c.addEventListener('change', () => { read(); f.via = c.checked ? c.dataset.via : ''; ui.render(); }));
    root.querySelectorAll('[name=inst],[name=instn]').forEach((c) => c.addEventListener('change', () => { read(); ui.render(); }));
    root.querySelector('[data-showkind]')?.addEventListener('click', () => { read(); f.showKind = 1; ui.render(); });
    root.querySelectorAll('[data-seg]').forEach((sg) => sg.addEventListener('click', (e) => {
      const v = e.target.dataset.val; if (v === undefined) return; read();
      const name = sg.dataset.seg;
      if (name === 'kind' && v === 'Έσοδο' && O.hasOffice()) { f = null; ui.go('#/office/in/new'); return; }      // Β: income = a client payment (Γραφείο)
      if (name === 'kind') { const kk = KEY[v]; const keep = { a: f.a, d: f.d, desc: f.desc }; f = { ...blank(kk), ...keep, kindKey: kk }; history.replaceState(null, '', `#/add/${kk}`); }
      else if (name === 'forx') {
        forPick(f, v, store.state.user);
        f.touched.for = 1;
      } else {
        // Μεταφορά: αλλάζει το «Έδωσε» → αλλάζει μαζί και το «Πήρε» (Α ↔ Β· από το παιδί: μένει όποιος έπαιρνε, αλλιώς εγώ)
        if (name === 'payer' && f.kind === 'Μεταφορά' && v !== f.payer) { f.for = v === PA ? PB : v === PB ? PA : f.for === KID ? store.state.user : f.for; f.touched.for = 1; }
        // … και αντίστροφα από το «Πήρε». Το παιδί στο «Έδωσε» μένει (ανάληψη: πρώτα από πού, μετά ποιος)
        if (name === 'for' && f.kind === 'Μεταφορά' && v !== f.for && (f.payer !== KID || v === KID)) { f.payer = v === PA ? PB : v === PB ? PA : f.payer === KID ? store.state.user : f.payer; f.touched.payer = 1; }
        f[name] = v; f.touched[name] = 1;
      }
      ui.render();
    }));
    root.querySelector('[data-hvon]')?.addEventListener('click', () => { read(); f.hvOn = 1; ui.render(); setTimeout(() => root.querySelector('[name=hvT]')?.focus(), 30); });
    root.querySelector('[name=hvT]')?.addEventListener('input', (e) => { f.hvT = e.target.value; const h = root.querySelector('[data-hvrx]'); if (h) h.innerHTML = hvHint(parseRx(f.hvT).length, H.firstName(H.profile(f.hvC)) || ''); });
    root.querySelector('[data-hvgo]')?.addEventListener('click', () => { const hl = hlogOf(f.hv); if (hl) H.setCur(H.childOf(hl)); });
    const desc = root.querySelector('[name=desc]');
    bindAc(root, desc, f.kind);
    // η περιγραφή ξαναχτίζει τη φόρμα όταν φεύγεις από αυτήν: κράτα το πεδίο που πάτησες (αλλιώς χάνεται ό,τι γράφεις εκεί)
    let nextField = null;
    root.addEventListener('pointerdown', (e) => { nextField = e.target.closest?.('input[name],textarea[name],select[name]')?.name || null; }, { capture: true, signal });
    const rerender = () => { const n = nextField; nextField = null; ui.render(); if (n && n !== 'desc') setTimeout(() => { const el = document.querySelector(`[name="${n}"]`); if (el && document.activeElement !== el) { el.focus(); if (el.setSelectionRange && el.type !== 'number') { const L = el.value.length; try { el.setSelectionRange(L, L); } catch { /* */ } } } }, 0); };
    desc?.addEventListener('change', () => {
      read();
      if (f.kind === 'Έσοδο' && f.cat === 'Ιδιαίτερα' && !f.stu && LS.hasLessons()) {
        const n = norm(f.desc).trim(); const hit = LS.students().filter((s) => n && (norm(s.full) === n || norm(s.name) === n || (norm(s.full || '').startsWith(n) && n.length > 3)));
        const act = hit.filter((s) => LS.isActive(s)); const one = act.length === 1 ? act[0] : hit.length === 1 ? hit[0] : null;
        if (one) { f.stu = one.id; f.desc = one.full || one.name; if (!parseAmount(f.a)) { const b = LS.balance(one.id); f.a = String(b > 0.005 ? b : LS.priceAt(one).price || '').replace('.', ','); } rerender(); return; }
      }
      const m = memory().get(norm(f.desc)) || store.records('rec').find((x) => norm(x.name).trim() === norm(f.desc).trim() && x.kind === f.kind);
      if (!m) { if (!f.id) f.bill = billType(f.desc) || ''; rerender(); return; }
      if (!f.touched.cat && m.kind === f.kind && m.cat) f.cat = m.cat;
      if (!f.touched.for && m.kind === f.kind) f.for = m.for ?? f.for;
      if (!f.touched.for && m.kind === f.kind && f.kind === 'Έξοδο' && m.oth && m.oth.length) { f.oth = m.oth.map((o) => ({ ...o })); f.withOth = 1; }
      if (!f.bill || (!f.id && isBld(f.bill))) f.bill = billType(f.desc);
      rerender(); if (!parseAmount(f.a)) root.querySelector('[name=a]')?.focus();     // στο ποσό μόνο αν λείπει
    });
    root.querySelector('[name=cat]')?.addEventListener('change', () => { f.touched.cat = 1; read(); ui.render(); });
    root.querySelector('[data-pickcar]')?.addEventListener('click', () => { read(); f.pickCar = 1; ui.render(); });
    root.querySelector('[data-car]')?.addEventListener('click', (e) => {
      if (e.target.dataset.id === undefined) return; read(); f.car = e.target.dataset.id || null; f.carTouched = 1; ui.render();
    });
    root.querySelector('[data-stu]')?.addEventListener('click', (e) => {
      if (e.target.dataset.chstu !== undefined) { read(); f.chStu = 1; ui.render(); return; }
      if (e.target.dataset.allstu !== undefined) { read(); f.allStu = 1; ui.render(); return; }
      if (e.target.dataset.id === undefined) return; read();
      f.stu = e.target.dataset.id === f.stu ? null : e.target.dataset.id || null; f.stuOff = !f.stu;     // tap again = not for a student
      if (f.stu) { const st = LS.student(f.stu); f.desc = st.full || st.name; if (!parseAmount(f.a)) { const b = LS.balance(f.stu); f.a = String(b > 0.005 ? b : LS.priceAt(st).price || '').replace('.', ','); } }
      ui.render();
    });
    root.querySelector('[name=toShared]')?.addEventListener('change', () => { read(); ui.render(); });
    ['ofc', 'inv'].forEach((n) => root.querySelector(`[name=${n}]`)?.addEventListener('change', () => { read(); ui.render(); }));
    const bA = root.querySelector('[name=both]'), bX = root.querySelector('[name=bothX]'), aI = root.querySelector('[name=a]');
    const fill = (src, dst) => { const t = parseAmount(aI.value), v = parseAmount(src.value); if (t != null && v != null) dst.value = String(Math.round((t - v) * 100) / 100).replace('.', ','); };
    bA?.addEventListener('input', () => fill(bA, bX)); bX?.addEventListener('input', () => fill(bX, bA));
    ['m0', 'm1', 'heat'].forEach((n) => root.querySelector(`[name=${n}]`)?.addEventListener('input', () => { read(); const b = root.querySelector('[data-bldinfo]'); if (b) b.innerHTML = bldInfo(f); }));
    root.querySelector('[name=mm]')?.addEventListener('change', () => { read(); f.mmTouched = 1; });
    root.querySelector('[name=desc]')?.addEventListener('blur', () => { if ((f.cat !== 'Μισθός' && f.cat !== 'Ιδιαίτερα') || f.mmTouched) return; read(); const m = monthFromText(`${f.desc} ${f.note || ''}`, f.d); if (m && m !== f.mm) { f.mm = m; ui.render(); } });
    // νέα κίνηση: έτοιμη για το ποσό, με το πληκτρολόγιο ανοιχτό. Μόνο στο άνοιγμα: όταν η φόρμα ξαναχτίζεται αργότερα, μένεις στο πεδίο που πάτησες
    f._open ??= Date.now();
    if (!f.id && !f.a && Date.now() - f._open < 1500) setTimeout(() => type(root.querySelector('[name=a]')), 50);
    root.querySelector('[data-freq]')?.addEventListener('change', () => { read(); f.rep = true; ui.render(); });
    const upBurden = () => {
      const ib = root.querySelector('[data-incsplit]'); if (ib) { read(); const a = parseAmount(f.a) || 0; ib.innerHTML = !a ? '' : `Μοιράζεται: ${PA} <b>${eur(a / 2)}</b> · ${PB} <b>${eur(a / 2)}</b>`; }
      const b = root.querySelector('[data-burden]'); if (!b) return; read(); b.innerHTML = burdenHtml(f);
    };
    bindCalc(root, aI, upBurden);
    root.addEventListener('input', (e) => { if (['a', 'share', 'both', 'bothX', 'otha'].includes(e.target.name)) upBurden(); }, { signal });
    root.addEventListener('change', (e) => { if (e.target.name === 'othp') upBurden(); }, { signal });
    root.querySelector('[name=d]')?.addEventListener('change', () => { read(); if (f.kind === 'Έξοδο') ui.render(); });
    root.querySelector('[data-chon]')?.addEventListener('change', (e) => { f.chOn = { id: e.target.dataset.chon, v: e.target.checked }; });
    root.querySelector('[data-chpick]')?.addEventListener('change', (e) => { read(); f.chPick = e.target.value || null; f.chOn = null; f.moreOpen = 1; ui.render(); });
    root.querySelector('[data-scaninfo]')?.addEventListener('click', (e) => { e.preventDefault(); const i = f.scanInfo || {};
      choiceSheet(`<div class="mid">Τι διάβασε η σάρωση</div><div class="small" style="margin:8px 0">QR: ${i.qr ? `<span style="word-break:break-all">${esc(i.qr)}</span>` : 'δεν βρέθηκε'}<br>Πηγή: ${i.via === 'qr' ? 'σελίδα του QR' : 'φωτογραφία'}</div>
        <textarea readonly rows="8" style="width:100%;font-size:12px">${esc(i.text || '')}</textarea>
        <button class="btn" data-copy>Αντιγραφή (για να το στείλεις)</button><button class="btn ghost" data-no>Κλείσιμο</button>`, (el, close) => {
        el.querySelector('[data-no]').onclick = close;
        el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(`QR: ${i.qr || '-'}\n${i.text || ''}`); ui.toast('Αντιγράφηκε ✓'); } catch (_) { ui.toast('Δεν έγινε αντιγραφή'); } };
      }); });
    root.querySelector('[data-showtrip]')?.addEventListener('click', () => { read(); f.showTrip = 1; f.moreOpen = 1; ui.render(); });
    root.querySelectorAll('[data-scan]').forEach((inp) => inp.addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return; const lbl = e.target.closest('label');
      const setL = (t) => { if (lbl?.firstChild) lbl.firstChild.textContent = t; };
      try {
        setL('📷 Διαβάζω την απόδειξη…');
        const cfg = store.records('pref').find((x) => x.id === 'qr') || null;
        const r = await scanReceipt(file, (p) => setL(`📷 Διαβάζω την απόδειξη… ${Math.round(p * 100)}%`), cfg);
        read(); const got = [];
        if (r.a) { f.a = String(r.a).replace('.', ','); got.push(eur(r.a)); }
        if (r.d) { f.d = r.d; got.push(r.d.split('-').reverse().join('/')); }
        if (r.shop && !f.desc) { f.desc = r.shop; got.push(r.shop); }
        if (r.via === 'qr') got.push('από το QR'); if (r.via === 'pdf') got.push('από PDF');
        if (r.fuel && r.q) f.q = String(r.q).replace('.', ',');
        if (r.merchant) f.note = [f.note, r.merchant].filter(Boolean).join('\n');
        f.scanInfo = { qr: r.qr || null, text: (r.text || '').slice(0, 3000), via: r.via || '' };
        if (!got.length) {
          setL(lbl && /PDF/.test(lbl.textContent) ? '📄 PDF απόδειξης' : '📷 Φωτογραφία απόδειξης');
          if (r.qr && /^https?:/.test(r.qr)) { f.scanned = 'τίποτα από τη φωτογραφία'; f.scanInfo = { qr: r.qr, text: (r.text || '').slice(0, 3000), via: r.via || '' }; ui.render(); return; }
          ui.toast('Δεν διάβασα ποσό — δοκίμασε πιο καθαρή φωτογραφία, ίσια και με φως', 4000); return;
        }
        // same shop as before (also «Σκλαβενίτης Α.Ε.» ≈ «σκλαβενίτης») → same category / for whom, as the latest time
        const m = f.desc ? (() => { const mm = memory(); const k = norm(f.desc).trim(); if (mm.get(k)) return mm.get(k); const w = k.split(/\s+/)[0]; if (w.length < 4) return null;
          let best = null; for (const [kk, r] of mm) { const w2 = kk.split(/\s+/)[0]; if (r.kind === 'Έξοδο' && w2.length >= 4 && (w2.startsWith(w) || w.startsWith(w2))) best = r; } return best; })() : null;
        if (r.qr) f.note = [f.note, `QR απόδειξης: ${r.qr}`].filter(Boolean).join('\n');
        if (m && m.kind === f.kind) { if (!f.touched.cat && m.cat) f.cat = m.cat; if (!f.touched.for) f.for = m.for ?? f.for; }
        if (!f.bill) f.bill = billType(f.desc) || '';
        f.scanned = got.join(' · '); f.tripTouched = 0; ui.render();
      } catch (err) { setL(lbl?.firstChild?.textContent && /PDF/.test(lbl.textContent) ? '📄 PDF απόδειξης' : '📷 Φωτογραφία απόδειξης'); ui.toast('Σάρωση: ' + err.message, 4000); }
    }));
    root.querySelector('[data-notrip]')?.addEventListener('click', () => { read(); f.trip = ''; f.tripTouched = 1; f.tripAuto = false; ui.render(); });
    root.querySelector('[data-trips]')?.addEventListener('click', (e) => { const t = e.target.dataset.t; if (t === undefined) return; read(); f.trip = t === f.trip ? '' : t; f.tripTouched = 1; f.moreOpen = 1; ui.render(); });
    root.querySelector('[name=trip]')?.addEventListener('change', () => { read(); f.tripTouched = 1; f.moreOpen = 1; });
    root.querySelector('[data-newtrip]')?.addEventListener('click', () => { read(); tripSheet(ui, null, (name) => { f.trip = name; f.tripTouched = 1; f.moreOpen = 1; ui.render(); }); });

    const save = async (again) => {
      read();
      const amt = parseAmount(f.a);
      if (amt == null || amt < 0) { ui.toast('Γράψε ποσό'); return; }
      if (f.occ) {
        const [rid, d] = f.id.split('@'); const nd = f.d || d;
        const def = store.state.data[f.sp].recs.get(rid); const ov0 = store.state.data[f.sp].recs.get(f.id), ovr = ov0?._x ? null : ov0;      // σβησμένη αλλαγή: σαν να μην υπάρχει
        const was = { a: ovr?.a ?? def.a, payer: ovr?.payer || def.payer, d: ovr?.d || d, note: ovr?.note || '', for: ovr?.for ?? def.for ?? '', oth: ovr?.oth ?? def.oth ?? null };
        const nOth = f.kind === 'Έξοδο' && f.withOth ? readOth(root) : null; const othJ = (x) => JSON.stringify(x && x.length ? x : null);
        const othCh = f.kind === 'Έξοδο' && othJ(nOth) !== othJ(was.oth);
        const m0 = autoPm(f); const pm = !m0 || (f.pm || '-') === m0 ? null : f.pm || '-'; const pmCh = pm !== (ovr?.pm || null);   // μόνο ό,τι διάλεξε με το χέρι γράφεται
        if (Math.abs((was.a || 0) - amt) < 0.001 && was.payer === f.payer && was.d === nd && (was.note || '') === (f.note || '').trim() && (was.for || '') === (f.for || '') && !othCh) { if (pmCh) { await store.put(f.sp, f.id, { type: 'recx', pm }); ui.toast('Αποθηκεύτηκε ✓'); } f = null; ui.back(); return; }
        const onlyThis = async () => { await store.put(f.sp, f.id, { type: 'recx', a: amt, payer: f.payer, for: (f.for || '') !== (def.for || '') ? f.for : null, d: nd !== d ? nd : null, note: f.note?.trim() || null, skip: f.skipped || null, ...(pmCh ? { pm } : {}), ...(othCh ? { oth: othJ(nOth) === othJ(def.oth) ? null : (nOth || []) } : {}) }); f = null; ui.toast('Άλλαξε μόνο αυτή τη φορά ✓'); ui.back(); };
        const ans = await askScope('Αποθήκευση αλλαγής', `${esc(def.name)} · ${dFull(d)}`);
        if (!ans) return;
        if (ans === 'one') return onlyThis();
        const set = { a: amt, payer: f.payer, for: f.for || '', ...(othCh ? { oth: nOth } : {}) };
        // ήδη πληρωμένη (✓): η ημερομηνία είναι της πληρωμής, δεν μετακινεί τις υπόλοιπες φορές, και το ✓ μένει
        const sd = ovr?.ok ? d : nd; let nid = def.id;
        if (ans === 'fwd') nid = await RO.fromHere(def, d, { ...set, start: sd });
        else await RO.all(def, sd !== d && def.start ? { ...set, start: addDays(def.start, Math.round((new Date(sd) - new Date(d)) / 864e5)) } : set);
        const oid = `${nid}@${sd}`, keep = { ...(ovr?.ok ? { ok: 1, d: nd !== sd ? nd : null } : {}), ...(pm ? { pm } : {}) };   // ✓ και μήνας αφορούν μόνο αυτή τη φορά: μένουν
        if (ovr && oid !== f.id) await store.del(f.sp, f.id, { quiet: true });
        if (ovr && oid === f.id) await store.put(f.sp, oid, { type: 'recx', a: null, payer: null, for: null, oth: null, d: null, note: null, skip: null, pm: null, ...keep });
        else if (Object.keys(keep).length) await store.put(f.sp, oid, { type: 'recx', ...keep });
        f = null; ui.toast(ans === 'fwd' ? 'Άλλαξε από εδώ και πέρα ✓' : 'Άλλαξε σε όλες ✓'); ui.back();
        return;
      }
      if (f.kind !== 'Μεταφορά' && !f.cat) { ui.toast('Διάλεξε κατηγορία'); return; }
      if (f.kind === 'Έξοδο' && vehCat(f) && K.cars().length && !K.isFuelText(f.desc) && !f.car) { ui.toast('Διάλεξε όχημα'); return; }
      { const kmv = f.car ? parseAmount(f.km) : null; const pr = kmv ? K.kmProblem(f.car, f.d, kmv, f.id) : ''; if (pr) { ui.toast(pr, 5000); return; } }
      if (f.payer === 'Και οι 2') {
        const al = parseAmount(f.both), ch = parseAmount(f.bothX);
        if (al == null && ch == null) { ui.toast('Γράψε πόσα έδωσε ο καθένας'); return; }
        f.both = String(al ?? Math.round((amt - ch) * 100) / 100);
        if (Number(f.both) < 0 || Number(f.both) > amt + 0.005) { ui.toast('Τα ποσά δεν ταιριάζουν με το σύνολο'); return; }
      } else if (f.kind === 'Έξοδο') f.both = '';
      if (f.kind === 'Έσοδο' && !f.id) f.payer = store.state.user;            // δικό σου έσοδο — δεν περνάς έσοδο του άλλου
      if (f.kind === 'Μεταφορά' && f.payer === f.for) { ui.toast('«Έδωσε» και «Πήρε» δεν μπορεί να είναι ίδιοι'); return; }
      const bld = isBldF(f) ? bldMeter(f) : null;
      if (bld && (bld.u < 0 || (bld.m0 != null && bld.m1 == null))) { ui.toast(bld.m1 == null ? 'Γράψε και τις μονάδες «μετά»' : 'Οι μονάδες «μετά» είναι λιγότερες από τις «πριν»', 4000); return; }
      if (f._saving) return;                     // διπλό πάτημα
      if (!f.id) {                               // υπάρχει ήδη ίδια κίνηση την ίδια μέρα;
        const dup = DUP.sameDay({ kind: f.kind, a: amt, desc: f.desc, cat: f.cat, d: f.d });
        if (dup && !(await ui.confirm(`Έχεις ήδη περάσει <b>${esc(dup.desc || dup.cat || '')}</b> ${eur(dup.a)} ${dup.d === today() ? 'σήμερα' : `στις ${dFull(dup.d)}`}.<br>Σίγουρα να μπει ξανά;`, 'Ναι, να μπει', false))) return;
      }
      if (!f.id && f.kind !== 'Μεταφορά') { const w = amountWarning(f, amt); if (w && !(await ui.confirm(w, `Ναι, ${eur(amt)}`, false))) return; }
      f._saving = 1; setTimeout(() => { if (f) f._saving = 0; }, 1500);
      const rec = { type: 'tx', d: f.d, a: amt, desc: f.desc.trim(), cat: f.kind === 'Μεταφορά' ? 'Μεταφορά μεταξύ μας' : f.cat, kind: f.kind,
        payer: f.payer, for: f.for, both: parseAmount(f.both), share: aShare(f.share, amt), trip: f.trip || null, note: f.note || null,
        bill: f.bill || billType(f.desc) || null, period: f.period || (bld ? bldPeriod(f.d, f.id) : null), cons: bld ? bld.u : parseAmount(f.cons), heat: bld ? parseAmount(cm2(f.heat)) : null, fix: bld ? parseAmount(cm2(f.fix)) : null, ...(bld ? { m0: bld.m0, m1: bld.m1 } : {}),
        stu: f.kind === 'Έσοδο' && f.cat === 'Ιδιαίτερα' ? f.stu || null : null, md: null, ...(f.id && f.inst && typeof f.inst === 'object' ? { inst: f.inst } : {}),
        extra: f.kind === 'Έσοδο' && f.cat === 'Μισθός' && (f.extra === true || f.extra === 'on') ? true : null,
        car: f.kind === 'Έξοδο' && f.car && (K.isFuelText(f.desc) || vehCat(f)) ? f.car : null,
        km: f.car && (K.isFuelText(f.desc) || vehCat(f)) ? parseAmount(f.km) : null, q: f.car && K.isFuelText(f.desc) ? parseAmount(f.q, true) : null,
        ft: f.car && f.cat !== 'Αυτοκίνητο' && K.isFuelText(f.desc) ? ftOf(f) : null,
        oth: f.kind === 'Έξοδο' && f.withOth ? readOth(root) : null,
        ofc: f.kind === 'Έξοδο' && f.for === PB && (f.ofc === true || f.ofc === 'on') ? 1 : null };
      rec.ooff = rec.ofc && f.payer !== PB && f.payer !== 'Και οι 2' && (f.ooff ?? !f.id) ? 1 : null;
      rec.via = rec.kind === 'Έξοδο' && f.via && rec.payer === store.state.user ? f.via : null;
      if (rec.kind === 'Έξοδο' && f.cred) { const c = P.credits(f.id, f.cred).find((z) => z.id === f.cred); rec.cred = f.cred; rec.credA = c ? Math.round(Math.min(amt, Math.max(0, c.avail)) * 100) / 100 : null; } else { rec.cred = null; rec.credA = null; }
      rec.inv = rec.ofc && f.inv ? 1 : null; rec.ivat = rec.inv ? parseAmount(String(f.ivat ?? '')) : null;
      if (f.kind === 'Έσοδο' && (f.cat === 'Μισθός' || f.cat === 'Ιδιαίτερα')) {
        const mm = f.mm || monthFromText(`${f.desc} ${f.note || ''}`, f.d) || f.d.slice(0, 7); const dm = f.d.slice(0, 7);
        rec.md = mm < dm ? eomOf(mm) : mm > dm ? `${mm}-01` : null;
        if (!rec.desc && f.cat === 'Μισθός') rec.desc = `Μισθός ${MONTHS_GEN[Number(mm.slice(5)) - 1]}`;
      }
      if (f.id && f.rf) Object.assign(rec, rec.kind !== 'Έξοδο' ? { rf: null } : RF.keep(rec, f.rf, store.state.data[f.sp].recs.get(f.id)));
      if (!f.id && f.gw && f.kind === 'Έξοδο') { rec.gw = f.gw; rec.gws = f.gws; }
      const chx = choreOf(f);                   // πριν γραφτεί η κίνηση
      const lp = rec.kind === 'Έσοδο' && rec.cat === 'Ιδιαίτερα' && rec.stu;
      if (lp) { const st = LS.student(rec.stu); rec.payer = PA; rec.for = ''; rec.desc = st?.full || st?.name || rec.desc; }
      if (lp) {                                           // the lesson notes written with the payment
        const imp = String(f.nimp || '').trim(), nt = String(f.nnote || '').trim();
        if (imp) await store.put(LS.LSP, null, { type: 'lnote', stu: rec.stu, d: rec.d, text: imp, imp: 1, done: null });
        if (nt) await store.put(LS.LSP, null, { type: 'lnote', stu: rec.stu, d: rec.d, text: nt, imp: null });
      }
      if (f.id) {
        const want = targetSpace({ ...f, toShared: false });     // έγινε προσωπική (π.χ. από Κοινό ½ σε «για μένα») → πάει στα Προσωπικά, και αντίστροφα
        const cur = store.state.data[f.sp].recs.get(f.id);
        if (cur.fx) { const ok = await ui.confirm('Είναι παλιά κίνηση (από τα Excel). Να αλλάξει;', 'Αλλαγή', false); if (!ok) return; await store.put(f.sp, f.id, { ...rec, fx: null }); }
        else if (want !== f.sp) { const nid = await store.move(f.sp, want, { ...cur, ...rec }); f._txSp = want; f._txId = nid; }
        else await store.put(f.sp, f.id, rec);
        if (!f._txId) { f._txSp = f.sp; f._txId = f.id; }
      } else {
        const tsp = targetSpace(f); let note = '';
        const nInst = (f.inst === true || f.inst === 'on') && f.kind === 'Έξοδο' && amt >= 100 ? Number(f.instn || 12) : 0;
        if (nInst >= 2) {                                        // δόσεις: το ποσό μοιράζεται σε μηνιαίες κινήσεις «… (δόση 1/12)»
          const parts = installments(rec, nInst); for (const x of parts) await store.put(tsp, null, x);
          note = `💳 ${nInst} δόσεις των ${eur(parts[0].a)}`;
        } else { f._txSp = tsp; f._txId = await store.put(tsp, null, rec); }
        if (nInst >= 2) { /* οι δόσεις δεν γίνονται και επαναλαμβανόμενο */ } else if (f.rep && (f.rep === true || f.rep === 'on')) {        // from now on it is a recurring item (starts at the next time)
          const fr = FQ.toRec({ fq: f.repf || 'm1', cn: f.repfn, cu: f.repfu }) || { unit: 'm', every: 1 }; const [u, e] = [fr.unit, fr.every];
          const next = u === 'd' ? addDays(f.d, e) : addMonths(f.d, e);
          await store.put(tsp, null, { type: 'rec', name: rec.desc || rec.cat, a: rec.a, cat: rec.cat, kind: rec.kind, payer: rec.payer, for: rec.for, unit: u, every: e, start: next, dom: u === 'm' && Number(f.d.slice(8)) > Number(next.slice(8)) ? Number(f.d.slice(8)) : null, oth: rec.oth || null, both: null, ...splitRec(rec) });
          await RO.adoptFirst();        // this movement is its first time
          note = '↻ Μπήκε και στα επαναλαμβανόμενα';
        }
        done({ kind: rec.kind, a: amt, icon: rec.kind === 'Μεταφορά' ? '🤝' : icon(rec), what: rec.desc || rec.cat, note }, again);
      }
      if (f.gw && !f.id) GW.mark(f.gw);                 // 💳 πληρωμή από το Πορτοφόλι: απαντήθηκε
      if (f.gws && f.gwL && f.kind === 'Έξοδο') { await GW.learn(f.gws, { ...rec, inst: rec.inst || ((f.inst === true || f.inst === 'on') && amt >= 100) }); GW.conf(); }
      if (f.ce && !f.id) { const ce = f.ce; f.ce = null; import('../calexp.js').then((CE) => CE.done(ce)).catch(() => {}); }        // 💶 από συμβάν του ημερολογίου: δεν ξαναρωτάει
      const rxTodo = await hvSave(f, rec, f._txSp, f._txId).catch(() => null);
      if (f.id) ui.toast('Καταχωρίστηκε ✓');
      const chT = await choreSave(f, chx, rec.d, f._txSp, f._txId).catch(() => null);
      if (chT) { document.querySelectorAll('.toast:not(.undo)').forEach((t) => t.remove()); ui.toast(chT.text, 5000, chT.undo ? { label: 'Αναίρεση', fn: chT.undo } : null); }
      if (rxTodo) setTimeout(() => rxSheet(ui, { who: rxTodo.who, text: rxTodo.text, title: '💊 Φάρμακα από τον γιατρό' }), 350);
      if (again) { const kk = KEY[f.kind]; const d = f.d; f = blank(kk); f.kindKey = kk; f.d = d; ui.render(); }
      else { f = null; ui.go('#/'); }
    };
    root.querySelector('[data-save]')?.addEventListener('click', () => save(false));
    root.querySelector('[data-saveadd]')?.addEventListener('click', () => save(true));
    root.querySelector('[data-skip]')?.addEventListener('click', async () => {
      read(); await store.put(f.sp, f.id, { type: 'recx', skip: f.skipped ? null : 1 }); f = null; ui.toast('Αποθηκεύτηκε ✓'); ui.back();
    });
    root.querySelector('[data-odel]')?.addEventListener('click', async () => {      // a time of a recurring item: like Monefy
      const [rid, d] = f.id.split('@'); const def = store.state.data[f.sp].recs.get(rid);
      const ans = await askScope('Διαγραφή', `${esc(def.name)} · ${dFull(d)}`, { del: true }); if (!ans) return;
      if (ans === 'one') await store.batch(() => store.put(f.sp, f.id, { type: 'recx', skip: 1 }), `${def.name} · ${dFull(d)}`);
      else if (ans === 'fwd') await RO.delFrom(def, d);
      else await RO.delAll(def);
      f = null; ui.toast(ans === 'one' ? 'Διαγράφηκε αυτή η φορά ✓' : ans === 'fwd' ? 'Διαγράφηκε από εδώ και πέρα ✓' : 'Διαγράφηκε ✓'); ui.back();
    });
    root.querySelector('[data-del]')?.addEventListener('click', async () => {
      const pay = store.anyRecord(f.sp, f.id), hrs = S.paidVisits(pay);              // 🧸 πληρωμή φύλαξης: μαζί και οι ώρες της, αν θέλει
      if (hrs.length) {
        const ans = await askScope('Διαγραφή', `Αυτό το έξοδο πλήρωσε ${hrs.length === 1 ? `τις ώρες ${dFull(hrs[0].d)}, ${hrs[0].t1}–${hrs[0].t2}` : `${hrs.length} φορές`}. Αν σβηστεί μόνο το έξοδο, οι ώρες μένουν απλήρωτες.`, { one: 'Το έξοδο και οι ώρες', fwd: 'Μόνο το έξοδο', all: '', del: true }); if (!ans) return;
        if (ans === 'one') { await SC.remove(hrs, { ...pay, _sp: f.sp }); f = null; ui.back(); return; }
      } else if (!(await ui.confirm('Διαγραφή αυτής της κίνησης;', 'Διαγραφή'))) return;
      const { sp, id, chd } = f; await store.batch(async () => { await store.del(sp, id); if (chd) await C.unlink(chd); });      // μαζί και το «έγινε» της εργασίας· η «Αναίρεση» τα φέρνει και τα δύο
      f = null; ui.toast('Διαγράφηκε'); ui.back();
    });
  },
};
