// #/meds — Φάρμακα: at set times of the day or every N hours, from a prescription, notification per medicine (none / email / phone)
// #/meds/<who> — only one person's. Names come from the data (users, the child's and the pet's booklets, medicines entered) — none in the code.
import { PA, PB } from '../who.js';
import { esc } from '../util.js';
import * as store from '../store.js';
import * as M from '../meds.js';
import { pref as rpref } from '../remind.js';
import * as H from '../health.js';
import * as P from '../pet.js';
import { sheet } from './lessons/ui.js';

const mySp = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
const kids = () => H.profiles().filter((p) => p.name).map((p) => ({ full: p.name.trim(), first: H.firstName(p), id: p.id }));   // every child's booklet
const child = () => kids()[0]?.first || null;
const isKid = (w) => !!w && kids().some((k) => k.first === w);
const disp = (w) => { const k = w && kids().find((x) => x.full === w.trim()); return k ? k.first : w || null; };   // first name only («παιδί», not the surname)
const pet = () => (P.hasData() ? P.name() : null);
const ico = (who) => (who && who === pet() ? '🐕' : isKid(who) ? H.kidFace(who) : '🧑');
const book = (who) => { if (who && who === pet()) return '#/pet'; const k = isKid(who) && kids().find((x) => x.first === who); if (k) { H.setCur(k.id); return '#/health'; } return null; };
const num = (v) => Number(String(v ?? '').replace(',', '.')) || 0;
const people = () => [...new Set([...store.DEFAULT_SPACES.find((s) => s.id === 'shared').members, ...kids().map((k) => k.first), pet(), ...M.all().map((m) => disp(m.who))].filter(Boolean))];

// ---- pieces shared by the sheets ----
const whoPick = (cur) => `<label class="f"><span>Για ποιον</span><div class="chips" data-whos>${people().map((p) => `<button type="button" class="chip ${p === cur ? 'on' : ''}" data-who="${esc(p)}">${ico(p)} ${esc(p)}</button>`).join('')}
  <button type="button" class="chip" data-who="">+ Άλλος</button></div><input name="whoX" placeholder="Όνομα" style="margin-top:6px" hidden></label>`;
