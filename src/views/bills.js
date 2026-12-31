// #/bills — Λογαριασμοί σπιτιού: ανά είδος (ρεύμα, νερό, κοινόχρηστα…), ανά χρονιά ή δικό σου διάστημα, με καταναλώσεις
import { esc, eur, today, dFull, MSHORT, MONTHS, monthLabel, addMonths, norm } from '../util.js';
import * as ST from '../stats.js';
import { isBld, periodMonth } from '../ledger.js';
import { bars } from './stats.js';

const UNIT = { heat: 'μον.', 'Ρεύμα': 'kWh', 'Νερό': 'm³', 'Θέρμανση': 'μον.', 'Κοινόχρηστα': 'μον.', 'Φυσικό αέριο': 'kWh', 'Αέριο': 'kWh' };
const IC = { heat: '🔥', 'Ρεύμα': '⚡', 'Νερό': '💧', 'Θέρμανση': '🔥', 'Φυσικό αέριο': '🔥', 'Αέριο': '🔥', 'Κοινόχρηστα': '🏢', 'Τηλέφωνο': '📞', 'Internet': '🌐', 'Ίντερνετ': '🌐', 'Κινητό': '📱', 'Ασφάλεια': '🛡️', 'Ασφάλειες': '🛡️', 'Ενοίκιο': '🏠', 'ΕΝΦΙΑ': '🏛️', 'Δήμος': '🏛️', 'Συνδρομές': '📺' };
const ic = (k) => IC[k] || Object.entries(IC).find(([n]) => k.toLowerCase().includes(n.toLowerCase()))?.[1] || '📄';
const num = (x, d = 0) => x.toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtD = (s) => `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const minusYear = (d) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`.replace(/-02-29$/, '-02-28');

let rg = (() => { try { return JSON.parse(localStorage.getItem('bills-rg')) || { k: '12m' }; } catch { return { k: '12m' }; } })();
const RG = [['12m', '12 μήνες'], ['y', 'Φέτος'], ['py', 'Πέρσι'], ['all', 'Όλα'], ['c', 'Από–έως']];
function rangeOf() {
  const t = today(); const Y = Number(t.slice(0, 4));
  if (rg.k === '12m') return [addMonths(`${t.slice(0, 7)}-01`, -11), t];
  if (rg.k === 'y') return [`${Y}-01-01`, t];
  if (rg.k === 'py') return [`${Y - 1}-01-01`, `${Y - 1}-12-31`];
  if (rg.k === 'all') return ['2000-01-01', t];
  return [rg.from || `${Y}-01-01`, rg.to || t];
}
// Κοινόχρηστα: η κατανάλωση είναι μονάδες θέρμανσης, οπότε €/μονάδα = κατανάλωση θέρμανσης € / μονάδες
const sum = (l) => { const a = l.reduce((s, b) => s + b.a, 0); const wc = l.filter((b) => b.cons > 0); const c = wc.reduce((s, b) => s + b.cons, 0);
  const wh = wc.filter((b) => b.heat > 0); const h = l.reduce((s, b) => s + (b.heat || 0), 0), f = l.reduce((s, b) => s + (b.fix || 0), 0);
  const per = wh.length ? wh.reduce((s, b) => s + b.heat, 0) / wh.reduce((s, b) => s + b.cons, 0) : c ? wc.reduce((s, b) => s + b.a, 0) / c : 0;
  return { a, c, per, n: l.length, h, f }; };
