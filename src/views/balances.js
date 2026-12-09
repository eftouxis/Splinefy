// Στατιστικά → Υπόλοιπα: Ισολογισμός (like Monefy), Χαρά ↔ Άλκης, Φίλιππος
import { esc, eur, today, parseAmount } from '../util.js';
import { movements, debt, totals, SAVE } from '../ledger.js';
import { norm } from '../util.js';
import * as store from '../store.js';
import * as PL from '../plan.js';
import { sheet } from './lessons/ui.js';

const balPref = () => store.records('pref', [PL.goalSpace()]).find((r) => r.id === 'bal') || { start: store.records('tx').reduce((m, r) => (r.d && r.d < m ? r.d : m), `${new Date().getFullYear()}-01-01`), open: 0 };   // default: from the first movement
const looksSaving = (t) => /αποταμιευσ|επενδυσ|\betf\b/.test(norm(t));
function misbooked() {
  const tx = store.records('tx').filter((r) => r.kind === 'Έξοδο' && !SAVE.has(r.cat) && r.d >= `${new Date().getFullYear() - 1}-01-01` && looksSaving(r.desc) && !r.svok && store.state.data[r._sp]?.recs.has(r.id));
  const rec = store.records('rec').filter((r) => r.kind === 'Έξοδο' && !SAVE.has(r.cat) && !r.svok && looksSaving(r.name));
  return { tx, rec, sum: tx.reduce((s, r) => s + (r.a || 0), 0) };
}
export function balancesHtml() {
  const mb = misbooked();
  const items = [...mb.tx, ...mb.rec], n = items.length;
  const fix = n ? `<div class="card" style="border-left:4px solid #e0a030"><b>${n === 1 ? 'Αυτό μοιάζει με επένδυση/αποταμίευση' : `Αυτά τα ${n} μοιάζουν με επενδύσεις/αποταμίευση`}, αλλά μετράει${n === 1 ? '' : 'ν'} στα έξοδα:</b>
      ${items.map((r) => `<div class="row small" style="gap:6px;border-top:1px solid var(--line);padding:6px 0;margin-top:4px"><span class="grow">${esc(r.desc || r.name)} <b>${eur(r.a)}</b> <span class="muted">· ${r.d ? r.d.split('-').reverse().join('/') : 'επαναλαμβανόμενο'} · ${esc(r.cat)}</span></span>
        <button class="btn sm primary" data-sv-yes="${esc(r._sp)}|${esc(r.id)}" style="width:auto">Επένδυση</button><button class="btn sm ghost" data-sv-no="${esc(r._sp)}|${esc(r.id)}" style="width:auto">Όχι, έξοδο</button></div>`).join('')}
      <div class="small muted" style="margin-top:4px">Οι επενδύσεις (π.χ. ETF) δεν μετράνε στα έξοδα· είναι λεφτά σου στην άκρη.</div></div>` : '';
  const t = today(); const me = store.state.user; const list = movements(); const d = debt(list); const owe = d.alkisMinusShare;
  const pr = balPref(); const z = totals(list, me, pr.start, t);
  const bal = (pr.open || 0) + z.inc - z.exp;             // investments / savings are still my money: not subtracted
  return `${fix}<div class="card" data-bal style="cursor:pointer"><div class="label small muted">⚖️ Ισολογισμός από ${pr.start.split('-').reverse().join('/')}</div>
      <div class="big ${bal < 0 ? 'neg' : 'pos'}">${eur(bal)}</div>
</div>
`;
}
export function balancesMount(root, ui) {
  const svSet = (v, set) => { const [sp, id] = v.split('|'); return store.put(sp, id, set); };
  root.querySelectorAll('[data-sv-yes]').forEach((b) => b.addEventListener('click', async () => { await svSet(b.dataset.svYes, { cat: 'Επενδύσεις' }); ui.toast('Έγινε Επένδυση ✓'); }));
  root.querySelectorAll('[data-sv-no]').forEach((b) => b.addEventListener('click', async () => { await svSet(b.dataset.svNo, { svok: 1 }); ui.toast('Μένει έξοδο ✓'); }));
  root.querySelector('[data-bal]')?.addEventListener('click', () => {
    const pr = balPref();
    sheet(`<div class="mid">⚖️ Ισολογισμός</div><div class="small muted">Όλα σου τα έσοδα μείον όλα σου τα έξοδα (το μερίδιό σου) από μια ημερομηνία.</div>
      <div class="grid2" style="margin-top:10px"><label class="f"><span>Από</span><input type="date" name="start" value="${esc(pr.start)}"></label>
      <label class="f"><span>Αρχικό ποσό (€)</span><input name="open" inputmode="decimal" value="${esc(pr.open ? String(pr.open).replace('.', ',') : '')}" placeholder="0"></label></div>
      <button class="btn primary" data-ok>Αποθήκευση</button><button class="btn ghost" data-no>Άκυρο</button>`, (el, close) => {
      el.querySelector('[data-no]').onclick = close;
      el.querySelector('[data-ok]').onclick = async () => { await store.put(PL.goalSpace(), 'bal', { type: 'pref', start: el.querySelector('[name=start]').value || `${new Date().getFullYear()}-01-01`, open: parseAmount(el.querySelector('[name=open]').value) || 0 }); close(); };
    });
  });
}