function bindWho(el, cur, onChange) {
  let who = cur || null;
  el.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-who]').forEach((x) => x.classList.toggle('on', x === b));
    const x = el.querySelector('[name=whoX]'); x.hidden = b.dataset.who !== ''; if (!x.hidden) x.focus();
    who = b.dataset.who || null; onChange?.(who);
  }));
  return () => (el.querySelector('[name=whoX]').hidden ? who : el.querySelector('[name=whoX]').value.trim() || null);
}
const spPick = (rec, who) => (mySp() ? `<label class="f"><span>Ποιος το βλέπει</span><select name="sp"><option value="shared" ${(rec ? rec._sp === 'shared' : who !== store.state.user) ? 'selected' : ''}>Και οι δύο</option><option value="${mySp()}" ${(rec ? rec._sp === mySp() : who === store.state.user) ? 'selected' : ''}>Μόνο εγώ</option></select></label>` : '');
const notifyPick = (m) => { const ch = !m ? 'mail' : !(m.mailTo || []).length ? 'none' : m.ch || 'mail';
  return `<div class="f"><span class="small muted" style="display:block;margin-bottom:6px">Ειδοποίηση για κάθε δόση</span>
    <div class="seg" data-ch>${[['none', 'Καμία'], ['mail', '📧 Email'], ['cal', '🔔 Κινητό']].map(([v, l]) => `<button type="button" data-val="${v}" class="${v === ch ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div data-chlead style="margin:8px 0 0" ${ch === 'none' ? 'hidden' : ''}>${(() => { const ld = Number(m?.lead || 0); const pre = M.LEADS.some(([v]) => v === ld);
      return `<label class="f"><span>Πότε</span><select name="lead">${M.LEADS.map(([v, l]) => `<option value="${v}" ${pre && v === ld ? 'selected' : ''}>${l}</option>`).join('')}<option value="x" ${pre ? '' : 'selected'}>Άλλο…</option></select></label>
      <div class="grid2" data-leadx ${pre ? 'hidden' : ''}><label class="f"><span>Πόσο πριν</span><input name="leadN" inputmode="numeric" value="${pre ? '' : ld % 60 ? ld : ld / 60}"></label>
      <label class="f"><span>&nbsp;</span><select name="leadU"><option value="1" ${pre || ld % 60 ? 'selected' : ''}>λεπτά</option><option value="60" ${!pre && !(ld % 60) ? 'selected' : ''}>ώρες</option></select></label></div>`; })()}</div>
    <div class="row small" data-chwho style="margin:8px 2px 0;gap:16px" ${ch === 'none' ? 'hidden' : ''}>${[PA, PB].map((u) => `<label class="row" style="gap:6px"><input type="checkbox" name="mail_${u}" style="width:auto" ${m ? ((m.mailTo || []).includes(u) ? 'checked' : '') : u === store.state.user ? 'checked' : ''}> ${u}</label>`).join('')}</div>
    <div class="small muted" data-chhint style="margin:6px 2px 0"></div></div>`; };
function bindNotify(el) {
  let ch = el.querySelector('[data-ch] .on')?.dataset.val || 'mail';
  const hint = () => { el.querySelector('[data-chwho]').hidden = ch === 'none'; el.querySelector('[data-chlead]').hidden = ch === 'none'; el.querySelector('[data-chhint]').textContent = ch === 'cal' ? rpref().app ? 'Ειδοποίηση της εφαρμογής Splinefy στο κινητό (στον άλλο: μέσω του δικού του script).' : 'Ειδοποίηση στο κινητό μέσω Google Ημερολογίου (ημερολόγιο «Splinefy») — από το ίδιο script των υπενθυμίσεων.' : ch === 'mail' ? 'Email για κάθε δόση.' : 'Χωρίς ειδοποίηση — φαίνεται μόνο στην εφαρμογή.'; };
  const lx = () => { el.querySelector('[data-leadx]').hidden = el.querySelector('[name=lead]').value !== 'x'; }; el.querySelector('[name=lead]').addEventListener('change', lx);
  el.querySelectorAll('[data-ch] button').forEach((b) => b.addEventListener('click', () => { ch = b.dataset.val; el.querySelectorAll('[data-ch] button').forEach((x) => x.classList.toggle('on', x === b)); hint(); })); hint();
  return () => { const to = ch === 'none' ? [] : [PA, PB].filter((u) => el.querySelector(`[name=mail_${u}]`).checked); const lv = el.querySelector('[name=lead]').value; const lead = lv === 'x' ? Math.round((Number(String(el.querySelector('[name=leadN]').value).replace(',', '.')) || 0) * Number(el.querySelector('[name=leadU]').value)) : Number(lv);
    return { mailTo: to, ch: to.length ? ch : null, lead: to.length ? lead || null : null }; };
}

// ---- medicine card ----
/** the doses already due, newest first: ✓ given / ✕ not given */
const pastDoses = (s) => s.ds.filter((d) => d.given != null || d.missed).sort((a, b) => (b.given || b.at) - (a.given || a.at));
/** with the ones whose time has come and are not ticked yet («εκκρεμεί») */
const histDoses = (s) => s.ds.filter((d) => d.given != null || d.missed || d.at <= Date.now()).sort((a, b) => (b.given || b.at) - (a.given || a.at));
const doseTxt = (d) => (d.given != null ? `✓ ${M.when(d.given)}${Math.abs(d.given - d.at) > 15 * 60000 && d.h === 0 && d.phase === 0 ? ` <span class="muted">(πρόγρ. ${M.hm(d.at)})</span>` : ''}` : `<span class="neg">✕ ${M.when(d.at)}</span>`);
const recentHtml = (m, s) => { const l = pastDoses(s);
  return `<div class="small" style="margin-top:4px;white-space:normal">${l.slice(0, 3).map(doseTxt).concat('').join(' · ')}${true ? `<a href="#" data-hist="${esc(m.id)}" style="color:var(--brand);text-decoration:none;font-weight:600">📋 ιστορικό λήψεων ›</a>` : ''}</div>`; };
function histSheet(m, ui) {
  const s = M.status(m); const l = histDoses(s); const byDay = new Map();
  for (const d of l) { const k = M.local(d.given || d.at).slice(0, 10); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(d); }
  const pend = l.filter((d) => d.given == null && !d.missed).length;
  const one = (d) => (d.given != null ? `✓ ${M.hm(d.given)}${Math.abs(d.given - d.at) > 15 * 60000 && d.h === 0 && d.phase === 0 ? ` <span class="muted">(πρόγρ. ${M.hm(d.at)})</span>` : ''}`
    : `<a href="#" data-late="${d.at}" style="text-decoration:none" class="${d.missed ? 'neg' : ''}">${d.missed ? `✕ ${M.hm(d.at)} δεν δόθηκε` : `⏳ ${M.hm(d.at)} εκκρεμεί`}</a>`);
  sheet(`<div class="mid">💊 ${esc(m.name)}${m.who ? ` · ${esc(disp(m.who))}` : ''}</div>
    <div class="small muted" style="margin:4px 0 10px">${s.done} δόθηκαν${s.missed ? ` · ${s.missed} δεν δόθηκαν` : ''}${pend ? ` · ${pend} εκκρεμούν` : ''}${m.takenOld ? ` · οι ${m.takenOld} παλιότερες κρατιούνται μόνο ως αριθμός` : ''}${s.missed || pend ? '<br>Πάτα μια ✕ / ⏳ αν τελικά δόθηκε' : ''}</div>
    <div class="list" style="max-height:60vh;overflow:auto">${[...byDay].map(([k, ds]) => `<div class="item"><div class="grow"><div class="t">${esc(k.split('-').reverse().join('/'))}</div><div class="s" style="white-space:normal">${ds.map(one).join(' · ')}</div></div></div>`).join('') || '<div class="item muted small">Καμία δόση ακόμα</div>'}</div>
    <button class="btn ghost" data-no style="margin-top:10px">Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelectorAll('[data-late]').forEach((a) => { a.onclick = async (e) => {
      e.preventDefault(); close(); const at = Number(a.dataset.late); const when = await askWhen(m, at); if (!when) return;
      await M.giveLate(m, at, when); ui?.toast(`✓ ${m.name}: δόθηκε ${M.when(when)}`);
    }; });
  });
}
const card = (m, home = false) => {
  const s = M.status(m); const nx = s.next; const late = nx && M.tracked(m) && nx.at < Date.now() - 60000;
  const cur = nx && m.mode !== 'times' ? (m.phases || [])[nx.phase] : null; const nt = M.notifyTxt(m);
  const prog = m.mode === 'times' ? (M.tracked(m) ? `${s.done} δόθηκαν${s.total ? ` από ${s.total}` : ''}${s.missed ? ` · <span class="neg">${s.missed} χάθηκαν</span>` : ''}` : '') : `δόση ${s.done + 1} από ${s.total}`;
  return `<div class="${home ? '' : 'item'}" data-med="${esc(m.id)}" style="cursor:pointer;${home ? 'margin-top:8px' : ''}">
    <div class="grow"><div class="t" style="white-space:normal">💊 ${esc(m.name)}${m.who ? ` <span class="muted">· ${esc(disp(m.who))}</span>` : ''}${nt ? ` <span class="small">${nt}</span>` : ''}</div>
      <div class="s" style="white-space:normal">${nx && !s.over ? `<span class="${late ? 'neg' : ''}"><b>Επόμενη: ${M.when(nx.at)}</b> (${M.inTxt(nx.at)})</span><br>${[prog, cur ? `κάθε ${String(cur.h).replace('.', ',')} ώρες` : home ? '' : M.schedTxt(m), m.dose ? esc(m.dose) : ''].filter(Boolean).join(' · ')}` : `${m.stopped ? `σταμάτησε ${M.when(M.ms(m.stopped))}${m.stopWhy ? ` · ${esc(m.stopWhy)}` : ''}` : 'τελείωσε'} · ${s.done} ${s.done === 1 ? 'δόση' : 'δόσεις'}`}</div>${!home && M.tracked(m) ? recentHtml(m, s) : ''}</div>
    ${nx && !s.over && M.tracked(m) ? `<div style="display:flex;flex-direction:column;gap:6px;flex:none"><button type="button" class="btn sm primary" data-give="${esc(m.id)}" style="width:auto;margin:0">✓ Δόθηκε</button>${late ? `<button type="button" class="btn sm" data-nodose="${esc(m.id)}|${nx.at}" style="width:auto;margin:0">✕ Δεν δόθηκε</button>` : ''}</div>` : ''}</div>`;
};
export function medsCard() {                       // home: the doses due now, to tick like the Εργασίες
  const l = M.pending(); if (!l.length) return '';
  const me = store.state.user;
  return `<div class="card" style="border-left:4px solid #5b8def"><div class="row"><b class="grow">💊 Φάρμακα για τώρα</b><a class="small" href="#/meds" style="color:var(--brand);text-decoration:none;font-weight:600">όλα ›</a></div>
    ${l.slice(0, 8).map(({ m, d }) => { const late = d.at < Date.now() - 60000; const who = disp(m.who);
      return `<div class="row small" style="margin-top:6px" data-med="${esc(m.id)}"><span class="grow">${esc(m.name)}${who && who !== me ? ` · ${esc(who)}` : ''}${m.dose ? ` <span class="muted">(${esc(m.dose)})</span>` : ''}
        <span class="${late ? 'neg' : 'muted'}">· ${M.when(d.at)}${late ? ` (${M.inTxt(d.at)})` : ''}</span></span>
        <button class="btn sm" data-dose="${esc(m.id)}|${d.at}" style="width:auto;padding:6px 14px;font-size:16px" title="${!who || who === me ? 'Το πήρα' : 'Δόθηκε'}">✓</button>
        <button class="btn sm ghost" data-nodose="${esc(m.id)}|${d.at}" style="width:auto;padding:6px 10px" title="Δεν δόθηκε / σταμάτησε">✕</button></div>`; }).join('')}</div>`;
}
/** a dose ticked late: when was it really given? → ms, or null (cancel) */
function askWhen(m, at) {
  return new Promise((res) => sheet(`<div class="mid">Πότε δόθηκε;</div><div class="small muted" style="margin-bottom:10px">💊 ${esc(m.name)}${m.who ? ` · ${esc(disp(m.who))}` : ''} · δόση ${M.when(at)}</div>
    <button class="btn primary" data-t="now">Τώρα (${M.hm(Date.now())})</button>
    <button class="btn" data-t="plan">Στην ώρα του (${M.when(at)})</button>
    <label class="f"><span>Άλλη ώρα</span><input type="datetime-local" name="gt" value="${M.local(Date.now())}"></label><button class="btn" data-t="other">Αποθήκευση</button>
    <button class="btn ghost" data-t="">Άκυρο</button>`, (el, close) => {
    el.querySelectorAll('[data-t]').forEach((x) => { x.onclick = () => { close(); const k = x.dataset.t; res(k === 'now' ? Date.now() : k === 'plan' ? at : k === 'other' ? M.ms(el.querySelector('[name=gt]').value) : null); }; });
  }));
}
// ---- «Σταμάτησε η θεραπεία»: ποια φάρμακα, από πότε, γιατί ----
const WHYS = ['Σταμάτησε ο βήχας', 'Έγινε καλά', 'Το είπε ο γιατρός'];
export function stopSheet(m, ui) {
  const l = M.therapy(m, (x) => disp(x.who) === disp(m.who)); const nD = (n) => `${n} ${n === 1 ? 'δόση' : 'δόσεις'}`;
  sheet(`<div class="mid">Σταμάτησε η θεραπεία${m.who ? ` · ${esc(disp(m.who))}` : ''}</div>
    <div class="list" style="margin:10px 0">${l.map((x, i) => `<label class="item" style="cursor:pointer"><input type="checkbox" data-sm="${i}" style="width:auto;margin:0 10px 0 0" ${x.on ? 'checked' : ''}><div class="grow"><div class="t" style="white-space:normal">💊 ${esc(x.m.name)}</div></div></label>`).join('')}</div>
    <div class="small muted" style="margin:0 2px 6px">Πότε σταμάτησε;</div>
    <div data-when><button type="button" class="btn" data-w="last"></button><button type="button" class="btn" data-w="now">Τώρα</button><button type="button" class="btn" data-w="other">Άλλη στιγμή</button></div>
    <label class="f" data-wo hidden><span>Σταμάτησε</span><input type="datetime-local" name="st" value="${esc(m.stopped || M.local(Date.now()))}"></label>
    <div class="small" data-cnt style="margin:2px 2px 12px"></div>
    <label class="f"><span>Λόγος (προαιρετικά)</span><input name="why" value="${esc(m.stopWhy || '')}"></label>
    <div class="chips" style="margin:-4px 0 12px">${WHYS.map((w) => `<button type="button" class="chip" data-why="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const q = (s) => el.querySelector(s); let w = m.stopped ? 'other' : null, last = null;
    const sel = () => l.filter((_, i) => q(`[data-sm="${i}"]`).checked).map((x) => x.m);
    const at = () => (w === 'last' ? last : w === 'now' ? Date.now() : M.ms(q('[name=st]').value));
    const draw = () => {
      const s = sel(); last = M.lastGiven(s);
      if (w === 'last' && !last) w = null;
      if (!w) w = last && M.stopCount(s, last).off ? 'last' : 'now';                 // πέρασαν δόσεις χωρίς ✓ μετά την τελευταία: μάλλον τότε σταμάτησε
      const b = q('[data-w=last]'); b.hidden = !last; if (last) b.textContent = `Μετά την τελευταία δόση (${M.when(last)})`;
      el.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('primary', x.dataset.w === w)); q('[data-wo]').hidden = w !== 'other';
      const t = at(), c = t && s.length ? M.stopCount(s, t) : { lost: 0, off: 0 };
      q('[data-cnt]').innerHTML = [c.off ? `✓ ${nD(c.off)} μετά το σταμάτημα δεν ${c.off === 1 ? 'μετράει ως χαμένη' : 'μετράνε ως χαμένες'}` : '', c.lost ? `<span class="neg">✕ ${nD(c.lost)} πριν το σταμάτημα ${c.lost === 1 ? 'μένει χαμένη' : 'μένουν χαμένες'}</span>` : ''].filter(Boolean).join('<br>');
    };
    draw();
    el.querySelectorAll('[data-sm]').forEach((x) => x.addEventListener('change', draw)); q('[name=st]').addEventListener('change', draw);
    el.querySelectorAll('[data-w]').forEach((x) => { x.onclick = () => { w = x.dataset.w; draw(); }; });
    el.querySelectorAll('[data-why]').forEach((x) => { x.onclick = () => { q('[name=why]').value = x.dataset.why; }; });
    q('[data-no]').onclick = close;
    q('[data-ok]').onclick = async () => {
      const s = sel(), t = at(); if (!s.length) { ui.toast('Διάλεξε φάρμακο'); return; }
      if (!t || t > Date.now() + 60000) { ui.toast('Πότε σταμάτησε; Όχι μελλοντική ώρα'); return; }
      const was = new Map(s.map((x) => [x.id, { stopped: x.stopped, stopWhy: x.stopWhy }]));
      close(); await M.stopAll(s, t, q('[name=why]').value.trim());
      ui.toast(`Σταμάτησε η θεραπεία: ${s.map((x) => x.name).join(', ')}`, 6000, { label: 'Αναίρεση', fn: () => M.unstop(s, (x) => was.get(x.id)) });
    };
  });
}
/** κάτω από τα «Τώρα»: ένα κουμπί για κάθε πρόσωπο που έχει θεραπεία σε εξέλιξη */
export function stopBtns(l) {
  const by = new Map(); for (const m of l) if (M.hasTherapy(m) && !by.has(disp(m.who))) by.set(disp(m.who), m);
  return [...by].map(([who, m]) => `<button class="btn" data-stopth="${esc(m.id)}">■ Σταμάτησε η θεραπεία${who ? ` · ${esc(who)}` : ''}</button>`).join('');
}
export function bindMeds(root, ui) {
  root.querySelectorAll('[data-stopth]').forEach((b) => b.addEventListener('click', () => { const m = M.all().find((x) => x.id === b.dataset.stopth); if (m) stopSheet(m, ui); }));
  root.querySelectorAll('[data-nodose]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); const [id, at] = b.dataset.nodose.split('|'); const m = M.all().find((x) => x.id === id); if (!m) return;
    sheet(`<div class="mid">💊 ${esc(m.name)}${m.who ? ` · ${esc(disp(m.who))}` : ''}</div><div class="small muted" style="margin-bottom:10px">δόση ${M.when(Number(at))}</div>
      <button class="btn" data-x="skip">✕ Δεν ${!m.who || disp(m.who) === store.state.user ? 'το πήρα' : 'δόθηκε'} αυτή τη φορά</button>
      ${M.doses(m).filter((d) => d.given == null && !d.missed && d.at < Date.now() - 30 * 60000).length > 1 ? `<button class="btn" data-x="late">✕ Δεν δόθηκαν όλες οι καθυστερημένες (${M.doses(m).filter((d) => d.given == null && !d.missed && d.at < Date.now() - 30 * 60000).length})</button>` : ''}
      <button class="btn" data-x="stop" style="color:var(--red)">■ Σταμάτησε η θεραπεία</button>
      <button class="btn ghost" data-x="">Άκυρο</button>`, (el, close) => {
      el.querySelectorAll('[data-x]').forEach((x) => { x.onclick = async () => {
        close(); const k = x.dataset.x;
        if (k === 'skip') { await M.skipDose(m, Number(at)); ui.toast(`${m.name}: παραλείφθηκε η δόση`, 6000, { label: 'Αναίρεση', fn: () => M.unskip(M.all().find((y) => y.id === id), Number(at)) }); }
        if (k === 'late') { const c = await M.skipLate(m); const nx = M.status(M.all().find((y) => y.id === id) || m).next; ui.toast(`${m.name}: ${c} δόσεις χάθηκαν${nx ? ` — επόμενη ${M.when(nx.at)}` : ''}`); }
        if (k === 'stop') stopSheet(m, ui);
      }; });
    });
  }));
  root.querySelectorAll('[data-dose]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation(); const [id, at] = b.dataset.dose.split('|'); const m = M.all().find((x) => x.id === id); if (!m) return;
    let when = Date.now();
    if (when - Number(at) > 30 * 60000) { when = await askWhen(m, Number(at)); if (!when) return; }     // late: given now, or at its time, or another time?
    await M.giveDose(m, Number(at), when); const n = M.status(M.all().find((x) => x.id === id)).next;
    ui.toast(`✓ ${m.name}${n ? ` — επόμενη ${M.when(n.at)}` : ''}`, 6000, { label: 'Αναίρεση', fn: () => M.ungive(M.all().find((x) => x.id === id)) });
  }));
  root.querySelectorAll('[data-give]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation(); const m = M.all().find((x) => x.id === b.dataset.give); if (!m) return;
    const nx = M.current(m); let at = Date.now();
    if (nx && m.mode === 'times' && nx.at - Date.now() > 12 * 36e5) {   // the next dose is days away: which one is this ✓?
      const sd = M.startDaySlot(m);
      const pick = await new Promise((res) => sheet(`<div class="mid">Ποια δόση δόθηκε;</div><div class="small muted" style="margin-bottom:10px">💊 ${esc(m.name)} · η επόμενη στο πρόγραμμα είναι ${M.when(nx.at)}</div>
        ${sd ? `<button class="btn primary" data-p="today">Η σημερινή (${M.when(sd)})</button>` : ''}
        <button class="btn ${sd ? '' : 'primary'}" data-p="next">Η επόμενη, ${M.when(nx.at)} — δόθηκε νωρίτερα</button>
        <button class="btn ghost" data-p="">Άκυρο</button>`, (el, close) => { el.querySelectorAll('[data-p]').forEach((x) => { x.onclick = () => { close(); res(x.dataset.p); }; }); }));
      if (!pick) return;
      if (pick === 'today') {
        await M.giveStartDay(m, sd); const n = M.status(M.all().find((x) => x.id === m.id)).next;
        ui.toast(`✓ ${m.name} — επόμενη ${n ? M.when(n.at) : ''}`, 6000, { label: 'Αναίρεση', fn: () => M.ungive(M.all().find((x) => x.id === m.id)) }); return;
      }
    }
    if (nx && Math.abs(Date.now() - nx.at) > 30 * 60000) {        // far from the planned time: when was it really given?
      at = await new Promise((res) => sheet(`<div class="mid">Πότε δόθηκε;</div><div class="small muted" style="margin-bottom:10px">💊 ${esc(m.name)} · δόση ${M.when(nx.at)}${m.mode === 'times' ? '' : ' · η επόμενη μετράει από εκεί'}</div>
        <button class="btn primary" data-t="now">Τώρα (${M.hm(Date.now())})</button>
        ${nx.at < Date.now() ? `<button class="btn" data-t="plan">Στην ώρα του (${M.when(nx.at)})</button>` : ''}
        <label class="f"><span>Άλλη ώρα</span><input type="datetime-local" name="gt" value="${M.local(Date.now())}"></label><button class="btn" data-t="other">Αποθήκευση</button>
        <button class="btn ghost" data-t="">Άκυρο</button>`, (el, close) => {
        el.querySelectorAll('[data-t]').forEach((x) => { x.onclick = () => { close(); const k = x.dataset.t; res(k === 'now' ? Date.now() : k === 'plan' ? nx.at : k === 'other' ? M.ms(el.querySelector('[name=gt]').value) : null); }; });
      }));
      if (!at) return;
    }
    await M.give(m, at); const n = M.status(M.all().find((x) => x.id === m.id)).next;
    ui.toast(n ? `✓ Επόμενη: ${M.when(n.at)}` : '✓ Ήταν η τελευταία δόση', 6000, { label: 'Αναίρεση', fn: () => M.ungive(M.all().find((x) => x.id === m.id)) });
  }));
  root.querySelectorAll('[data-hist]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); histSheet(M.all().find((x) => x.id === a.dataset.hist), ui); }));
  root.querySelectorAll('[data-med]').forEach((r) => r.addEventListener('click', () => medSheet(ui, M.all().find((x) => x.id === r.dataset.med))));
}

