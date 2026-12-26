// Μαθητής ↔ επαφή του κινητού: τι είναι το κάθε κομμάτι της επαφής (όνομα, γονείς, οδός, όροφος, σύσταση, σημειώσεις).
// The phone gives the contact as it is (android ContactCard.java); everything that is a guess is here, so it changes without a new apk.
import { cleanPhone } from './util.js';

/** same length as the text: small letters without accents, ς → σ */
export const flat = (s) => String(s || '').replace(/[^\u0000-\u0040]/g, (c) => { const x = c.normalize('NFD')[0].toLowerCase(); return x === 'ς' ? 'σ' : x; });
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s:.,;=·–-]+|[\s:,;=·–-]+$/g, '').trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const L0 = '(?<![\\p{L}\\d])', L1 = '(?!\\p{L})';
const ROLE = `${L0}(μαμα|μητερα|μανα|μαμασ|μπαμπασ?|πατερασ?|γιαγια|παππουσ?)${L1}`;
const ROLES = { μαμα: 'Μαμά', μαμασ: 'Μαμά', μητερα: 'Μητέρα', μανα: 'Μάνα', μπαμπασ: 'Μπαμπάς', μπαμπα: 'Μπαμπάς', πατερασ: 'Πατέρας', πατερα: 'Πατέρας', γιαγια: 'Γιαγιά', παππουσ: 'Παππούς', παππου: 'Παππούς' };
const roleOf = (t) => { const m = flat(t).match(new RegExp(ROLE, 'u')); return m ? ROLES[m[1]] : ''; };
const SCHOOL = '(?!\\s*(?:λυκ|γυμν|γελ|επαλ|δημοτ|κουδουν|εξαμ|ετοσ|μαθημ|θρανι))';
const FLOORS = [
  [`${L0}(\\d{1,2})\\s?οσ?${L1}(?:\\s*οροφ\\p{L}*)?${SCHOOL}`, (m) => `${m[1]}ος`],
  [`${L0}οροφ\\p{L}*\\s*:?\\s*(\\d{1,2})(?!\\d)(?:\\s?οσ?${L1})?`, (m) => `${m[1]}ος`],
  [`${L0}(ισογειο|ημιυπογειο|υπογειο|ημιωροφοσ|ημιοροφοσ|ρετιρε)${L1}`, (m, o) => cap(o.toLowerCase())],
  [`${L0}(πρωτοσ|δευτεροσ|τριτοσ|τεταρτοσ|πεμπτοσ|εκτοσ|εβδομοσ)\\s+οροφοσ`, (m) => `${['πρωτοσ', 'δευτεροσ', 'τριτοσ', 'τεταρτοσ', 'πεμπτοσ', 'εκτοσ', 'εβδομοσ'].indexOf(m[1]) + 1}ος`],
];
// a word + a small number is a street, unless the word or what follows says otherwise
const NOST = '(?:ταξη|ταξησ|λυκειο\\p{L}*|γυμνασιο\\p{L}*|κουδουνι|οροφ\\p{L}*|ωρ\\p{L}*|ευρω|μαθημα\\p{L}*|τηλ|κωδικ\\p{L}*|λεπτα|φορεσ|τμημα|θυροτηλεφωνο|διαμερισμα|διαμ|και|απο|στισ|στα|με|γενεθλια|τιμη|ηλικια|δευτερα|τριτη|τεταρτη|πεμπτη|παρασκευη|σαββατο|κυριακη|ιανουαριου|φεβρουαριου|μαρτιου|απριλιου|μαιου|ιουνιου|ιουλιου|αυγουστου|σεπτεμβριου|οκτωβριου|νοεμβριου|δεκεμβριου)';
const PRE = '(?:αγιου|αγιασ|αγιων|αγ\\.?|λεωφοροσ|λεωφ\\.?|λεωφορου|πλατεια|πλ\\.?|εθνικησ|εθν\\.?|νεασ|παλαιων|μεγαλου|μεγ\\.?|στρατηγου|στρ\\.?|βασιλεωσ|βασ\\.?|βασιλισσησ|ελευθεριου|ελ\\.?|κωνσταντινου|κων\\.?|παροδοσ|στρατου|25ησ|28ησ)';
const NUM = `\\d{1,3}(?:\\s?[-–]\\s?\\d{1,3})?(?:\\s?[α-ωa-z](?!\\p{L}))?(?!\\d|\\p{L}|[:.,/]\\d|\\s*(?:€|%|ευρω|ωρ|λεπτ|ετων|χρον|φορεσ|φορα|μαθημ))`;
const STREET = `${L0}(?:οδοσ\\s*:?\\s*|διευθυνση\\s*:?\\s*)?((?:${PRE}\\s+)?(?!${NOST}${L1})\\p{L}{3,}\\.?\\s+${NUM})`;
const STREETS = `^\\s*(?:οδοσ\\s*:?\\s*|διευθυνση\\s*:?\\s*)?((?:(?!${NOST}${L1})[\\p{L}.]+\\s+){1,4}${NUM})\\s*$`;
const STREET0 = `${L0}(?:οδοσ|διευθυνση)\\s*:?\\s*([\\p{L}. ]{3,40}(?:${NUM})?)`;
const ART = '(?:τον|την|τη|το|τησ|του|ο|η|οι|τουσ|κα|κοσ)';
const REF = [`${L0}(?:με\\s+|μασ\\s+)?συ[νσ]?στησ(?:ε|αν)${L1}\\s*:?\\s*(${ART}\\s+)?`, `${L0}(?:απο\\s+)?συσταση(?:\\s+απο)?${L1}\\s*[:=]?\\s*(${ART}\\s+)?`, `${L0}(?:συστηθηκε|γνωριμια|γνωστοσ)\\s+(?:απο|μεσω)${L1}\\s*(${ART}\\s+)?`, `${L0}μεσω${L1}\\s*:?\\s*(${ART}\\s+)?`, `^\\s*απο${L1}\\s*:?\\s*(${ART}\\s+)?(?=\\p{L}{3})`];

