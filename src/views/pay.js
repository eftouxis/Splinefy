// 💳 Έξοδα από το Πορτοφόλι Google: #/pay (άδεια, καταστήματα που θυμάται), κάρτα στην Αρχική για όσα περιμένουν απάντηση,
// και οι σύνδεσμοι των ειδοποιήσεων #/pay/edit|undo|skip|put/<id>
import { esc, eur, today, addDays, dShort, readLink } from '../util.js';
import * as G from '../gwallet.js';
import { isApp, appVersion, getApk } from '../native.js';
import { done } from '../done.js';
import { icon } from './common.js';

/** η βοηθητική εφαρμογή (android/pay): 'none' δεν υπάρχει, 'off' χωρίς άδεια, 'on' */
const helper = () => { try { return window.SplinefyApp.payHelper(); } catch (_) { return 'none'; } };
const when = (x) => { const t = today(), h = new Date(x.at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false }); return `${x.d === t ? 'σήμερα' : x.d === addDays(t, -1) ? 'χθες' : dShort(x.d)} ${h}`; };
const money = (x) => (x.eu ? eur(x.a) : `${x.a.toFixed(2).replace('.', ',')} ${esc(x.cur)}`);

/** ό,τι μπαίνει μόνο του, με την εφαρμογή ανοιχτή */
export async function take(ui) {
  const l = await G.run();
  if (l.length) ui.toast(l.length === 1 ? `Μπήκε: ${l[0].desc} ${eur(l[0].a)}` : `Μπήκαν ${l.length} έξοδα από το Πορτοφόλι`, 5000, l.length === 1 ? { label: 'Αναίρεση', fn: () => G.undo(l[0].gw) } : null);
  ui.refresh();
}