const n2 = (x) => num(x, 2).replace(/,00$/, '');
const perOf = (b) => (isBld(b.kind) || isHeat(b.kind) ? (b.heat || 0) / b.cons : (b.a || 0) / b.cons);      // κοινόχρηστα: μόνο η χρέωση κατανάλωσης, όχι όλο το ποσό
const inR = (b, f, t) => b.d >= f && b.d <= t;
function rangeBar(f, t) {
  return `<div class="chips" style="margin-bottom:6px">${RG.map(([k, l]) => `<button class="chip ${rg.k === k ? 'on' : ''}" data-rg="${k}">${l}</button>`).join('')}</div>
    ${rg.k === 'c' ? `<div class="row" style="gap:6px;margin-bottom:8px"><input type="date" data-rgf value="${esc(f)}" style="flex:1"><span class="small muted">έως</span><input type="date" data-rgt value="${esc(t)}" style="flex:1"></div>`
    : rg.k === 'all' ? '' : `<div class="small muted" style="margin:0 4px 8px">${fmtD(f)} – ${fmtD(t)}</div>`}`;
}
// 🔥 Θέρμανση: το μέρος των κοινοχρήστων που είναι πάγιο + κατανάλωση, στον μήνα που ΑΦΟΡΑ (όχι στον μήνα που πληρώθηκε). Δεν προστίθεται στο σύνολο: είναι ήδη μέσα στα Κοινόχρηστα
const HEAT = 'heat', isHeat = (k) => k === HEAT;
const heatBills = () => { const l = ST.cube().bills.filter((b) => isBld(b.kind)).map((b) => ({ ...b, kind: HEAT, d: `${periodMonth(b.period, b.d)}-01`, a: Math.round(((b.heat || 0) + (b.fix || 0)) * 100) / 100 })); return l.some((b) => b.a > 0) ? l : []; };
const money = (v) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${eur(Math.abs(v))}`;
const dCell = (x, p) => { const v = x - p; return Math.abs(v) < 0.005 ? '<span class="muted">=</span>' : `<span class="${v > 0 ? 'neg' : 'pos'}">${money(v)}</span>${p ? `<span class="sub">${dlt(x, p)}</span>` : ''}`; };
let hm = null;                                // μήνας που συγκρίνεται στη Θέρμανση
/** ο ίδιος μήνας κάθε χρονιά, με τη διαφορά από την προηγούμενη */
function monthCard(all) {
  const on = all.filter((b) => b.a > 0); if (!on.length) return '';
  const m = hm || on[0].d.slice(5, 7); const ys = [...new Set(all.filter((b) => b.d.slice(5, 7) === m).map((b) => b.d.slice(0, 4)))].sort().reverse();
  const at = new Map(ys.map((y) => [y, sum(all.filter((b) => b.d.startsWith(`${y}-${m}`)))]));
  return `<div class="card"><select data-hm style="margin-bottom:8px">${MONTHS.map((n, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}" ${v === m ? 'selected' : ''}>${n}</option>`; }).join('')}</select>
    ${ys.length ? `<table class="t cmpt" style="width:100%"><tr><th></th><th class="r">Θέρμανση</th><th class="r">μον.</th><th class="r">Διαφορά</th></tr>
    ${ys.map((y) => { const s = at.get(y), p = at.get(String(Number(y) - 1)); return `<tr><td><b>${y}</b></td><td class="r">${s.a ? `<b>${eur(s.a)}</b>${s.f ? `<span class="sub">πάγιο ${eur(s.f)}</span>` : ''}` : '—'}</td><td class="r">${s.c ? `${n2(s.c)}${s.h ? `<span class="sub">${num(s.h / s.c, 2)} €/μον.</span>` : ''}` : '—'}</td><td class="r">${p && (s.a || p.a) ? dCell(s.a, p.a) : ''}</td></tr>`; }).join('')}</table>` : '<div class="small muted">Κανένας λογαριασμός για αυτόν τον μήνα</div>'}</div>`;
}
const consTxt = (s, k) => (s.c && UNIT[k] ? `${num(s.c)} ${UNIT[k]} · ${num(s.per, 3)} €/${UNIT[k]}` : '');

function home() {
  const B = ST.cube().bills; const [f, t] = rangeOf(); const pf = minusYear(f), pt = minusYear(t);
  const kinds = [...new Set(B.map((b) => b.kind))].map((k) => ({ k, s: sum(B.filter((b) => b.kind === k && inR(b, f, t))), p: sum(B.filter((b) => b.kind === k && inR(b, pf, pt))) }))
    .filter((x) => x.s.n || rg.k !== 'all').sort((a, b) => b.s.a - a.s.a);
  const tot = kinds.reduce((s, x) => s + x.s.a, 0), ptot = kinds.reduce((s, x) => s + x.p.a, 0);
  const H = heatBills(), hs = sum(H.filter((b) => inR(b, f, t))), hp = sum(H.filter((b) => inR(b, pf, pt)));
  const pc = (s, p) => (rg.k !== 'all' && p.a ? `<div class="small ${s.a > p.a ? 'neg' : 'pos'}">${s.a > p.a ? '▲' : '▼'} ${Math.round(Math.abs(s.a - p.a) / p.a * 100)}%</div>` : '');
  const heatRow = H.length ? `<div class="item click" data-kind="${HEAT}" style="padding-left:34px"><div class="dot">🔥</div>
    <div class="grow"><div class="t">Θέρμανση</div><div class="s">στα Κοινόχρηστα${hs.c ? ` · ${num(hs.c)} μον.` : ''}</div></div><div style="text-align:right"><div class="amt">${eur(hs.a)}</div>${pc(hs, hp)}</div></div>` : '';
  return `<div class="top"><button class="btn sm ghost" data-back="#/apps">‹</button><span class="grow"></span></div>
  ${rangeBar(f, t)}
  <div class="card kpi"><div class="label">Σύνολο λογαριασμών</div><div class="mid">${eur(tot)}</div>${rg.k !== 'all' && ptot ? `<div class="small muted">ίδιο διάστημα πριν ένα χρόνο ${eur(ptot)}</div>` : ''}</div>
  <div class="list">${kinds.map(({ k, s, p }) => `<div class="item click" data-kind="${esc(k)}"><div class="dot">${ic(k)}</div>
    <div class="grow"><div class="t">${esc(k)} <span class="cnt">${s.n}</span></div><div class="s">${consTxt(s, k) || (s.n ? `μ.ο. ${eur(s.a / s.n)} ο λογαριασμός` : 'κανένας σε αυτό το διάστημα')}</div></div>
    <div style="text-align:right"><div class="amt">${eur(s.a)}</div>${pc(s, p)}</div></div>${isBld(k) ? heatRow : ''}`).join('') || '<div class="item muted">Κανένας λογαριασμός ακόμα</div>'}</div>`;
}

let bq = '';                                  // search inside the card (amount, date, period, consumption, description)
const bqm = (b, u) => { if (!bq) return true; const t = norm(`${b.desc} ${dFull(b.d)} ${b.d.slice(5, 7)}/${b.d.slice(0, 4)} ${b.period} ${eur(b.a)} ${b.a} ${b.cons ?? ''} ${u || ''}`);
  return norm(bq).split(/\s+/).filter(Boolean).every((w) => t.includes(w) || t.replace(/\./g, '').includes(w.replace(/\./g, ''))); };
let cm = (() => { try { return localStorage.getItem('bills-cm') || 'a'; } catch { return 'a'; } })();   // διάγραμμα: € ή κατανάλωση
const pct = (x, p) => (p ? Math.round(((x - p) / p) * 100) : null);
const dlt = (x, p, goodDown = true) => { const v = pct(x, p); if (v == null || !isFinite(v)) return '<span class="muted">—</span>'; const up = v > 0; return `<span class="${v === 0 ? 'muted' : up === goodDown ? 'neg' : 'pos'}">${v === 0 ? '=' : up ? '▲' : '▼'} ${Math.abs(v)}%</span>`; };
const ym = (d) => d.slice(0, 7);
const mLbl = (m) => `${MSHORT[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const monthsIn = (f, t) => { const out = []; let m = f.slice(0, 7); const e = t.slice(0, 7); while (m <= e && out.length < 400) { out.push(m); m = addMonths(`${m}-01`, 1).slice(0, 7); } return out; };
function kind(k) {
  const ht = isHeat(k), all = (ht ? heatBills() : ST.cube().bills.filter((b) => b.kind === k)).sort((a, b) => (a.d < b.d ? 1 : -1));
  const [f0, t] = rangeOf(); const f = rg.k === 'all' ? (all.length ? all[all.length - 1].d : t) : f0;
  const l = all.filter((b) => inR(b, f, t)); const lq = l.filter((b) => bqm(b, UNIT[k]));
  const pf = minusYear(f), pt = minusYear(t); const pl = all.filter((b) => inR(b, pf, pt));
  const s = sum(l), p = sum(pl), name = ht ? 'Θέρμανση' : k; const cmp = rg.k !== 'all';
  const u = UNIT[k]; const hasCons = !!u && all.some((b) => b.cons > 0); const hasHeat = all.some((b) => b.heat > 0 || b.fix > 0);
  const nM = Math.max(1, monthsIn(f, t).length);
  // ── σύγκριση με το ίδιο διάστημα πέρσι
  const row = (lbl, a, b, fmt, goodDown = true, nod = false) => `<tr><td>${lbl}</td><td class="r"><b>${a ? fmt(a) : '—'}</b></td>${cmp ? `<td class="r muted">${b ? fmt(b) : '—'}</td><td class="r">${a && b && !nod ? dlt(a, b, goodDown) : ''}</td>` : ''}</tr>`;
  const cmpCard = `<div class="card"><table class="t cmpt" style="width:100%"><tr><th></th><th class="r">${cmp ? 'Τώρα' : 'Σύνολο'}</th>${cmp ? '<th class="r">Πέρσι</th><th class="r">Διαφορά</th>' : ''}</tr>
    ${row(ht ? 'Θέρμανση' : 'Πληρώσαμε', s.a, p.a, eur)}
    ${hasCons ? row(hasHeat ? 'Μονάδες' : 'Κατανάλωση', s.c, p.c, (v) => `${num(v)} ${u}`) : ''}
    ${hasHeat ? row('Κατανάλωση €', s.h, p.h, eur) + row('Πάγιο', s.f, p.f, eur) : ''}
    ${hasCons ? row(`€ / ${u}`, s.per, p.per, (v) => `${num(v, 3)} €`) : ''}
    ${row('Ανά μήνα', s.a / nM, p.n ? p.a / nM : 0, eur)}
    ${ht ? '' : row('Λογαριασμοί', s.n, p.n, (v) => num(v), false, true)}
  </table>${cmp ? `<div class="small muted" style="margin-top:4px">Πέρσι = ${fmtD(pf)} – ${fmtD(pt)}</div>` : ''}</div>`;
  // ── μήνα με μήνα (με βάση την ημερομηνία του λογαριασμού)
  const byM = (list) => { const m = new Map(); for (const b of list) { const k2 = ym(b.d); const o = m.get(k2) || { a: 0, c: 0 }; o.a += b.a; o.c += b.cons || 0; m.set(k2, o); } return m; };
  const cur = byM(l), prev = byM(pl);
  const months = rg.k === 'all' ? [] : monthsIn(f, t);
  const val = (o) => (o ? (cm === 'c' ? o.c : o.a) : 0);
  const fmtV = cm === 'c' ? (v) => `${num(v)} ${u}` : eur;
  let chart = '';
  if (months.length && months.length <= 24) {
    const ser = [{ name: 'Αυτή η περίοδος', cls: cm === 'c' ? 's-inc' : 's-exp', values: months.map((m) => val(cur.get(m))), fmt: fmtV }];
    if (cmp) ser.push({ name: 'Πριν ένα χρόνο', cls: 's-prev', values: months.map((m) => val(prev.get(minusYear(`${m}-01`).slice(0, 7)))), fmt: fmtV });
    chart = bars(months.map(mLbl), ser, [], 230);
  } else {                                     // «Όλα» ή μεγάλο διάστημα: ανά χρονιά
    const ys = [...new Set(l.map((b) => b.d.slice(0, 4)))].sort();
    chart = bars(ys, [{ name: cm === 'c' ? u : '€', cls: cm === 'c' ? 's-inc' : 's-exp', values: ys.map((y) => { const z = sum(l.filter((b) => b.d.startsWith(y))); return cm === 'c' ? z.c : z.a; }), fmt: fmtV }], [], 230);
  }
  const chartCard = l.length ? `<div class="card">${hasCons ? `<div class="seg fit" data-cm style="margin-bottom:8px"><button type="button" data-v="a" class="${cm === 'a' ? 'on' : ''}">💶 Ποσό</button><button type="button" data-v="c" class="${cm === 'c' ? 'on' : ''}">${ic(k)} Κατανάλωση</button></div>` : ''}${chart}</div>` : '';
  const mRows = months.slice().reverse().filter((m) => { const c = cur.get(m), q = prev.get(minusYear(`${m}-01`).slice(0, 7)); return ht ? c?.a || q?.a : c || q; });
  const mTable = mRows.length ? `<h2>Μήνα με μήνα</h2><div class="card" style="overflow-x:auto"><table class="t cmpt" style="width:100%"><tr><th>Μήνας</th><th class="r">€${cmp ? '<span class="sub">πέρσι</span>' : ''}</th>${hasCons ? `<th class="r">${u}${cmp ? '<span class="sub">πέρσι</span>' : ''}</th>` : ''}${cmp ? '<th class="r">Διαφ. €</th>' : ''}</tr>
    ${mRows.map((m) => { const c = cur.get(m), q = prev.get(minusYear(`${m}-01`).slice(0, 7)); return `<tr ${c ? `class="click" data-bm="${m.slice(5, 7)}/${m.slice(0, 4)}"` : ''}><td>${mLbl(m)}</td><td class="r">${c && (c.a || !ht) ? `<b>${eur(c.a)}</b>` : '—'}${cmp ? `<span class="sub">${q && (q.a || !ht) ? eur(q.a) : '—'}</span>` : ''}</td>${hasCons ? `<td class="r">${c?.c ? num(c.c) : '—'}${cmp ? `<span class="sub">${q?.c ? num(q.c) : '—'}</span>` : ''}</td>` : ''}${cmp ? `<td class="r">${c && q ? dCell(c.a, q.a) : ''}</td>` : ''}</tr>`; }).join('')}
  </table><div class="small muted" style="margin-top:4px">Κάθε λογαριασμός μετράει στον μήνα που ${ht ? 'αφορά, όχι σε αυτόν που πληρώθηκε' : 'εκδόθηκε'} · πάτα έναν μήνα για τους λογαριασμούς του.</div></div>` : '';
  // ── ανά χρονιά, και «ως σήμερα» για σύγκριση χρονιών στο ίδιο σημείο
  const md = t.slice(5); const yrs = [...new Set(all.map((b) => b.d.slice(0, 4)))].sort().reverse().map((y) => ({ y, ...sum(all.filter((b) => b.d.startsWith(y))), ytd: sum(all.filter((b) => b.d >= `${y}-01-01` && b.d <= `${y}-${md}`)) }));
  const yTable = `<h2>Ανά χρονιά</h2><div class="card" style="overflow-x:auto"><table class="t cmpt" style="width:100%"><tr><th>Έτος</th><th class="r">Σύνολο</th><th class="r">ως ${md.slice(3)}/${md.slice(0, 2)}</th>${hasCons ? `<th class="r">${u}</th><th class="r">€/${u}</th>` : ''}</tr>
    ${yrs.map((r) => `<tr class="click" data-y="${r.y}"><td><b>${r.y}</b></td><td class="r">${eur(r.a)}${ht ? '' : `<span class="sub">${r.n} λογ.</span>`}</td><td class="r">${eur(r.ytd.a)}${hasCons && r.ytd.c ? `<span class="sub">${num(r.ytd.c)} ${u}</span>` : ''}</td>${hasCons ? `<td class="r">${r.c ? num(r.c) : ''}</td><td class="r">${r.c ? num(r.per, 3) : ''}</td>` : ''}</tr>`).join('')}</table>
    <div class="small muted" style="margin-top:4px">«ως ${md.slice(3)}/${md.slice(0, 2)}»: από 1/1 μέχρι την ίδια ημέρα κάθε χρονιάς · πάτα μια χρονιά για να τη δεις</div></div>`;
  return `<div class="top"><button class="btn sm ghost" data-back>‹</button><h1 class="grow">${ic(k)} ${esc(name)}</h1><a class="btn sm" href="#/add/exp?desc=${encodeURIComponent(all[0]?.desc || k)}">+ Νέος</a></div>
  ${ht ? monthCard(all) : isBld(k) && heatBills().length ? `<button class="btn" data-kind="${HEAT}" style="width:100%;margin-bottom:10px">🔥 Θέρμανση ›</button>` : ''}
  ${rangeBar(f0, t)}
  ${cmpCard}
  ${chartCard}
  ${mTable}
  ${yTable}
  <h2>Λογαριασμοί</h2>
  <input type="search" name="bq" placeholder="🔍" value="${esc(bq)}" style="margin-bottom:8px">
  <div class="list">${lq.filter((b) => !ht || b.a > 0).map((b) => `<div class="item click" data-edit="${esc(b.sp)}/${esc(b.id)}"><div class="grow"><div class="t">${ht ? monthLabel(b.d.slice(0, 7)) : `${dFull(b.d)}${b.period ? ` <span class="small muted">· ${esc(b.period)}</span>` : ''}`}</div>
    <div class="s">${esc(b.desc)}${b.cons ? ` · ${n2(b.cons)} ${u || ''}${b.m0 != null && b.m1 != null ? ` (${n2(b.m0)} → ${n2(b.m1)})` : ''}${u && perOf(b) ? ` · ${num(perOf(b), 3)} €/${u}` : ''}` : ''}${b.heat ? ` · κατανάλωση ${eur(b.heat)}` : ''}${b.fix ? ` · πάγιο ${eur(b.fix)}` : ''}</div></div><div class="amt">${eur(b.a)}</div></div>`).join('') || `<div class="item muted">${bq ? 'Κανένας με αυτό' : 'Κανένας σε αυτό το διάστημα'}</div>`}</div>`;
}

export default {
  live: true,
  html([k]) {
    if (k && k.endsWith('?all')) { k = k.slice(0, -4); if (rg.k !== 'all') rg = { k: 'all' }; bq = ''; history.replaceState(null, '', `#/bills/${k}`); }   // from the search: all the history (only for now — the saved choice stays)
    return k ? kind(decodeURIComponent(k)) : home();
  },
  mount(root, [k], ui) {
    const save = () => { try { localStorage.setItem('bills-rg', JSON.stringify(rg)); } catch { /* */ } ui.render(); };
    root.querySelectorAll('[data-rg]').forEach((b) => b.addEventListener('click', () => { const [f, t] = rangeOf(); rg = b.dataset.rg === 'c' ? { k: 'c', from: f < '2001' ? `${today().slice(0, 4)}-01-01` : f, to: t } : { k: b.dataset.rg }; save(); }));
    root.querySelector('[data-hm]')?.addEventListener('change', (e) => { hm = e.target.value; ui.render(); });
    root.querySelector('[data-rgf]')?.addEventListener('change', (e) => { rg.from = e.target.value; save(); });
    root.querySelector('[data-rgt]')?.addEventListener('change', (e) => { rg.to = e.target.value; save(); });
    root.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => ui.go(`#/bills/${encodeURIComponent(b.dataset.kind)}`)));
    root.querySelectorAll('tr[data-y]').forEach((b) => b.addEventListener('click', () => { const y = b.dataset.y; rg = { k: 'c', from: `${y}-01-01`, to: `${y}-12-31` }; save(); }));
    root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => ui.go(`#/edit/${b.dataset.edit}`)));
    // μήνας στον πίνακα → οι λογαριασμοί του (αναζήτηση «μμ/εεεε» στη λίστα από κάτω)
    root.querySelectorAll('tr[data-bm]').forEach((b) => b.addEventListener('click', () => { bq = b.dataset.bm; ui.render(); setTimeout(() => document.querySelector('[name=bq]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }));
    root.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { const v = b.dataset.k; if (v.startsWith('e:')) ui.go(`#/edit/${v.slice(2)}`); }));
    root.querySelectorAll('[data-cm] button').forEach((b) => b.addEventListener('click', () => { cm = b.dataset.v; try { localStorage.setItem('bills-cm', cm); } catch { /* */ } ui.render(); }));
    root.querySelector('[data-back]')?.addEventListener('click', (e) => { bq = ''; ui.go(e.currentTarget.dataset.back || '#/bills'); });
    const qi = root.querySelector('[name=bq]');
    qi?.addEventListener('input', () => { bq = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { ui.render(); const n = document.querySelector('[name=bq]'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }, 250); });
  },
};