// common first names: «Παιδί Επώνυμο Γονιός» in a contact's name without anything between them
const FIRST = new Set('αγγελικη αγγελοσ αθανασια αθανασιοσ αθηνα αικατερινη αλεξανδρα αλεξανδροσ αλεξανδρα αλεξησ αλικη αναστασια αναστασιοσ ανδρεασ ανδριανα ανθη αννα αντωνησ αντωνια αποστολοσ αργυρησ αργυρω αρετη αριστειδησ αρησ αρτεμισ ασπασια βαγγελησ βαγγελιω βαλια βαρβαρα βασιλησ βασιλικη βασω βικυ βικη γεωργια γιαννα γιαννησ γιωργοσ γιωτα γρηγορησ δεσποινα δημητρα δημητρησ διονυσησ διονυσια δωρα ειρηνη ελενα ελενη ελευθερια ελισαβετ ελπιδα ερμιονη ευα ευαγγελια ευγενια ευη ευσταθιοσ ευτυχια ζωη ηλιασ ηρω θανασησ θανοσ θεοδωρα θεοδωροσ θοδωρησ θωμασ ιασονασ ιφιγενεια ιωαννα ιωαννησ καιτη καλλιοπη κατερινα κατια κικη κλειω κυριακη κυριακοσ κωνσταντινα κωνσταντινοσ κωστασ κωστησ λαμπροσ λενα λεωνιδασ λιλα λινα λουκασ λιτσα μαγδα μαιρη μανωλησ μανοσ μαρια μαριαννα μαρινα μαριοσ μαρω μαρκοσ ματινα μαργαριτα μελινα μιχαλησ μυρτω νανσυ ναταλια ναταλι νατασα νεκταριοσ νεκταρια νεφελη νικη νικολασ νικολεττα νικοσ ντινα ξενια ολγα ολυμπια ορεστησ παναγιωτα παναγιωτησ πανοσ παρασκευη παρησ παυλοσ πελαγια πενυ πετροσ πηνελοπη πολυξενη ρενα ρανια ρουλα σαββασ σοφια σπυροσ σπυριδουλα σταματησ σταυρουλα σταυροσ στελλα στελιοσ στεφανια στεφανοσ σωτηρησ σωτηρια τασοσ τασουλα τζενη τουλα φανη φαιδρα φωτεινη φωτησ χαραλαμποσ χριστινα χριστοσ χρηστοσ χρυσα χρυσουλα'.split(' '));
/** «Παιδί Επώνυμο Γονιός [Γονιός]» → [child, [parents]]. What the app already has as the full name is the child's */
function people(t, st) {
  const w = t.split(' '); const own = flat(st?.full || '').trim().split(/\s+/).filter(Boolean); let n = 0;
  while (n < own.length && n < w.length && own[n].slice(0, 4) === flat(w[n]).slice(0, 4)) n++;
  let k = w.length; while (k > Math.max(1, n) && w.length - k < 2 && FIRST.has(flat(w[k - 1]))) k--;
  return [w.slice(0, k).join(' '), w.slice(k)];
}