/** 🩺 Υγεία → καρτέλα «Φάρμακα» ενός προσώπου: τα φάρμακά του (ίδια δεδομένα με το #/meds) */
export const medsOf = (first) => M.all().filter((m) => first && disp(m.who) === first);
export const medCard = card;
export const whoOf = (m) => disp(m.who);

// ---- one medicine ----
export function medSheet(ui, m = null, preset = {}) {
  const v0 = { mode: 'times', times: M.DEF_TIMES[1], wd: [], durN: null, durU: 'd', track: false, ...preset, ...(m || {}) };
  let mode = m ? (m.mode === 'times' ? 'times' : 'every') : v0.mode === 'every' ? 'every' : 'times';     // older ones (no mode) = every N hours
  let phases = (v0.phases || [{ days: 2, h: 4 }]).map((p) => ({ ...p }));
  let times = (v0.times || ['09:00']).slice().sort(); let wd = (v0.wd || []).map(Number);
  let end = v0.until ? 'until' : v0.durN ? 'dur' : m || preset.name ? 'none' : 'dur';
  const drawPh = () => phases.map((p, i) => `<div class="row" style="gap:6px;margin-bottom:6px"><input name="pd${i}" inputmode="decimal" data-nocalc value="${esc(String(p.days).replace('.', ','))}" style="width:70px"><span class="small">μέρες, κάθε</span>
      <input name="ph${i}" inputmode="decimal" data-nocalc value="${esc(String(p.h).replace('.', ','))}" style="width:70px"><span class="small grow">ώρες</span>${phases.length > 1 ? `<button type="button" class="btn sm ghost" data-pdel="${i}" style="width:auto">✕</button>` : ''}</div>`).join('');
  const drawT = () => times.map((t, i) => `<span class="row" style="gap:2px;display:inline-flex;margin:0 6px 6px 0"><input type="time" name="t${i}" value="${esc(t)}" style="width:auto">${times.length > 1 ? `<button type="button" class="btn sm ghost" data-tdel="${i}" style="width:auto;padding:4px 6px">✕</button>` : ''}</span>`).join('');
  const s = m ? M.status(m) : null;
  sheet(`<div class="mid">${m ? 'Φάρμακο' : 'Νέο φάρμακο'}</div>
    <div style="margin-top:10px">${whoPick(disp(v0.who))}</div>
    <label class="f"><span>Φάρμακο / συμπλήρωμα</span><input name="name" value="${esc(v0.name || '')}"></label>
    <div class="grid2"><label class="f"><span>Δόση (προαιρετικά)</span><input name="dose" value="${esc(v0.dose || '')}"></label>
    <label class="f"><span>Μορφή (προαιρετικά)</span><input name="form" value="${esc(v0.form || '')}"></label></div>
    <label class="f"><span>Πώς</span><div class="seg" data-mode><button type="button" data-val="times" class="${mode === 'times' ? 'on' : ''}">Σε ώρες της ημέρας</button><button type="button" data-val="every" class="${mode === 'every' ? 'on' : ''}">Κάθε τόσες ώρες</button></div></label>
    <div data-m-times ${mode === 'times' ? '' : 'hidden'}>
      <div class="f"><span class="small muted" style="display:block;margin-bottom:6px">Ώρες <span data-qt>${[1, 2, 3, 4].map((n) => `<button type="button" class="chip" data-q="${n}" style="margin-left:4px">${n}×</button>`).join('')}</span></span>
        <div data-times>${drawT()}</div><button type="button" class="btn sm" data-tadd style="width:auto">+ Ώρα</button></div>
      <div class="f"><span class="small muted" style="display:block;margin-bottom:6px">Μέρες (καμία επιλεγμένη = κάθε μέρα)</span><div class="chips" data-wd>${M.WD.map(([v, l]) => `<button type="button" class="chip ${wd.includes(v) ? 'on' : ''}" data-d="${v}">${l}</button>`).join('')}</div></div>
      <label class="f"><span>Ξεκινάει</span><input type="datetime-local" name="startT" value="${esc(v0.start || M.local(Date.now()))}"></label>
      <label class="f"><span>Μέχρι πότε</span><div class="seg" data-end>${[['dur', 'Για…'], ['until', 'Έως'], ['none', 'Χωρίς τέλος']].map(([v, l]) => `<button type="button" data-val="${v}" class="${v === end ? 'on' : ''}">${l}</button>`).join('')}</div></label>
      <div class="grid2" data-e-dur ${end === 'dur' ? '' : 'hidden'}><label class="f"><span>Διάρκεια</span><input name="durN" inputmode="numeric" value="${esc(v0.durN || 10)}"></label>
        <label class="f"><span>&nbsp;</span><select name="durU">${M.DUR_U.map(([v, l]) => `<option value="${v}" ${v === (v0.durU || 'd') ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label class="f" data-e-until ${end === 'until' ? '' : 'hidden'}><span>Τελευταία μέρα</span><input type="date" name="until" value="${esc(v0.until || '')}"></label>
      <div class="small muted" data-thint style="margin:-4px 2px 10px"></div>
    </div>
    <div data-m-every ${mode === 'every' ? '' : 'hidden'}>
      <label class="f"><span>Πρώτη δόση</span><input type="datetime-local" name="start" value="${esc(v0.start || M.local(Date.now()))}"></label>
      <div class="f"><span class="small muted" style="display:block;margin-bottom:6px">Πρόγραμμα (με τη σειρά)</span><div data-phases>${drawPh()}</div>
        <button type="button" class="btn sm" data-padd style="width:auto">+ Μετά…</button></div>
      <div class="small muted" style="margin:-4px 2px 10px">Π.χ. «2 μέρες κάθε 4 ώρες» και «+ Μετά…» «2 μέρες κάθε 6 ώρες». Κάθε επόμενη δόση μετράει από τη στιγμή που πάτησες ✓ στην προηγούμενη.</div>
    </div>
    <label class="f"><span>Οδηγίες / σημειώσεις</span><textarea name="notes" rows="2">${esc(v0.notes || '')}</textarea></label>
    <label class="row small" style="margin:0 2px 10px;gap:6px"><input type="checkbox" name="track" style="width:auto" ${v0.track !== false ? 'checked' : ''}> <span>🏠 Στην Αρχική για ✓ — κάθε δόση φαίνεται σαν εκκρεμότητα μέχρι να πατήσεις «Το πήρα / Δόθηκε» (για ό,τι δεν πρέπει να χαθεί· όχι για ένα χάπι που παίρνεις έτσι κι αλλιώς)</span></label>
    ${notifyPick(m || (preset.mailTo ? preset : null))}
    <div class="grid2"><label class="f"><span>Συνταγή (αρ.)</span><input name="rx" inputmode="numeric" value="${esc(v0.rx || '')}"></label>
    <label class="f"><span>Σύνδεσμος</span><input name="rxUrl" value="${esc(v0.rxUrl || '')}"></label></div>
    ${spPick(m, v0.who)}
    <button class="btn primary" data-ok>Αποθήκευση</button>
    ${m && M.tracked(m) ? '<button class="btn" data-mhist>📋 Ιστορικό λήψεων</button>' : ''}
    ${m && s?.done ? '<button class="btn" data-undo>↶ Αναίρεση τελευταίας δόσης</button>' : ''}
    ${m && (!s?.over || M.looseEnd(m)) ? '<button class="btn" data-stop>■ Σταμάτησε η θεραπεία</button>' : ''}
    ${m?.stopped ? `<button class="btn" data-stop>✎ Σταμάτησε ${M.when(M.ms(m.stopped))}</button><button class="btn" data-cont>↻ Συνεχίζεται το φάρμακο</button>` : ''}
    ${m ? '<button class="btn" data-del style="color:var(--red)">Διαγραφή</button>' : ''}
    <button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const q = (n) => el.querySelector(`[name=${n}]`);
    const getWho = bindWho(el, disp(v0.who), (w) => { const sp = q('sp'); if (sp && !m) sp.value = w === store.state.user ? mySp() : 'shared'; });
    const getNotify = bindNotify(el);
    const readPh = () => { phases = phases.map((p, i) => ({ days: num(q('pd' + i).value), h: num(q('ph' + i).value) })); };
    const readT = () => { times = times.map((t, i) => q('t' + i)?.value || t); };
    const redrawPh = () => { el.querySelector('[data-phases]').innerHTML = drawPh(); bindPh(); };
    const bindPh = () => el.querySelectorAll('[data-pdel]').forEach((b) => { b.onclick = () => { readPh(); phases.splice(Number(b.dataset.pdel), 1); redrawPh(); }; });
    const redrawT = () => { el.querySelector('[data-times]').innerHTML = drawT(); bindT(); hint(); };
    const bindT = () => { el.querySelectorAll('[data-tdel]').forEach((b) => { b.onclick = () => { readT(); times.splice(Number(b.dataset.tdel), 1); redrawT(); }; }); el.querySelectorAll('[data-times] input').forEach((i) => i.addEventListener('change', hint)); };
    const vals = () => {
      readT(); const v = { mode, times: [...new Set(times.filter(Boolean))].sort(), wd: wd.slice(), start: q('startT').value, durN: end === 'dur' ? Math.max(1, Number(q('durN').value) || 1) : null, durU: end === 'dur' ? q('durU').value : null, until: end === 'until' ? q('until').value || null : null };
      return v;
    };
    const hint = () => { if (mode !== 'times') return; const v = vals(); const l = M.lastDay(v); const ds = M.doses(v);
      el.querySelector('[data-thint]').textContent = !v.start ? '' : `${M.schedTxt(v)}${l ? ` — ${ds.length} δόσεις` : ''}${ds[0] ? ` · πρώτη ${M.when(ds[0].at)}` : ''}`; };
    bindPh(); bindT(); hint();
    el.querySelectorAll('[data-mode] button').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.val; el.querySelectorAll('[data-mode] button').forEach((x) => x.classList.toggle('on', x === b)); el.querySelector('[data-m-times]').hidden = mode !== 'times'; el.querySelector('[data-m-every]').hidden = mode !== 'every'; hint(); }));
    el.querySelectorAll('[data-end] button').forEach((b) => b.addEventListener('click', () => { end = b.dataset.val; el.querySelectorAll('[data-end] button').forEach((x) => x.classList.toggle('on', x === b)); el.querySelector('[data-e-dur]').hidden = end !== 'dur'; el.querySelector('[data-e-until]').hidden = end !== 'until'; hint(); }));
    el.querySelectorAll('[data-wd] [data-d]').forEach((b) => b.addEventListener('click', () => { const d = Number(b.dataset.d); wd = wd.includes(d) ? wd.filter((x) => x !== d) : [...wd, d]; b.classList.toggle('on', wd.includes(d)); hint(); }));
    el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { times = M.DEF_TIMES[b.dataset.q].slice(); redrawT(); }));
    el.querySelector('[data-tadd]').onclick = () => { readT(); times.push('12:00'); redrawT(); };
    el.querySelector('[data-padd]').onclick = () => { readPh(); phases.push({ days: 2, h: 6 }); redrawPh(); };
    ['startT', 'durN', 'durU', 'until'].forEach((n) => q(n).addEventListener('change', hint));
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-undo]')?.addEventListener('click', async () => { await M.ungive(m); close(); ui.toast('Αναιρέθηκε η τελευταία δόση'); });
    el.querySelector('[data-stop]')?.addEventListener('click', () => { close(); stopSheet(m, ui); });
    el.querySelector('[data-cont]')?.addEventListener('click', async () => { close(); await M.unstop([m]); ui.toast(`${m.name}: συνεχίζεται`); });
    el.querySelector('[data-mhist]')?.addEventListener('click', () => { close(); histSheet(m, ui); });
    el.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await ui.confirm(`Διαγραφή «${esc(m.name)}»;`, 'Διαγραφή'))) return; await store.del(m._sp, m.id); close(); });
    el.querySelector('[data-ok]').onclick = async () => {
      const name = q('name').value.trim(); if (!name) { ui.toast('Γράψε το φάρμακο'); return; }
      let v;
      if (mode === 'times') { v = vals(); if (!v.times.length || !v.start) { ui.toast('Ώρες και πότε ξεκινάει'); return; } if (end === 'until' && !v.until) { ui.toast('Βάλε την τελευταία μέρα'); return; } }
      else { readPh(); const ph = phases.filter((p) => p.days > 0 && p.h > 0); if (!ph.length || !q('start').value) { ui.toast('Πρώτη δόση και πρόγραμμα'); return; } v = { mode: 'every', start: q('start').value, phases: ph }; }
      Object.assign(v, { name, who: getWho(), dose: q('dose').value.trim() || null, form: q('form').value.trim() || null, notes: q('notes').value.trim() || null, track: q('track').checked, ...(q('track').checked && m && !M.tracked(m) ? { trackFrom: M.local(Date.now()) } : {}),
        rx: q('rx').value.trim() || null, rxUrl: q('rxUrl').value.trim() || null, ...getNotify() });
      const sp = q('sp')?.value || 'shared';
      if (m && sp !== m._sp) await store.move(m._sp, sp, { ...m, ...v }); else await store.put(sp, m?.id || null, { type: 'med', ...v });
      close(); ui.toast('Αποθηκεύτηκε ✓');
    };
  });
}

