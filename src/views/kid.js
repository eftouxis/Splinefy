// #/kid — παιδί' money that Α keeps: what came in (gifts, allowances), what went out (expenses for him), balance
import { KID, AB, tou } from '../who.js';
import { esc, eur, today, dShort, MSHORT } from '../util.js';
import { movements, fx } from '../ledger.js';
import { bindEdit, ICON } from './common.js';
import * as H from '../health.js';
import { lst } from '../main.js';

let selY = 'all';
export default {
  live: true,
  html() {
    const t = today();
    const all = movements().filter((r) => r._sp === 'shared' && r.d <= t && !r.skipped).map((r) => ({ r, T: fx(r).T })).filter((x) => Math.abs(x.T) > 0.004)
      .sort((a, b) => (a.r.d < b.r.d ? -1 : a.r.d > b.r.d ? 1 : 0));
    let run = 0; for (const x of all) { run += x.T; x.bal = run; }
    const bal = run;
    const yrs = [...new Set(all.map((x) => x.r.d.slice(0, 4)))].sort().reverse();
    const sel = selY === 'all' ? all : all.filter((x) => x.r.d.startsWith(selY));
    const own = sel.filter((x) => x.r.kind !== 'Μεταφορά');   // κατάθεση στον λογαριασμό του δεν είναι έξοδο: φαίνεται στο 🏦
    const inn = own.filter((x) => x.T > 0).reduce((s, x) => s + x.T, 0), out = own.filter((x) => x.T < 0).reduce((s, x) => s - x.T, 0);
    const by = (pos) => { const m = new Map(); for (const x of own) if ((x.T > 0) === pos) { const c = x.r.kind === 'Μεταφορά' ? (pos ? 'Ανάληψη από λογαριασμό του' : 'Κατάθεση στον λογαριασμό του') : x.r.cat || '—'; m.set(c, (m.get(c) || 0) + Math.abs(x.T)); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    // κάθε ποσό → Κινήσεις του παιδιού (με τη χρονιά που βλέπεις και την κατηγορία)
    const rg = selY === 'all' ? { from: '2000-01-01', to: '2100-12-31' } : { from: `${selY}-01-01`, to: `${selY}-12-31` };
    const pl = (o) => lst({ q: '', view: 'phil', ...rg, ...o });
    const yRows = yrs.map((y) => { const l = all.filter((x) => x.r.d.startsWith(y)), l2 = l.filter((x) => x.r.kind !== 'Μεταφορά'); const i = l2.filter((x) => x.T > 0).reduce((s, x) => s + x.T, 0), o = l2.filter((x) => x.T < 0).reduce((s, x) => s - x.T, 0); return `<tr class="click" data-y="${y}"><td>${y}</td><td class="r pos">${eur(i)}</td><td class="r">${eur(o)}</td><td class="r">${eur(l[l.length - 1].bal)}</td></tr>`; }).join('');
    const rows = sel.slice().reverse().slice(0, 300);
    let html = '', lastM = '';
    for (const x of rows) {
      const m = x.r.d.slice(0, 7);
      if (m !== lastM) { html += `<div class="day">${MSHORT[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</div>`; lastM = m; }
      const r = x.r, inn = x.T > 0;
      html += `<div class="item" data-edit="${esc(r._sp)}/${esc(r.id)}"><div class="dot">${r.kind === 'Μεταφορά' ? '⇄' : ICON[r.cat] || '•'}</div>
        <div class="grow"><div class="t">${esc(r.desc || r.cat || '')}</div><div class="s">${dShort(r.d)} · ${esc(r.kind === 'Μεταφορά' ? (inn ? 'από τον λογαριασμό του' : 'στον λογαριασμό του') : r.cat || '')}</div></div>
        <div class="right"><div class="amt ${inn ? 'pos' : ''}">${inn ? '+' : '−'}${eur(Math.abs(x.T))}</div><div class="small muted">υπόλ. ${eur(x.bal)}</div></div></div>`;
    }
    // 🏦 ό,τι πήγε στον λογαριασμό του δεν χάθηκε: φαίνεται χωριστά, και μαζί το σύνολο που έχει
    const bank = -all.filter((x) => x.r.kind === 'Μεταφορά').reduce((s2, x) => s2 + x.T, 0);
    const kid = H.profiles().find((x) => !x.adult && H.firstName(x) === KID); const age = kid?.birth ? H.ageAt(t, kid.id) : '';
    // πορεία: πόσα είχε στο τέλος κάθε μήνα (κουμπαράς + λογαριασμός)
    const pts = []; { let c = 0, b = 0; const m = new Map(); for (const x of all) { c += x.T; if (x.r.kind === 'Μεταφορά') b -= x.T; m.set(x.r.d.slice(0, 7), c + b); } for (const [k, v] of m) pts.push([k, v]); }
    const spark = (() => { if (pts.length < 3) return ''; const W = 300, Hh = 46, v = pts.map((x) => x[1]), lo = Math.min(0, ...v), hi = Math.max(...v), k = hi - lo || 1;
      const P2 = v.map((y, i) => `${((i / (v.length - 1)) * (W - 4) + 2).toFixed(1)},${(Hh - 3 - ((y - lo) / k) * (Hh - 6)).toFixed(1)}`).join(' ');
      return `<svg viewBox="0 0 ${W} ${Hh}" style="width:100%;height:46px;display:block;margin-top:8px"><polyline points="${P2}" fill="none" stroke="var(--teal)" stroke-width="2" stroke-linejoin="round"/></svg><div class="row small muted" style="text-align:left"><span class="grow">${MSHORT[Number(pts[0][0].slice(5)) - 1]} ${pts[0][0].slice(0, 4)}</span><span>σήμερα</span></div>`; })();
    return `<div class="top"><button class="btn sm ghost" data-back>‹</button><span class="grow"></span></div>
    <div class="card" style="text-align:center;padding:18px 16px">
      <div style="font-size:40px;line-height:1">${H.kidFace(KID)}</div>
      <div style="font-weight:700;margin-top:6px">Τα λεφτά ${tou(KID)}${age ? ` <span class="small muted" style="font-weight:400">· ${esc(age)}</span>` : ''}</div>
      <div class="row" style="gap:10px;margin-top:12px;align-items:stretch">
        <div class="grow" style="background:var(--chip);border-radius:14px;padding:10px 6px"><div style="font-size:22px">🐷</div><div class="small muted">${bal >= 0 ? 'Κουμπαράς (τα κρατάτε)' : 'Χρωστάει στον κουμπαρά'}</div><div style="font-size:22px;font-weight:800" class="${bal >= 0 ? '' : 'neg'}">${eur(Math.abs(bal))}</div></div>
        ${Math.abs(bank) > 0.004 ? `<div class="grow" style="background:var(--chip);border-radius:14px;padding:10px 6px"><div style="font-size:22px">🏦</div><div class="small muted">Στον λογαριασμό του</div><div style="font-size:22px;font-weight:800">${eur(bank)}</div></div>` : ''}
      </div>
      ${Math.abs(bank) > 0.004 ? `<div style="margin-top:10px">Έχει συνολικά <b class="pos">${eur(bal + bank)}</b></div>` : ''}
      ${spark}</div>
    <div class="grid3 quick" style="margin-bottom:12px"><a class="btn green" href="#/add/inc?for=${KID}">🎁 Μπήκαν</a><a class="btn red" href="#/add/exp?for=${KID}">🛍️ Ξόδεψε</a><a class="btn blue" href="#/add/trf?for=${KID}">🏦 Λογαριασμός</a></div>
    <div class="small muted" style="margin:-4px 2px 12px">🎁 δώρα, επιδόματα · 🛍️ ό,τι πληρώνεται από τα δικά του · ό,τι του αγοράζετε εσείς γράφεται «Για ποιον: ${AB}».</div>
    <div class="chips" style="margin-bottom:10px">${[['all', 'Όλα'], ...yrs.map((y) => [y, y])].map(([v, l]) => `<button class="chip ${String(selY) === v ? 'on' : ''}" data-sy="${v}">${l}</button>`).join('')}</div>
    <div class="grid2"><div class="card kpi"><div class="label" ${pl({ kind: 'Έσοδο' })}>🎁 Μπήκαν${selY === 'all' ? '' : ' ' + selY} ›</div><div class="mid pos" ${pl({ kind: 'Έσοδο' })}>${eur(inn)}</div>
        <div class="small">${by(true).slice(0, 5).map(([c, v]) => `<div ${c.includes('λογαριασμό') ? '' : pl({ kind: 'Έσοδο', cat: c })}>${ICON[c] || '•'} ${esc(c)} <b>${eur(v)}</b></div>`).join('')}</div></div>
      <div class="card kpi"><div class="label" ${pl({ kind: 'Έξοδο' })}>🛍️ Ξοδεύτηκαν${selY === 'all' ? '' : ' ' + selY} ›</div><div class="mid" ${pl({ kind: 'Έξοδο' })}>${eur(out)}</div>
        <div class="small">${by(false).slice(0, 6).map(([c, v]) => `<div ${c.includes('λογαριασμό') ? '' : pl({ kind: 'Έξοδο', cat: c })}>${ICON[c] || '•'} ${esc(c)} <b>${eur(v)}</b></div>`).join('')}</div></div></div>
    ${selY === 'all' && yrs.length ? `<div class="card"><table class="t st"><tr><th>Έτος</th><th class="r">Μπήκαν</th><th class="r">Ξοδεύτηκαν</th><th class="r">Υπόλοιπο</th></tr>${yRows}</table></div>` : ''}
    <h2>Κινήσεις</h2>
    <div class="list">${html || '<div class="item muted">Καμία κίνηση</div>'}</div>`;
  },
  mount(root, p, ui) {
    root.querySelector('[data-back]').addEventListener('click', () => ui.back());
    root.querySelectorAll('[data-sy]').forEach((b) => b.addEventListener('click', () => { selY = b.dataset.sy; ui.render(); }));
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => { selY = b.dataset.y; ui.render(); }));
    bindEdit(root, ui);
  },
};