/** Αρχική: πρώτη φορά σε κατάστημα, ή μοιάζει με κάτι που έχεις ήδη γράψει */
export function payCard() {
  const l = G.waiting().filter((x) => !x.auto || x.dup); if (!l.length) return '';
  return `<div class="card" style="border-left:4px solid var(--teal)"><div class="row"><b class="grow">💳 Από το Πορτοφόλι${l.length > 1 ? ` (${l.length})` : ''}</b><a class="h-lnk" href="#/pay">ρυθμίσεις ›</a></div>
    ${l.slice(0, 5).map((x) => `<div style="margin-top:10px"><div class="row" style="gap:8px;align-items:baseline"><span class="grow" style="overflow-wrap:anywhere">${esc(x.r?.n || x.shop)} <span class="small muted">${when(x)}</span></span><b style="white-space:nowrap">${money(x)}</b></div>
      ${x.dup ? `<div class="small muted">Υπάρχει ήδη «${esc(x.dup.desc || x.dup.cat)}» με το ίδιο ποσό</div>
      <div class="row" style="margin-top:6px;gap:8px"><button class="btn sm grow" data-gwskip="${esc(x.id)}">Είναι το ίδιο</button><button class="btn sm ghost grow" data-gwgo="${esc(x.id)}">Είναι άλλο</button></div>`
      : `<div class="row" style="margin-top:6px;gap:8px"><button class="btn sm primary grow" data-gwgo="${esc(x.id)}">${x.r ? 'Καταχώριση' : 'Συμπλήρωσε'}</button><button class="btn sm ghost" data-gwskip="${esc(x.id)}" aria-label="Όχι έξοδο" style="width:auto">✕</button></div>`}</div>`).join('')}
    ${l.length > 5 ? `<div class="small muted" style="margin-top:8px">… και ${l.length - 5} ακόμα</div>` : ''}</div>`;
}
const say = (r) => done({ kind: 'Έξοδο', a: r.a, icon: icon(r), what: r.desc });
async function put(ui, x) { if (!x.auto) { ui.go(G.formHash(x)); return; } const r = await G.enter(x); if (r) say(r); ui.render(); }
export function bindPayCard(root, ui) {
  root.querySelectorAll('[data-gwgo]').forEach((b) => b.addEventListener('click', () => { const x = G.find(b.dataset.gwgo); if (x) put(ui, x); else ui.render(); }));
  root.querySelectorAll('[data-gwskip]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.gwskip; G.mark(id); ui.render(); ui.toast('Εντάξει, δεν μπαίνει', 5000, { label: 'Αναίρεση', fn: () => { G.mark(id, false); ui.render(); } }); }));
}

// πάτημα σε ειδοποίηση: γίνεται μία φορά και η διεύθυνση φεύγει από το ιστορικό
let acting = null;
async function act(h, ui) {
  const { k, ok } = readLink(h), i = k.indexOf('/'), what = k.slice(0, i), id = k.slice(i + 1);
  // το κινητό δίνει την ίδια σελίδα δύο φορές (applyHash και takeHash): η «Αλλαγή» ξανανοίγει τη φόρμα, οι άλλες γίνονται μία φορά
  if (acting === h && what !== 'edit') { ui.replace('#/'); return; }
  acting = h; setTimeout(() => { acting = null; }, 1500);
  await G.run();                                                   // ό,τι μπαίνει μόνο του μπαίνει πρώτα: η «Αλλαγή» ανοίγει την κίνηση
  const r = G.txOf(id), x = G.find(id);
  if (what === 'edit' && (r || x)) { ui.replace(r ? `#/edit/${r._sp}/${r.id}` : G.formHash(x)); return; }
  ui.replace('#/');
  if (!r && !x) { setTimeout(() => ui.toast('Έχει ήδη απαντηθεί', 3000), 300); return; }
  if (what === 'edit') return;
  const name = esc(r?.desc || x.r?.n || x.shop), a = eur(r?.a ?? x.a);
  setTimeout(async () => {
    if (!ok && !(await ui.confirm(what === 'put' ? `Να μπει ${name} ${a};` : `Να φύγει ${name} ${a};`, 'Ναι', false))) return;
    if (what === 'undo') { await G.undo(id); if (!r) ui.toast('Δεν μπαίνει'); ui.render(); }
    else if (what === 'skip') { G.mark(id); ui.toast('Εντάξει, δεν μπαίνει ξανά'); ui.render(); }
    else if (what === 'put' && x) put(ui, x);
  }, 300);
}

const HELPER = 'https://github.com/eftouxis/Splinefy/releases/download/pay-v1/Splinefy-Pliromes.apk';
const steps = (st) => `<div class="card"><b>${st === 'none' ? 'Χρειάζεται η βοηθητική εφαρμογή' : 'Λείπει η άδεια'}</b>
  ${st === 'none' ? `<div class="small" style="margin:8px 0;line-height:1.5">1. Play Store → η φωτογραφία σου πάνω δεξιά → Play Protect → ⚙️ → κλείσε τη σάρωση.<br>2. Πάτα «Λήψη», εγκατάστησέ την και άνοιξέ την.<br>3. Δώσε την άδεια που ζητάει.<br>4. Άνοιξε ξανά το Play Protect.</div>
  <button class="btn primary" data-get style="width:100%">Λήψη</button>
  <div class="small muted" style="margin-top:10px">Το Play Protect δεν αφήνει εφαρμογή εκτός Play Store να διαβάζει ειδοποιήσεις, γι' αυτό είναι χωριστή και μπαίνει μία φορά. Κρατάει μόνο τις πληρωμές του Πορτοφολιού (κατάστημα, ποσό, ώρα) και δεν έχει ίντερνετ.</div>`
  : '<div class="small" style="margin:8px 0">Άνοιξε τη βοηθητική εφαρμογή «Splinefy Πληρωμές» και ακολούθησε τα βήματα.</div><button class="btn primary" data-open style="width:100%">Άνοιγμα</button>'}</div>`;
export default {
  live: true, keepScroll: true,
  html([link]) {
    if (link) return '<div class="card center small muted">…</div>';
    const top = '<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow">💳 Πορτοφόλι Google</h1></div>';
    const l = Object.entries(G.shops()).sort((a, b) => a[1].n.localeCompare(b[1].n, 'el'));
    const list = l.length ? `<h2>Καταστήματα που θυμάται</h2><div class="list">${l.map(([k, r]) => `<div class="item" style="display:block"><div style="overflow-wrap:anywhere"><b>${esc(r.n)}</b> <span class="small muted">${esc(r.c || '')} · ${esc(G.forTxt(r.f))}</span>${r.s && r.s !== r.n ? `<div class="small muted">${esc(r.s)}</div>` : ''}</div>
      <div class="row" style="gap:8px;margin-top:6px"><div class="seg grow" data-gwk="${esc(k)}"><button type="button" data-ask="" class="${r.ask ? '' : 'on'}">Μόνο του</button><button type="button" data-ask="1" class="${r.ask ? 'on' : ''}">Να ρωτάει</button></div><button class="btn sm ghost" data-forget="${esc(k)}" style="width:auto">Ξέχνα το</button></div></div>`).join('')}</div>` : '';
    if (!isApp) return `${top}<div class="card">Δουλεύει μόνο στην εφαρμογή για Android.</div>${list}`;
    if (!G.ready()) return `${top}<div class="card">Χρειάζεται η νέα έκδοση της εφαρμογής (33, έχεις ${appVersion()}).<button class="btn primary" data-apk style="width:100%;margin-top:10px">Λήψη</button></div>${list}`;
    return `${top}${helper() === 'on' ? `<div class="card"><label class="row" style="gap:10px"><input type="checkbox" data-on style="width:auto" ${G.on() ? 'checked' : ''}><span class="grow">Έξοδα από τις πληρωμές με το κινητό</span></label>
      <div class="small muted" style="margin-top:8px">Την πρώτη φορά σε κάθε κατάστημα ρωτάει. Μετά μπαίνει μόνο του.</div></div>` : steps(helper())}${payCard()}${list}`;
  },
  mount(root, [link], ui) {
    if (link) { act(link, ui); return; }
    G.conf();                     // πριν δοθεί η άδεια: το κινητό διαβάζει τότε και όσες ειδοποιήσεις είναι ήδη στην οθόνη
    const S = window.SplinefyApp, on = (q, f) => root.querySelector(q)?.addEventListener('click', f);
    on('[data-back]', () => ui.back()); on('[data-apk]', getApk); on('[data-get]', () => S.openUrl(HELPER)); on('[data-open]', () => S.payOpen());
    root.querySelector('[data-on]')?.addEventListener('change', async (e) => { await G.setOn(e.target.checked); G.conf(); });
    root.querySelectorAll('[data-gwk]').forEach((s) => s.addEventListener('click', async (e) => { const v = e.target.dataset.ask; if (v === undefined) return; await G.setAsk(s.dataset.gwk, !!v); G.conf(); ui.render(); }));
    root.querySelectorAll('[data-forget]').forEach((b) => b.addEventListener('click', async () => { await G.forget(b.dataset.forget); G.conf(); ui.toast('Την επόμενη φορά θα ρωτήσει'); ui.render(); }));
    bindPayCard(root, ui);
  },
};