// ---- from a prescription: paste the text, get one medicine per line ----
export function rxSheet(ui, { who = null, text = '', title = '📋 Φάρμακα από συνταγή' } = {}) {
  sheet(`<div class="mid">${esc(title)}</div>
    <div class="small muted" style="margin:4px 0 10px">Επικόλλησε τη συνταγή ή γράψε ό,τι είπε ο γιατρός: «Depon σιρόπι 5 ml 3 φορές την ημέρα x 5 ημέρες», «Βιταμίνη D για 3 μήνες», «σίδηρος πρωί Δευτέρα και Πέμπτη».</div>
    ${whoPick(who)}
    <label class="f"><span>Κείμενο</span><textarea name="txt" rows="5">${esc(text)}</textarea></label>
    <label class="f"><span>Ξεκινάνε</span><input type="datetime-local" name="from" value="${M.local(Date.now())}"></label>
    <div data-prev class="list" style="margin-bottom:10px"></div>
    ${notifyPick(null)}
    ${spPick(null, who)}
    <div class="small muted" style="margin:0 2px 10px">Παίρνουν τις συνηθισμένες ώρες (1× 09:00, 2× 08:00 · 20:00, 3× 08:00 · 14:00 · 20:00) — μετά πατάς κάθε φάρμακο και αλλάζεις ό,τι θες.</div>
    <button class="btn primary" data-ok>Δημιουργία</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
    const q = (n) => el.querySelector(`[name=${n}]`);
    const getWho = bindWho(el, who, (w) => { const sp = q('sp'); if (sp) sp.value = w === store.state.user ? mySp() : 'shared'; }); const getNotify = bindNotify(el);
    // each found medicine with a tick; one that already runs for the same person («συνεχίζει 175 T4») starts unticked — no doubles
    let off = new Set(); let lastTxt = null;
    const list = () => M.parseRx(q('txt').value);
    const prev = () => { const l = list(); const f = M.ms(q('from').value) || Date.now(); const w = getWho();
      if (q('txt').value !== lastTxt) { lastTxt = q('txt').value; off = new Set(l.map((p, i) => (M.existing(p, w) ? i : -1)).filter((i) => i >= 0)); }
      el.querySelector('[data-prev]').innerHTML = l.map((p, i) => { const ex = M.existing(p, w);
        return `<label class="item" style="cursor:pointer;align-items:flex-start"><input type="checkbox" data-pi="${i}" style="width:auto;margin:3px 10px 0 0" ${off.has(i) ? '' : 'checked'}><div class="grow"><div class="t" style="white-space:normal">💊 ${esc(p.name)}${p.dose ? ` · ${esc(p.dose)}` : ''}</div>
        <div class="s" style="white-space:normal">${ex ? `<b>υπάρχει ήδη${p.cont ? ' — συνεχίζεται' : ''}</b>: ${esc(M.schedTxt(ex))} · τσέκαρέ το μόνο αν θες δεύτερο` : esc(M.schedTxt(M.fromRx(p, null, f)))}${p.notes ? ` · ${esc(p.notes)}` : ''}${p.rx ? ` · συνταγή ${esc(p.rx)}` : ''}</div></div></label>`; }).join('')
        || '<div class="item muted small">Δεν βρέθηκε φάρμακο ακόμα — γράψε π.χ. «3 φορές την ημέρα x 5 ημέρες», «για 3 μήνες», «πρωί Δευτέρα και Πέμπτη» ή «συνεχίζει».</div>';
      el.querySelectorAll('[data-pi]').forEach((c) => c.addEventListener('change', () => { const i = Number(c.dataset.pi); if (c.checked) off.delete(i); else off.add(i); cnt(); }));
      cnt(); };
    const cnt = () => { const n = list().length - off.size; el.querySelector('[data-ok]').textContent = n > 0 ? `Δημιουργία ${n} ${n === 1 ? 'φαρμάκου' : 'φαρμάκων'}` : 'Κανένα νέο φάρμακο — κλείσιμο'; };
    q('txt').addEventListener('input', prev); q('from').addEventListener('change', prev); el.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => { lastTxt = null; setTimeout(prev, 0); })); prev();
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const l = list().filter((p, i) => !off.has(i)); if (!l.length) { close(); return; }
      const w = getWho(); if (!w) { ui.toast('Για ποιον;'); return; }
      const sp = q('sp')?.value || 'shared'; const f = M.ms(q('from').value) || Date.now(); const n = getNotify();
      await store.putMany(sp, l.map((p) => ({ id: null, set: { type: 'med', ...M.fromRx(p, w, f), ...n } })));
      close(); ui.toast(`✓ ${l.length} ${l.length === 1 ? 'φάρμακο' : 'φάρμακα'}`);
    };
  });
}

// ---- the list (all, or one person's) ----
const sec = (t, inner) => `<h2>${t}</h2><div class="list">${inner}</div>`;
export default {
  live: true,
  html([who] = []) {
    const l = M.all().filter((m) => !who || disp(m.who) === who); const on = l.filter((m) => !M.status(m).over), off = l.filter((m) => M.status(m).over); const bk = book(who);
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span></div>
    <div class="chips" style="margin-bottom:12px"><a class="chip ${who ? '' : 'on'}" href="#/meds" style="text-decoration:none">Όλοι</a>${people().map((p) => `<a class="chip ${p === who ? 'on' : ''}" href="#/meds/${encodeURIComponent(p)}" style="text-decoration:none">${ico(p)} ${esc(p)}</a>`).join('')}</div>
    <div class="grid2" style="margin-bottom:10px"><button class="btn primary" data-new>+ Φάρμακο</button><button class="btn" data-rx>📋 Από συνταγή</button></div>
    ${bk ? `<a class="note small" href="${bk}" style="display:block;text-decoration:none;color:inherit;margin-bottom:10px">${ico(who)} Βιβλιάριο υγείας: επισκέψεις, εμβόλια, βάρος ›</a>` : ''}
    ${l.length ? '' : '<div class="note">Φάρμακα με ώρες: «3 φορές την ημέρα για 10 μέρες», «κάθε μεσημέρι έως μια μέρα», «Δευ/Τετ/Παρ», «χωρίς τέλος» ή «κάθε 4 ώρες». Πατάς ✓ όταν δίνεις τη δόση και, για όποιο θες, έρχεται ειδοποίηση στην ώρα της (email ή στο κινητό). Με «📋 Από συνταγή» επικολλάς το κείμενο της συνταγής και φτιάχνονται όλα μαζί.</div>'}
    ${on.length ? sec('Τώρα', on.map((m) => card(m)).join('')) + stopBtns(on) : ''}
    ${off.length ? sec('Τελείωσαν', off.slice(0, 20).map((m) => card(m)).join('')) : ''}`;
  },
  mount(root, [who] = [], ui) {
    H.linkMedLogs();
    root.querySelector('[data-back]').addEventListener('click', () => ui.back());
    root.querySelector('[data-new]').addEventListener('click', () => medSheet(ui, null, who ? { who } : {}));
    root.querySelector('[data-rx]').addEventListener('click', () => rxSheet(ui, { who }));
    bindMeds(root, ui);
    const tm = setInterval(() => { if (!document.body.contains(root) || !location.hash.startsWith('#/meds')) clearInterval(tm); else if (!document.querySelector('.sheet-bg')) ui.render(); }, 60000);
  },
};