/** the text without what matched, and the match (positions of the flat text are the same in the original) */
function cut(t, re) {
  const m = flat(t).match(new RegExp(re, 'u')); if (!m) return null;
  return { m, was: t.slice(m.index, m.index + m[0].length), left: `${t.slice(0, m.index)} , ${t.slice(m.index + m[0].length)}`, before: t.slice(0, m.index), after: t.slice(m.index + m[0].length) };
}
const words = (t, n) => { const w = []; for (const x of tidy(t.split(/[\d,;(]/)[0]).split(' ')) { if (!x || w.length === n) break; w.push(x); } return w.join(' '); };
/** «τον Γιώργο» → «Γιώργος» */
const nomin = (t) => t.split(' ').map((w) => (/[οόηήαά]$/.test(w) ? `${w}ς` : w)).join(' ');
/** after «μαμά» a name in the genitive is the child's: «μαμά Στέλιου», «μαμά της Ελένης» */
const childs = (role, after, kid) => { const f = flat(after).trim(); if (/^(του|τησ)\s/.test(f)) return true; const w = f.split(/[\s,]/)[0]; if (!w) return false;
  if (kid && w.slice(0, 4) === kid.slice(0, 4)) return true;
  return /ου$/.test(w) || (/^(Μαμά|Μητέρα|Μάνα|Γιαγιά)$/.test(role) && /[ηα]σ$/.test(w)); };

const DATE = '(\\d{1,2})\\s?[/.-]\\s?(\\d{1,2})(?:\\s?[/.-]\\s?(\\d{4}|\\d{2}))?';
const iso = (d, m, y) => { d = Number(d); m = Number(m); if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return ''; const p = (n) => String(n).padStart(2, '0');
  if (y && y.length === 2) y = Number(y) > (new Date().getFullYear() % 100) ? `19${y}` : `20${y}`; return `${y || '-'}-${p(m)}-${p(d)}`; };
const evDate = (s) => { const m = String(s || '').match(/^(\d{4}|-)-?(\d{2})-?(\d{2})/); return m ? iso(m[3], m[2], m[1] === '-' ? '' : m[1]) : ''; };

/** contact as the phone gives it (st = the student it is for, when there is one) → { uri, name, v: {full, addr, floor, ref, bday, note, phpn, php2n}, phones: [{n, to: 'ph' | 'php' | 'php2'}], raw: [lines] } */
export function readCard(c, st = null) {
  const v = {}, pars = [], phones = [], rest = []; const kid = flat(st?.name || st?.full || '').trim().split(' ')[0];
  const set = (k, x) => { x = k === 'bday' ? x : tidy(x); if (x && !v[k]) { v[k] = x; return true; } return false; };
  const par = (role, name) => { name = tidy(name); let p = pars.find((x) => (role && x.role === role) || (name && flat(x.name) === flat(name)));
    if (!p) { p = { role, name: '' }; pars.push(p); } if (role && !p.role) p.role = role; if (name && !p.name) p.name = name; return p; };
  const tel = (n, who) => { n = cleanPhone(n); if (!n) return; const o = phones.find((x) => x.n === n); if (o) { o.who = o.who || who; return; } phones.push({ n, who }); };

  /** takes out of a text what it recognises, returns what is left */
  const scan = (t, isName) => {
    let x, who = null; const nums = [];
    while ((x = cut(t, '(?<!\\d)(?:(?:\\+|00)30[\\s.-]?)?(?:69|2)\\d(?:[\\s.-]?\\d){6,7}\\d(?!\\d)')) && cleanPhone(x.was).length === 10) { nums.push(x.was); t = x.left; }
    if ((x = cut(t, `(?:γενεθλια|γεννηθηκε|γενν\\.?|ημ\\.? γεννησησ)\\s*:?\\s*(?:στισ\\s+)?${DATE}`))) { const d = iso(x.m[1], x.m[2], x.m[3]); if (d && set('bday', d)) t = x.left; }
    // σύσταση: πριν από τα υπόλοιπα, γιατί το όνομα που ακολουθεί δεν είναι γονιός
    if (!isName) for (const re of REF) { if (v.ref) break; x = cut(t, re); if (!x) continue;
      let who2 = x.after; const r = cut(who2, ROLE); if (r && tidy(r.before) && !childs(ROLES[r.m[1]], r.after)) who2 = r.before;
      const w = words(who2, 4); if (!w) continue; set('ref', /^τον\s/.test(x.m[1] || '') ? nomin(w) : w); t = `${x.before} , ${x.after.slice(x.after.indexOf(w) + w.length)}`; break; }
    if (!v.floor) for (const [re, f] of FLOORS) if ((x = cut(t, re))) { set('floor', f(x.m, x.was)); t = x.left; break; }
    if (!v.addr) for (const re of isName ? [STREET] : [STREETS, STREET0, STREET]) if ((x = cut(t, re))) { const s = x.was.slice(x.m[0].indexOf(x.m[1])); if (set('addr', s)) t = x.left; break; }
    while ((x = cut(t, ROLE))) {
      const role = ROLES[x.m[1]];
      if (childs(role, x.after, kid)) {
        if (!isName) { t = `${x.before}${x.was[0]}\u0001${x.was.slice(1)}${x.after}`; continue; }      // «μαμά Νίκου» in a note: someone else, stays in the text
        who = par(role, words(x.before, 2)); parent = who; t = ''; break;
      }
      const nm = words(x.after.replace(/^\s*[:=]\s*/, ''), 2);
      if (!nm && isName) { who = par(role, ''); parent = who; t = x.before; continue; }
      if (!nm) { t = x.left; who = par(role, ''); continue; }
      who = par(role, nm); if (isName) named = who; t = `${x.before} , ${x.after.slice(x.after.indexOf(nm) + nm.length)}`;
    }
    for (const n of nums) tel(n, who);
    return t.split(',').map(tidy).filter(Boolean);
  };
  let parent = null, named = null;            // parent: the contact itself is a parent · named: a parent's name is in the contact's name

  for (const a of c.addr || []) { const s = scan(String(a.street || a.all || '').split('\n')[0], false); if (!v.addr) set('addr', s.join(', ')); else rest.push(...s.filter((z) => flat(z) !== flat(a.city || ''))); }
  const nameLeft = String(c.name || '').split(/[,;()\n]|\s[-–/]\s|(?<=\p{L}{3})\/(?=\p{L}{3})/u).map((p) => scan(p, true)).flat()
    .map((t) => tidy(cutAll(t, `${L0}(?:ιδιαιτερ\\p{L}*|μαθητησ|μαθητρια|μαθηματα?)${L1}`))).filter((t) => /\p{L}/u.test(t));
  const [first, ...more] = nameLeft;
  if (first && !parent) {
    const isKid = !kid || flat(first).split(' ').some((w) => w.slice(0, 4) === kid.slice(0, 4));
    if (isKid) { const [who, ps] = people(first, st); v.full = who; for (const p of ps) named = par('', p); const p = more.find((t) => !/\d/.test(t) && t.split(' ').length < 3); if (p && !pars.length) { named = par('', p); more.splice(more.indexOf(p), 1); } }
    else parent = par('', first);            // the contact has another name than the student: the parent
  }
  rest.push(...more);
  for (const r of c.rel || []) { if (r.t === 11) set('ref', r.n); else if (r.t === 8) par('Μαμά', r.n); else if (r.t === 5) par('Μπαμπάς', r.n); else if (r.t === 9) par('', r.n); else if (r.l) rest.push(...scan(`${r.l}: ${r.n}`, false)); else rest.push(tidy(r.n)); }
  for (const e of c.ev || []) if (e.t === 3 && !parent) set('bday', evDate(e.d));
  const txt = [...(c.notes || []), ...(c.own || []).map((o) => `${o.l}: ${o.v}`), ...(c.nick || []), ...(c.org || [])].join('\n')
    .replace(/([\p{L}.]+(?: \p{Lu}[\p{L}.]+)?)\s*\(([^()]{3,9})\)/gu, (z, n, r) => (roleOf(r) && flat(r).trim().split(' ').length === 1 ? `\n${roleOf(r)} ${n}\n` : z));
  for (let line of txt.replace(/([\p{L}\d]{3,})\.\s+(?=[\p{Lu}\d])/gu, '$1\n').split(/\n/)) {
    const g = cut(line, `${L0}γονεισ${L1}\\s*:?\\s*(\\p{L}+(?: \\p{L}+)?)\\s*(?:,|&|\\/|-|\\sκαι\\s|\\sκ\\s)\\s*(\\p{L}+(?: \\p{L}+)?)`);
    if (g) { const at = (k, from) => { const i = g.m[0].indexOf(g.m[k], from); return [g.was.slice(i, i + g.m[k].length), i + g.m[k].length]; }; const [a, e] = at(1, 6); par('', a); par('', at(2, e)[0]); line = g.left; }
    const o = cut(line, `${L0}(?:γονιοσ|γονεασ|γονεισ)${L1}\\s*:?\\s*`); if (o && !roleOf(o.after) && words(o.after, 2)) { const nm = words(o.after, 2); par('', nm); line = `${o.before} , ${o.after.slice(o.after.indexOf(nm) + nm.length)}`; }
    const out = line.split(/[;,•|()]|\s[-–/·]\s/).map((p) => scan(p, false)).flat(); if (out.length) rest.push(out.join(', '));
  }
  if (v.addr && c.addr?.length) v.addr = tidy(v.addr);
  const full = (p) => tidy(`${p.role || ''} ${p.name}`);
  // the numbers: by their label («μαμά», the student's name), by what was written next to them, else the parent's when the contact is about a parent
  for (const p of c.phones || []) { const r = roleOf(p.l); const l = flat(p.l); tel(p.n, r ? par(r, '') : l && (/μαθητ|παιδ/.test(l) || (kid && l.includes(kid.slice(0, 4)))) ? 'kid' : null); }
  const order = [...(parent ? [parent] : []), ...(named && named !== parent ? [named] : []), ...pars.filter((p) => p !== parent && p !== named)].slice(0, 2);
  const slot = (p) => (order.indexOf(p) === 1 ? 'php2' : 'php');
  const mob = [...phones.filter((p) => /^(69|\+)/.test(p.n)), ...phones.filter((p) => !/^(69|\+)/.test(p.n))]; const used = new Set(mob.filter((p) => p.who).map((p) => (p.who === 'kid' ? 'ph' : slot(p.who))));
  for (const p of mob) {
    if (p.who) p.to = p.who === 'kid' ? 'ph' : slot(p.who);
    else { const have = st && ['ph', 'php', 'php2'].find((k) => cleanPhone(st[k]) === p.n); p.to = have || (parent || named ? ['php', 'ph', 'php2'] : ['ph', 'php', 'php2']).find((k) => !used.has(k)) || ''; used.add(p.to); }
  }
  if (order[0] && full(order[0])) v.phpn = full(order[0]); if (order[1] && full(order[1])) v.php2n = full(order[1]);
  const note = [...new Set(rest.map((t) => tidy(t.replace(/\u0001/g, ''))).filter((t) => t && flat(t) !== flat(v.full)))].join(' · '); if (note) v.note = note;
  return { uri: c.uri || '', name: tidy(c.name), v, phones: mob.map((p) => ({ n: p.n, to: p.to })), raw: [c.name, ...(c.addr || []).map((a) => String(a.all || a.street || '').replace(/\n/g, ', ')), ...(c.notes || []), ...(c.rel || []).map((r) => r.n), ...(c.own || []).map((o) => `${o.l}: ${o.v}`)].map((x) => String(x || '').trim()).filter(Boolean) };
}
function cutAll(t, re) { let x; while ((x = cut(t, re))) t = `${x.before} ${x.after}`; return t; }

export const LABELS = { full: 'Ονοματεπώνυμο', ph: 'Κινητό μαθητή', php: 'Κινητό γονιού', phpn: 'Όνομα γονιού', php2: 'Κινητό 2ου γονιού', php2n: 'Όνομα 2ου γονιού', addr: 'Διεύθυνση', floor: 'Όροφος', bday: 'Γενέθλια', ref: 'Σύσταση από', note: 'Σημειώσεις' };
/** what the contact says per field, against what is there: [{k, val, now}] (now = '' → free to fill), without what is the same */
export function compare(card, now) {
  const all = { ...card.v }; for (const p of card.phones) if (p.to && !all[p.to]) all[p.to] = p.n;
  const same = (k, a, b) => (/^ph\d*$|^php\d*$/.test(k) ? cleanPhone(a) === cleanPhone(b) : flat(a).replace(/\s+/g, ' ').trim() === flat(b).replace(/\s+/g, ' ').trim());
  return Object.keys(LABELS).filter((k) => all[k] && !same(k, all[k], now[k] || '')).map((k) => ({ k, val: all[k], now: String(now[k] || '') }));
}
