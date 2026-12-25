// Υγεία παιδιών: ηλεκτρονικό βιβλιάριο — επισκέψεις (hvisit), εξετάσεις (hlab), εμβόλια (hvac), έγγραφα (hdoc), ημερολόγιο (hlog: πυρετός, φάρμακα, συμπτώματα…), στοιχεία (hprofile: ένα ανά παιδί).
// Κάθε εγγραφή έχει child = το id του hprofile του παιδιού· χωρίς child = το πρώτο παιδί ('hprofile'). Όλα στον κοινό χώρο.
// Τα αρχεία (PDF, φωτογραφίες) πάνε στο OneDrive, στον φάκελο «<κοινός φάκελος>/Υγεία του παιδιού» — όχι μέσα στον συγχρονισμό.
import { KID, genN } from './who.js';
import * as store from './store.js';
import { provider, freeName } from './sync.js';
import { parseISO, today, docBlob, memo } from './util.js';
import * as FD from './food.js';
import * as MD from './meds.js';

export const SP = 'shared';
// όλα τα προφίλ (παιδιά και ενήλικες) στον κοινό χώρο — τα βλέπετε και οι δύο. SPS: διαβάζει και τον προσωπικό, για όσα είχαν μπει εκεί πριν
export const mySp = () => store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || null;
export const SPS = () => [SP, mySp()].filter(Boolean);
export const DOC_DIR = `Υγεία ${genN(KID)}`;
export const KINDS = ['Νόσος', 'Εμβολιασμός', 'Έλεγχος', 'Συνταγή', 'Παραπεμπτικό', 'Βεβαίωση', 'Νοσηλεία'];
export const ANALYTES = {"rbc":["Ερυθρά αιμοσφαίρια (RBC)","Γενική αίματος","ερυθρα rbc"],
  "hgb":["Αιμοσφαιρίνη (HGB)","Γενική αίματος","hb hgb αιμοσφαιρινη αναιμια"],
  "hct":["Αιματοκρίτης (HCT)","Γενική αίματος","ht hct αιματοκριτης"],
  "mcv":["Μέσος όγκος ερυθρών (MCV)","Γενική αίματος","mcv"],
  "mch":["Μέση περιεκτικότητα HGB (MCH)","Γενική αίματος","mch"],
  "mchc":["Μέση πυκνότητα HGB (MCHC)","Γενική αίματος","mchc"],
  "rdw":["Εύρος κατανομής ερυθρών (RDW)","Γενική αίματος","rdw"],
  "dek":["Δικτυοερυθροκύτταρα (ΔΕΚ)","Γενική αίματος","δεκ δικτυοερυθροκυτταρα reticulocytes"],
  "wbc":["Λευκά αιμοσφαίρια (WBC)","Γενική αίματος","λευκα wbc"],
  "neut":["Ουδετερόφιλα %","Γενική αίματος","neut ουδετεροφιλα πολυμορφοπυρηνα"],
  "lym":["Λεμφοκύτταρα %","Γενική αίματος","lym λεμφοκυτταρα"],
  "mono":["Μονοκύτταρα %","Γενική αίματος","mono mon μονοκυτταρα"],
  "eos":["Ηωσινόφιλα %","Γενική αίματος","eos ηωσινοφιλα"],
  "baso":["Βασεόφιλα %","Γενική αίματος","baso βασεοφιλα"],
  "luc":["Μεγάλα άχρωμα κύτταρα (LUC) %","Γενική αίματος","luc"],
  "plt":["Αιμοπετάλια (PLT)","Γενική αίματος","plt αιμοπεταλια"],
  "mpv":["Μέσος όγκος PLT (MPV)","Γενική αίματος","mpv"],
  "pct":["Αιμοπεταλιοκρίτης (PCT)","Γενική αίματος","pct"],
  "pdw":["Εύρος κατανομής PLT (PDW)","Γενική αίματος","pdw"],
  "fe":["Σίδηρος ορού (Fe)","Σίδηρος","σιδηρος fe iron σιδηροπενια"],
  "ferr":["Φερριτίνη","Σίδηρος","φερριτινη ferritin fer σιδηρος"],
  "urea":["Ουρία","Βιοχημικές","ουρια urea"],
  "crea":["Κρεατινίνη","Βιοχημικές","κρεατινινη creatinine crea νεφρα"],
  "na":["Νάτριο (Na)","Βιοχημικές","νατριο na"],
  "k":["Κάλιο (K)","Βιοχημικές","καλιο k"],
  "ca":["Ασβέστιο ολικό (Ca)","Βιοχημικές","ασβεστιο ca"],
  "p":["Φώσφορος (P)","Βιοχημικές","φωσφορος p"],
  "mg":["Μαγνήσιο (Mg)","Βιοχημικές","μαγνησιο mg"],
  "sgot":["SGOT (AST)","Ηπατικά","sgot ast τρανσαμινασες οξαλοξεικη ηπαρ"],
  "sgpt":["SGPT (ALT)","Ηπατικά","sgpt alt τρανσαμινασες πυροσταφυλικη ηπαρ"],
  "ggt":["γ-GT","Ηπατικά","γgt ggt γαμμα gt γλουταμυλοτρανσφερραση ηπαρ"],
  "alp":["Αλκαλική φωσφατάση (ALP)","Ηπατικά","alp αλκαλικη φωσφατασ"],
  "tbil":["Χολερυθρίνη ολική","Ηπατικά","χολερυθρινη tbil ικτερος bilirubin"],
  "dbil":["Χολερυθρίνη άμεση","Ηπατικά","χολερυθρινη αμεση dbil ικτερος"],
  "alb":["Αλβουμίνη","Ηπατικά","αλβουμινη alb λευκωματα"],
  "tp":["Ολικές πρωτεΐνες","Ηπατικά","πρωτεινες ολικα λευκωματα tp"],
  "crp":["CRP","Φλεγμονή","crp c αντιδρωσα πρωτεινη φλεγμονη"],
  "tsh":["TSH","Θυρεοειδής","tsh θυρεοειδης θυρεοτροπος"],
  "vitd":["Βιταμίνη D (25-OH)","Βιταμίνες","βιταμινη d vit d 25 oh"],
  "glu":["Σάκχαρο (γλυκόζη)", "Μεταβολικά", "σακχαρο γλυκοζη glu glucose"],
  "hba1c":["Γλυκοζυλιωμένη αιμοσφαιρίνη (HbA1c)", "Μεταβολικά", "hba1c γλυκοζυλιωμενη a1c σακχαρο"],
  "uric":["Ουρικό οξύ", "Βιοχημικές", "ουρικο οξυ uric"],
  "chol":["Χοληστερόλη ολική", "Λιπίδια", "χοληστερολη chol λιπιδια"],
  "tg":["Τριγλυκερίδια", "Λιπίδια", "τριγλυκεριδια tg λιπιδια"],
  "hdl":["HDL χοληστερόλη", "Λιπίδια", "hdl καλη χοληστερολη λιπιδια"],
  "ldl":["LDL χοληστερόλη", "Λιπίδια", "ldl κακη χοληστερολη λιπιδια"],
  "cholhdl":["Αθηρωματικός δείκτης (CHOL/HDL)", "Λιπίδια", "αθηρωματικος δεικτης chol hdl"],
  "ck":["Κινάση κρεατίνης (CK)", "Βιοχημικές", "ck cpk κιναση κρεατινης μυες"],
  "hcy":["Ομοκυστεΐνη", "Βιοχημικές", "ομοκυστεινη homocysteine hcy"],
  "b12":["Βιταμίνη B12", "Βιταμίνες", "b12 βιταμινη κοβαλαμινη"],
  "fol":["Φυλλικό οξύ", "Βιταμίνες", "φυλλικο οξυ folate folic"],
  "zn":["Ψευδάργυρος (Zn)", "Βιοχημικές", "ψευδαργυρος zn zinc"],
  "ft3":["FT3 (ελεύθερη τριιωδοθυρονίνη)", "Θυρεοειδής", "ft3 τριιωδοθυρονινη θυρεοειδης"],
  "ft4":["FT4 (ελεύθερη θυροξίνη)", "Θυρεοειδής", "ft4 θυροξινη t4 θυρεοειδης"],
  "antitg":["Anti-TG", "Θυρεοειδής", "anti tg αντιθυρεοσφαιρινικα θυρεοειδης"],
  "antitpo":["Anti-TPO", "Θυρεοειδής", "anti tpo αντιθυρεοειδικα θυρεοειδης hashimoto"],
  "testo":["Τεστοστερόνη", "Ορμόνες", "τεστοστερονη testosterone"],
  "pth":["Παραθορμόνη (PTH)", "Ορμόνες", "pth παραθορμονη παραθυρεοειδης"],
  "esr":["ΤΚΕ", "Φλεγμονή", "τκε esr ταχυτητα καθιζησης"],
  "rf":["Ρευματοειδής παράγων (RF)", "Ανοσολογικές", "rf ρευματοειδης παραγων"],
  "ana":["Αντιπυρηνικά αντισώματα (ANA)", "Ανοσολογικές", "ana αντιπυρηνικα αντισωματα αυτοανοσα"],
  "psa":["PSA (ειδικό προστατικό αντιγόνο)", "Δείκτες", "psa προστατης"],
  "ige":["Ανοσοσφαιρίνη E (IgE) ολική","Αλλεργία","ige ανοσοσφαιρινη αλλεργια"],
  "a_g2":["g2 Bermuda grass (αγρωστώδη)","Αλλεργία","αλλεργια αλλεργιογονα γρασιδι grass bermuda"],
  "a_w19":["w19 Περιτάρια (Parietaria)","Αλλεργία","αλλεργια αλλεργιογονα περιταρια parietaria"],
  "a_f1":["f1 Ασπράδι αυγού","Αλλεργία","αλλεργια αλλεργιογονα αυγο egg τροφικη"],
  "a_g6":["g6 Timothy grass (φλεόχορτο)","Αλλεργία","αλλεργια αλλεργιογονα grass timothy"],
  "a_d1":["d1 Ακάρεα (D. pteronyssinus)","Αλλεργία","αλλεργια αλλεργιογονα ακαρεα σκονη dermatophagoides"],
  "a_t9":["t9 Ελιά (γύρη)","Αλλεργία","αλλεργια αλλεργιογονα ελια olive γυρη"],
  "a_m6":["m6 Alternaria (μύκητας)","Αλλεργία","αλλεργια αλλεργιογονα μυκητας μουχλα alternaria"],
  "a_t23":["t23 Κυπαρίσσι (γύρη)","Αλλεργία","αλλεργια αλλεργιογονα κυπαρισσι cypress γυρη"]};
export const GROUPS = [...new Set(Object.values(ANALYTES).map((a) => a[1]))];
/** name of any result key (custom results: «c:Όνομα») */
export const aName = (k) => ANALYTES[k]?.[0] || String(k).replace(/^c:/, '');
export const aGroup = (k) => ANALYTES[k]?.[1] || 'Άλλες';
/** key for a name typed in the form: a known test by name, else a custom one */
export function aKey(name) {
  const n = norm(name); if (!n) return null;
  const k = Object.keys(ANALYTES).find((x) => norm(ANALYTES[x][0]) === n || x === n);
  return k || 'c:' + name.trim();
}

// ---- search helpers (no accents, ς = σ) ----
const nrm = memo((s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ'));
export const norm = (s) => nrm(String(s ?? ''));
/** «20,1» / «10.300» / «4.98» → number */
export function num(v) {
  v = String(v ?? '').trim(); if (!v) return NaN;
  if (v.includes(',')) return parseFloat(v.replace(/\./g, '').replace(',', '.'));
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(v)) return parseFloat(v.replace(/\./g, ''));
  return parseFloat(v);
}
/** ό,τι γράφεις με το χέρι σε θερμοκρασία, ml, βάρος, ύψος: η τελεία είναι πάντα δεκαδικά («8.350» κιλά = 8,35) */
export const dec = (v) => parseFloat(String(v ?? '').trim().replace(',', '.'));
export function parseRef(ref) {
  ref = String(ref || '').trim(); if (!ref || ref === '!') return {};
  if (ref.startsWith('<')) return { hi: num(ref.slice(1)) };
  if (ref.startsWith('>')) return { lo: num(ref.slice(1)) };
  const m = ref.split('-'); return m.length === 2 ? { lo: num(m[0]), hi: num(m[1]) } : {};
}
/** row [key, value, unit, ref] → flag 'hi' | 'lo' | '' (ref «!» = marked by the lab without limits) */
export function flag(row) {
  const [, v, , ref] = row; if (ref === '!') return 'hi';
  const n = num(v), r = parseRef(ref); if (isNaN(n)) return '';
  if (r.hi != null && n > r.hi) return 'hi'; if (r.lo != null && n < r.lo) return 'lo'; return '';
}

// ---- data ----
const byD = (a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
// ---- children ----
export const FIRST = 'hprofile';
export const childOf = (r) => r?.child || FIRST;
export const profiles = () => store.records('hprofile', SPS()).sort((a, b) => (a.id === FIRST ? -1 : b.id === FIRST ? 1 : String(a.birth || '') < String(b.birth || '') ? -1 : 1));
let curId = null;
try { curId = localStorage.getItem('health.child'); } catch {}
export function cur() { const ps = profiles(); return ps.some((p) => p.id === curId) ? curId : ps[0]?.id || FIRST; }
export function setCur(id) { curId = id; try { localStorage.setItem('health.child', id); } catch {} }
/** φατσούλα ανάλογα με την ηλικία (από τη γέννηση στα Στοιχεία) και, από το όνομα, αγόρι/κορίτσι: 👶 έως 2 ετών → 👦/👧 → 🧑 από 13 */
export function face(p) {
  const n = norm(firstName(p)); const girl = !/σ$/.test(n) && /[αηω]$/.test(n), boy = /σ$/.test(n);
  if (p?.adult) return p.emo || (girl ? '👩' : '👨');
  if (!p?.birth) return '🧒';
  const y = (Date.now() - parseISO(p.birth)) / (365.25 * 864e5);
  return y < 2 ? '👶' : y < 13 ? (girl ? '👧' : boy ? '👦' : '🧒') : '🧑';
}
export const kidFace = (first) => { const p = profiles().find((x) => !x.adult && firstName(x) === first); return p ? face(p) : '🧒'; };
export const firstName = (p) => String(p?.name || '').trim().split(/\s+/)[0] || '';
const mine = (type, c = cur()) => store.records(type, SPS()).filter((r) => childOf(r) === c);
/** πού γράφονται οι εγγραφές του (κοινός χώρος για τα παιδιά, προσωπικός για «Εγώ») */
export const spOf = (c = cur()) => profiles().find((p) => p.id === c)?._sp || SP;
export const isAdult = (c = cur()) => !!profiles().find((p) => p.id === c)?.adult;
/** ό,τι είχε μπει στον προσωπικό χώρο (παλιά «μόνο εγώ») → στον κοινό, για να το βλέπετε και οι δύο */
export async function toShared() {
  const me = mySp(); if (!me) return 0; let n = 0;
  for (const t of ['hprofile', 'hlab', 'hvisit', 'hdoc', 'hlog', 'hvac', 'hguide']) for (const r of store.records(t, [me])) {
    const { id, _t, _u, _m, _x, _sp, ...f } = r; await store.put(SP, id, f); await store.del(me, id, { quiet: true }); n++;   // ίδιο id: οι εξετάσεις μένουν δεμένες με το προφίλ
  }
  return n;
}
/** «Ανεμευλογιά» (όπως στο βιβλιάριο) → «Ανεμοβλογιά», όπως τη λέμε */
export async function fixNames() {
  for (const v of store.records('hvac', SPS())) if (/νεμευλογ/i.test(v.disease || '')) await store.put(v._sp, v.id, { disease: v.disease.replace(/νεμευλογ/g, 'νεμοβλογ').replace(/ΝΕΜΕΥΛΟΓ/g, 'ΝΕΜΟΒΛΟΓ') });
}
/** ένα προφίλ για κάθε ενήλικα του σπιτιού (Α, Β), αν λείπει */
export async function ensureAdults() {
  // μόνο για όποιον ανοίγει την εφαρμογή (ο άλλος φτιάχνει το δικό του στη δική του συσκευή) — να μη βγουν διπλά πριν τον συγχρονισμό
  const mem = store.DEFAULT_SPACES.find((s) => s.id === SP)?.members || []; const me = store.state.user; const i = mem.indexOf(me);
  if (i >= 0 && !store.anyRecord(SP, `hprofile-m${i + 1}`)?._x && !profiles().some((p) => p.adult && firstName(p) === me)) await store.put(SP, `hprofile-m${i + 1}`, { type: 'hprofile', name: me, adult: 1 });
}
/** ημερομηνία → μήνες από το 2000 (για τα διαγράμματα των ενηλίκων: ο άξονας δείχνει χρονιές, όχι ηλικία) */
export const m2000 = (s) => { const d = parseISO(s); return (d.getFullYear() - 2000) * 12 + d.getMonth() + (d.getDate() - 1) / 31; };
export const profile = (c = cur()) => profiles().find((p) => p.id === c) || {};
export const visits = (c) => mine('hvisit', c).sort(byD);
/** συμβάντα (τραυματισμός, ενόχληση…) με εξέλιξη: { d, title, text, done, ups:[{ d, text, f:'better'|'same'|'worse' }] } — ανοιχτά πρώτα */
export const events = (c) => mine('hevent', c).sort((a, b) => (!!a.done - !!b.done) || (a.d < b.d ? 1 : -1));
export const labs = (c) => mine('hlab', c).sort(byD);
export const vaccines = (c) => mine('hvac', c).sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99) || String(a.disease).localeCompare(b.disease));
export const docs = (c) => mine('hdoc', c).sort(byD);
export const logs = (c) => mine('hlog', c).sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
export const hasData = () => profiles().length > 0 || store.records('hvisit', SPS()).length + store.records('hlab', SPS()).length + store.records('hvac', SPS()).length > 0;
/** title of the app: one child → «Υγεία · παιδί», more → «Υγεία παιδιών» */
export const appTitle = () => (profiles().some((p) => p.adult) ? 'Υγεία' : profiles().length > 1 ? 'Υγεία παιδιών' : firstName(profiles()[0]) ? `Υγεία · ${firstName(profiles()[0])}` : 'Υγεία παιδιών');

// ---- diary (ημερολόγιο): kind → [icon, label, health?] ----
export const LOGK = {
  temp: ['🌡️', 'Θερμοκρασία', 1], med: ['💊', 'Φάρμακο', 1], sym: ['🤒', 'Συμβάν', 1], visit: ['🩺', 'Γιατρός', 1], vacc: ['💉', 'Εμβόλιο', 1],
  exam: ['🧪', 'Εξετάσεις', 1], note: ['📝', 'Σημείωση', 1], growth: ['📏', 'Μέτρηση', 0], teeth: ['🦷', 'Δόντι', 0], moment: ['⭐', 'Στιγμή', 0],
  sleep: ['😴', 'Ύπνος', 0], breast: ['🤱', 'Θηλασμός', 0], bottle: ['🍼', 'Μπιμπερό', 0], food: ['🥣', 'Φαγητό', 0], diaper: ['🧷', 'Πάνα', 0],
  pump: ['🫙', 'Άντληση', 0], bath: ['🛁', 'Μπάνιο', 0],
};
export const UNITS = ['ml', 'σταγόνες', 'πατήματα', 'mg', 'δισκία', 'φακελάκια'];
/** πυρετός = από 37,5°C (ή από το όριο των οδηγιών, αν είναι χαμηλότερο) */
export const feverFrom = () => { const t = num(feverRules()?.threshold); return isNaN(t) ? 37.5 : Math.min(37.5, t); };
const decS = (x) => String(x).replace('.', ',');
export const medTxt = (x) => [x.title, x.val != null && x.val !== '' ? `${decS(x.val)} ${x.unit || ''}`.trim() : null].filter(Boolean).join(' ');
/** the latest fever episode: the last temperature ≥ feverFrom(), with the days before it that also had fever (gap ≤ 1 day) and what was given */
export function lastFever(c) {
  const L = logs(c), F = feverFrom(); const isF = (x) => x.k === 'temp' && num(x.val) >= F;
  const f = L.find(isF); if (!f) return null;
  const to = f.t.slice(0, 10); let from = to;
  for (const x of L) { if (!isF(x)) continue; const d = x.t.slice(0, 10); if (d < from && (parseISO(from) - parseISO(d)) / 864e5 <= 1.01) from = d; }
  const inEp = (x) => { const d = x.t.slice(0, 10); return d >= from && d <= to; };
  const temps = L.filter((x) => inEp(x) && x.k === 'temp').map((x) => num(x.val)).filter((n) => !isNaN(n));
  const meds = [...new Set(L.filter((x) => inEp(x) && x.k === 'med').map((x) => x.title).filter(Boolean))];
  return { day: to, from, to, max: Math.max(...temps), last: f, meds };
}
/** diary entries written together (same person, within 30΄: e.g. a temperature and the Depon given for it) → one row. list: newest first */
const EPK = new Set(['temp', 'med', 'sym']);
export function episodes(list, gapMin = 30) {
  const out = [];
  for (const x of list) {
    const g = out[out.length - 1];
    if (g && EPK.has(x.k) && g.every((y) => EPK.has(y.k)) && g[0].t.slice(0, 10) === x.t.slice(0, 10) && (new Date(g[0].t) - new Date(x.t)) / 6e4 <= gapMin) g.push(x);
    else out.push([x]);
  }
  const ord = (k) => { const i = ['temp', 'sym', 'med'].indexOf(k); return i < 0 ? 9 : i; };
  return out.map((g) => g.slice().sort((a, b) => ord(a.k) - ord(b.k) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)));
}
/** every single result: {key, value, unit, ref, flag, lab} */
export function results() {
  const out = [];
  for (const l of labs()) for (const r of l.rows || []) out.push({ key: r[0], value: r[1], unit: r[2] || '', ref: r[3] === '!' ? '' : r[3] || '', flag: flag(r), lab: l });
  return out;
}
/** growth points: visits + diary measurements (same day → the visit wins, the diary fills what is missing) */
export function growth(c) {
  const m = new Map();
  for (const x of logs(c).filter((l) => l.k === 'growth')) { const d = x.t.slice(0, 10); const o = m.get(d) || { d }; for (const f of ['w', 'h', 'hc']) if (x[f] != null && o[f] == null) o[f] = x[f]; m.set(d, o); }
  for (const v of visits(c)) { if (v.w == null && v.h == null && v.hc == null) continue; const o = m.get(v.d) || { d: v.d }; for (const f of ['w', 'h', 'hc']) if (v[f] != null) o[f] = v[f]; m.set(v.d, o); }
  return [...m.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
}

// ---- quick-search chips: built from the data (never written in the code) ----
const shortName = (k) => H_short(aName(k));
function H_short(n) { return String(n).replace(/\s*\([^)]*\)\s*/g, ' ').trim(); }
/** pure: what is worth one tap — tests that were ever out of range, diagnoses, medicines (most frequent first, mixed) */
export function quickFrom(vis, lb, n = 14) {
  const cnt = (m, label, d) => { label = String(label || '').trim(); const k = norm(label); if (!k || k.length < 3) return; const x = m.get(k) || { label, c: 0, d: '' }; x.c++; if (d > x.d) x.d = d; m.set(k, x); };
  const tests = new Map(), dx = new Map(), meds = new Map();
  for (const l of lb) for (const r of l.rows || []) if (flag(r)) cnt(tests, shortName(r[0]), l.d);
  for (const v of vis) {
    if (!['Έλεγχος', 'Εμβολιασμός'].includes(v.kind) && v.title && v.title.length <= 30) cnt(dx, v.title, v.d);
    for (const m of v.meds || []) { const w = String(m).trim().split(/[\s,(]+/)[0]; if (/^[\p{L}-]{3,}$/u.test(w)) cnt(meds, w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(), v.d); }
  }
  const lists = [tests, dx, meds].map((m) => [...m.values()].sort((a, b) => b.c - a.c || (a.d < b.d ? 1 : -1)));
  const out = [], seen = new Set();
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) { const x = l[i]; if (x && !seen.has(norm(x.label)) && out.length < n) { seen.add(norm(x.label)); out.push(x.label); } }
  return out;
}
export const quick = (n) => quickFrom([...visits(), ...logs().filter((l) => ['med', 'sym'].includes(l.k) && l.title).map((l) => ({ d: l.t.slice(0, 10), kind: l.k === 'med' ? 'Έλεγχος' : 'Νόσος', title: l.title, meds: l.k === 'med' ? [l.title] : [] }))], labs(), n);

// ---- age ----
export const birth = (c) => profile(c).birth || null;                 // from «Στοιχεία» (or the imported history) — never in the code
export function ageAt(s, c) {
  if (!birth(c)) return '';
  const b = parseISO(birth(c)), d = typeof s === 'string' ? parseISO(s) : s;
  let m = (d.getFullYear() - b.getFullYear()) * 12 + d.getMonth() - b.getMonth(); let days = d.getDate() - b.getDate();
  if (days < 0) { m--; days += new Date(d.getFullYear(), d.getMonth(), 0).getDate(); }
  if (m < 0) return '';
  if (m === 0) return days === 0 ? 'γέννηση' : `${days} ημ.`;
  const y = Math.floor(m / 12), mm = m % 12;
  return y === 0 ? `${mm} μ.${days ? ` ${days} ημ.` : ''}` : `${y} ε.${mm ? ` ${mm} μ.` : ''}`;
}
export const monthsAt = (s) => (parseISO(s) - parseISO(birth() || '2000-01-01')) / (864e5 * 30.4375);   // charts: only the distances matter

// ---- vaccines: planned doses that are due / late ----
export function vacPending(c) {
  const t = today(), out = [];
  for (const v of vaccines(c)) (v.doses || []).forEach((d, i) => {
    if (d.d || !d.from) return;
    out.push({ v, d, i, st: d.to < t ? 'late' : d.from <= t ? 'due' : 'fut' });
  });
  return out.sort((a, b) => (a.d.from < b.d.from ? -1 : 1));
}


// ---- pediatrician's instructions (οδηγίες παιδιάτρου) ----
// Πυρετός (hfever, ένα για όλα τα παιδιά): όριο °C, φάρμακα με τη δόση όπως την έδωσε η παιδίατρος (mg/kg + συγκέντρωση, ml/kg ή σταθερά ml),
// κάθε πόσες ώρες το ίδιο φάρμακο, και ελάχιστη διαφορά ανάμεσα σε διαφορετικά φάρμακα (crossH). Πρώτα το 1ο· αν δεν επιτρέπεται ακόμα, το 2ο.
// Η δόση βγαίνει από το τελευταίο βάρος του παιδιού (mg/kg, ml/kg, κιλά ÷ Ν ή σταθερά ml).
// Καμία δόση δεν είναι γραμμένη στον κώδικα: όλα τα νούμερα τα γράφει ο χρήστης.
// Συμπτώματα (hguide): τίτλος, λέξεις-κλειδιά, κείμενο οδηγίας — εμφανίζονται όταν γράφεις σύμπτωμα που ταιριάζει.
export const feverRules = () => store.records('hfever', [SP])[0] || null;
export const guides = (c = cur()) => store.records('hguide', SPS()).filter((g) => childOf(g) === c).sort((a, b) => String(a.title).localeCompare(b.title));
export function latestWeight(c) { const g = growth(c).filter((x) => x.w != null).pop(); return g ? { w: Number(g.w), d: g.d } : null; }
const r1 = (x) => Math.round(x * 10) / 10;
/** dose of one drug for weight w (kg): {ml, mg, how} or null when the rule is incomplete */
export function doseFor(dr, w) {
  if (!dr) return null; let ml = null, mg = null, how = '';
  const per = num(dr.perKg), cmg = num(dr.concMg), cml = num(dr.concMl) || 1;
  if (dr.mode === 'mgkg') { if (isNaN(per) || isNaN(cmg) || !w) return null; mg = per * w; if (!isNaN(num(dr.maxMg)) && mg > num(dr.maxMg)) mg = num(dr.maxMg); ml = (mg / cmg) * cml; how = `${String(per).replace('.', ',')} mg/kg × ${String(w).replace('.', ',')} kg = ${Math.round(mg)} mg · σιρόπι ${dr.concMg} mg/${dr.concMl || 1} ml`; }
  else if (dr.mode === 'kgdiv') { const dv = num(dr.div); if (isNaN(dv) || !dv || !w) return null; ml = Math.floor((w / dv) * 100) / 100; how = `${String(w).replace('.', ',')} kg ÷ ${String(dr.div).replace('.', ',')} = ${String(ml).replace('.', ',')} ml`; }
  else if (dr.mode === 'mlkg') { if (isNaN(per) || !w) return null; ml = per * w; how = `${String(per).replace('.', ',')} ml/kg × ${String(w).replace('.', ',')} kg`; }
  else { const f = num(dr.fixed); if (isNaN(f)) return null; ml = f; how = 'σταθερή δόση'; }
  if (!isNaN(num(dr.maxMl)) && ml > num(dr.maxMl)) { ml = num(dr.maxMl); how += ` · έως ${dr.maxMl} ml`; }
  return { ml: Math.floor(ml * 10 + 1e-9) / 10, mg: mg != null ? Math.round(mg) : null, how };   // στρογγυλεύει προς τα κάτω στο 0,1 ml
}
const hoursSince = (t, at) => (at - new Date(t)) / 36e5;
const addH = (t, h) => new Date(new Date(t).getTime() + h * 36e5);
/** last time this drug was given to the child (diary «💊» entry whose name matches the drug's name or aliases) */
export function lastDose(dr, c, at = new Date()) {
  const keys = [dr.name, ...String(dr.alias || '').split(',')].map(norm).map((x) => x.trim()).filter(Boolean);
  return [...logs(c), ...medDoses(c)].sort((a, b) => (a.t < b.t ? 1 : -1)).find((l) => l.k === 'med' && new Date(l.t) <= at && keys.some((k) => norm(`${l.title || ''} ${l.text || ''}`).includes(k))) || null;
}
/** δόσεις που δόθηκαν από τα 💊 Φάρμακα (αγωγές με υπενθύμιση) σε αυτό το πρόσωπο, σαν εγγραφές του ημερολογίου (μόνο για ανάγνωση) */
export function medsFor(c = cur()) { const p = profile(c); const f = firstName(p), full = String(p.name || '').trim(); return f ? MD.all().filter((m) => m.who && (m.who.trim() === f || m.who.trim() === full)) : []; }
/** «💊 Φάρμακο» γραμμένο στο ημερολόγιο (ή στον πυρετό) για φάρμακο που τρέχει σαν αγωγή (π.χ. Aerolin με υπενθυμίσεις):
 *  γίνεται «✓ Δόθηκε» στη δόση της αγωγής που είναι πιο κοντά σε εκείνη την ώρα, και η χωριστή εγγραφή φεύγει (αλλιώς φαίνεται διπλό
 *  και η αγωγή μένει «σε καθυστέρηση»). Μόνο εγγραφές που έγραψε αυτή η συσκευή/ο ίδιος, για να μη μετρηθεί δύο φορές από δύο κινητά. */
let linking = false;
export async function linkMedLogs() {
  if (linking) return 0; linking = true; let n = 0;
  try {
    const me = store.state.user;
    for (const p of profiles()) {
      const act = () => medsFor(p.id).filter((m) => !m.stopped && MD.tracked(m) && m.start); if (!act().length) continue;
      for (const r of logs(p.id).filter((x) => x.k === 'med' && x.title && (!x._cu || x._cu === me)).reverse()) {
        const ms = act();
        const at = new Date(r.t).getTime(); if (isNaN(at)) continue; const tt = norm(r.title);
        const m = ms.find((x) => { const mn = norm(x.name); return mn.length >= 3 && (tt.includes(mn) || mn.includes(tt)) && at >= new Date(x.start).getTime() - 3 * 36e5; }); if (!m) continue;
        const open = MD.doses(m, at + 6 * 36e5).filter((d) => d.given == null && !d.missed && d.at <= at + 4 * 36e5);
        if (!open.length) continue;
        const d = m.mode === 'times' ? open.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a)) : open[0];
        await MD.giveDose(m, d.at, at); await store.del(r._sp || SP, r.id, { quiet: true }); n++;
      }
    }
  } catch (e) { console.warn('linkMedLogs', e); } finally { linking = false; }
  return n;
}
export function medDoses(c = cur()) {
  const out = [];
  for (const m of medsFor(c)) for (const d of MD.doses(m, Date.now())) if (d.given != null) out.push({ id: `${m.id}@${d.given}`, _med: m, k: 'med', t: MD.local(d.given), title: m.name, text: m.dose || null });
  return out;
}
/** what to do for temperature `temp` now: {state:'none'|'ok'|'give'|'wait', drug, dose, weight, reason, next[]} */
export function feverAdvice(c, temp, at = new Date()) {
  const P = feverRules(); const drugs = (P?.drugs || []).filter((d) => d?.name);
  if (!P || !drugs.length) return { state: 'none' };
  const th = num(P.threshold); const weight = latestWeight(c);
  if (!isNaN(th) && num(temp) < th) return { state: 'ok', reason: `Κάτω από ${P.threshold}°C — δεν χρειάζεται αντιπυρετικό σύμφωνα με τις οδηγίες.`, weight };
  const L = drugs.map((d) => ({ d, last: lastDose(d, c, at) }));
  const cross = num(P.crossH);
  // when may this drug be given: its own interval since its last dose, and the gap since any other drug
  const from = (x) => {
    let t = x.last && !isNaN(num(x.d.everyH)) ? addH(x.last.t, num(x.d.everyH)) : null;
    if (!isNaN(cross)) for (const o of L) if (o !== x && o.last) { const u = addH(o.last.t, cross); if (!t || u > t) t = u; }
    return t;
  };
  const ok = (x) => { const t = from(x); return !t || t <= at; };
  const recent = L.filter((x) => x.last).sort((a, b) => (a.last.t < b.last.t ? 1 : -1))[0];
  const ago = (x) => { const h = hoursSince(x.last.t, at); if (h >= 24) return `${Math.floor(h / 24)} μέρ${Math.floor(h / 24) === 1 ? 'α' : 'ες'} (${x.last.t.slice(8, 10)}/${x.last.t.slice(5, 7)})`; return h < 1 ? `${Math.round(h * 60)} λεπτά` : `${Math.floor(h)} ώρ${Math.floor(h) === 1 ? 'α' : 'ες'}${Math.round((h % 1) * 60) ? ` ${Math.round((h % 1) * 60)}λ` : ''}`; };
  const next = L.map((x) => ({ name: x.d.name, at: from(x), last: x.last }));
  const pick = L.find(ok) || null;
  if (!pick) return { state: 'wait', reason: 'Δεν επιτρέπεται άλλη δόση τώρα σύμφωνα με τις οδηγίες.', next: next.filter((x) => x.at), all: next, weight, recent };
  let reason = 'Πρώτη δόση.';
  if (pick !== L[0] && L[0].last) reason = `Δεν έχουν περάσει ${L[0].d.everyH} ώρες από το ${L[0].d.name} (δόθηκε πριν από ${ago(L[0])}) → ${pick.d.name}.`;
  else if (recent) reason = `Τελευταία δόση: ${recent.d.name} πριν από ${ago(recent)}.`;
  return { state: 'give', drug: pick.d, dose: doseFor(pick.d, weight?.w), weight, reason, next: next.filter((x) => x.last), all: next, recent };
}
/** 🌡️ widget (apk 14+): για κάθε παιδί με θερμοκρασία ή φάρμακο τις τελευταίες 36 ώρες — τι μετρήθηκε/δόθηκε και από πότε επιτρέπεται κάθε αντιπυρετικό */
export function feverWidget(now = new Date()) {
  const P = feverRules(); const out = [];
  const hm = (t) => t.slice(11, 16);
  for (const p of profiles().filter((x) => !x.adult)) {
    const L = logs(p.id).filter((x) => (x.k === 'temp' || x.k === 'med') && (now - new Date(x.t)) / 36e5 < 36 && new Date(x.t) <= now);
    if (!L.length) continue;
    const t = L.find((x) => x.k === 'temp'), m = L.find((x) => x.k === 'med');
    const head = [t && `🌡️ ${decS(t.val)}° ${hm(t.t)}`, m && `💊 ${medTxt(m)} ${hm(m.t)}`].filter(Boolean).join(' · ');
    const a = P ? feverAdvice(p.id, undefined, now) : null;
    const drugs = a && a.state !== 'none' ? (P.drugs || []).filter((d) => d?.name).map((d) => { const n = (a.all || []).find((x) => x.name === d.name); return { n: d.name, at: n?.at ? n.at.getTime() : 0 }; }) : [];
    out.push({ name: firstName(p), hash: `#/health/fever/${p.id}`, head, drugs, last: new Date(L[0].t).getTime() });
  }
  return out;
}
/** pediatrician's instructions that match a symptom text */
export function guidesFor(text) {
  const n = norm(text); if (!n.trim()) return [];
  return guides().filter((g) => [g.title, ...String(g.keys || '').split(',')].map((k) => norm(k).trim()).filter((k) => k.length >= 3).some((k) => n.includes(k)));
}

// ---- import of a history file (.json — never part of the app's code, so it stays private) ----
const TYPES = ['hvisit', 'hlab', 'hvac', 'hdoc', 'hprofile', 'hlog', 'hguide', 'hfever', 'med'];   // med: medicines that came with the history (Φάρμακα)
/** λέξεις ενός ονόματος εξέτασης, με τα λατινικά και ελληνικά γράμματα που μοιάζουν ίδια (T3 = Τ3) */
const words = (k) => norm(aName(k)).replace(/[abehikmnoptxyz]/g, (c) => ({ a: 'α', b: 'β', e: 'ε', h: 'η', i: 'ι', k: 'κ', m: 'μ', n: 'ν', o: 'ο', p: 'ρ', t: 'τ', x: 'χ', y: 'υ', z: 'ζ' })[c]).split(/[^\p{L}\d]+/u).filter((w) => w.length > 1);
/** ίδια εξέταση: ίδιο κλειδί, ή όνομα γραμμένο αλλιώς (δική του εξέταση) με κοινή λέξη, ίδια τιμή και μονάδα */
const sameRow = (a, b) => a[0] === b[0] || ((/^c:/.test(a[0]) || /^c:/.test(b[0])) && !isNaN(num(a[1])) && num(a[1]) === num(b[1]) && norm(a[2]) === norm(b[2]) && words(a[0]).some((w) => words(b[0]).includes(w)));
/** εγγραφή αρχείου χωρίς όσα υπάρχουν ήδη με άλλο id (ίδιο άτομο, ίδια μέρα)· null = δεν έμεινε τίποτα καινούριο */
function onlyNew(r) {
  if (r.type !== 'hlab' && r.type !== 'hvisit') return r;
  const had = store.records(r.type, SPS()).filter((x) => x.id !== r.id && childOf(x) === childOf(r) && x.d === r.d); if (!had.length) return r;
  if (r.type === 'hvisit') return had.some((x) => norm(x.title).trim() === norm(r.title).trim()) ? null : r;
  const rows = (r.rows || []).filter((a) => !had.some((x) => (x.rows || []).some((b) => sameRow(a, b))));
  return rows.length ? { ...r, rows } : null;
}
export async function importFile(file, ask) {
  const j = JSON.parse(await file.text());
  const recs = (j.records || []).filter((r) => r && r.id && TYPES.includes(r.type) && (store.anyRecord(SP, r.id)?.type ?? r.type) === r.type);      // όχι πάνω σε εγγραφή άλλου είδους (π.χ. ρυθμίσεις)
  if (j.splinefy !== 'health' || !recs.length) throw new Error('Δεν είναι αρχείο ιστορικού υγείας.');
  // ενήλικας που υπάρχει ήδη με το ίδιο όνομα (π.χ. φτιάχτηκε μόνος του): οι εγγραφές πάνε σε εκείνον
  const map = {};
  for (const r of recs) if (r.type === 'hprofile' && r.adult) { const ex = profiles().find((p) => p.adult && p.id !== r.id && firstName(p) === firstName(r)); if (ex) map[r.id] = ex.id; }
  const all = recs.filter((r) => !(r.type === 'hprofile' && map[r.id])).map(({ priv: _p, ...r }) => (r.child && map[r.child] ? { ...r, child: map[r.child] } : r));
  const out = all.map(onlyNew).filter(Boolean);                              // όσα υπάρχουν ήδη μένουν όπως είναι
  const n = await store.addFile(SP, out.map(({ id, ...set }) => ({ id, set })), ask);        // fixed ids: importing twice does not duplicate
  const ad = all.find((r) => r.type === 'hprofile' && r.adult) || recs.find((r) => r.type === 'hprofile' && map[r.id]);
  if (ad) setCur(map[ad.id] || ad.id);
  return n;
}

// ---- files on OneDrive ----
/** each child's documents folder: the first child's is «Υγεία του παιδιού» (as it always was), the others «Υγεία <όνομα>» */
export const docDir = (c = cur()) => profile(c).docDir || (c === FIRST ? DOC_DIR : `Υγεία ${firstName(profile(c)) || c}`);
async function dir(c) { const P = provider(); return { P, f: await P.folder(store.spaceById(spOf(c)).folder + '/' + docDir(c)) }; }
const cache = new Map();
/** a Blob of the document's file (null if not on OneDrive yet) */
export async function fileOf(doc) {
  if (cache.has(doc.file)) return cache.get(doc.file);
  const { P, f } = await dir(childOf(doc)); const b = await P.getBin(f, doc.file);
  if (b) cache.set(doc.file, docBlob(b, doc.file, doc.mime));
  return cache.get(doc.file) || null;
}
/** upload a file; returns the name it got in the folder */
export async function upload(file, d, title, keep = null) {
  const ext = (file.name.match(/\.\w+$/) || [''])[0].toLowerCase();
  if (keep && keep.toLowerCase().endsWith(ext)) { const { P, f } = await dir(); await P.putBin(f, keep, file); cache.set(keep, file); return keep; }   // same name: replace the file
  const safe = String(title || file.name).replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const name = `${d} ${safe}${ext && !safe.toLowerCase().endsWith(ext) ? ext : ''}`;
  const { P, f } = await dir(); const nm = await freeName(P, f, name); await P.putBin(f, nm, file); cache.set(nm, file);
  return nm;
}

// ---- 📤 η τελευταία αρρώστια για την παιδίατρο: πυρετός, φάρμακα, συμπτώματα, σημειώσεις, μέρα–μέρα ----
const ILL = new Set(['temp', 'med', 'sym', 'note', 'visit', 'exam']);
const dd = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const DAYN = ['Κυρ', 'Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ'];
/** όλες οι εγγραφές αρρώστιας (και οι δόσεις από τα Φάρμακα), πιο πρόσφατες πρώτα */
const illEntries = (c) => [...logs(c).filter((x) => ILL.has(x.k)), ...medDoses(c)].sort((a, b) => (a.t < b.t ? 1 : -1));
/** η αρχή της τελευταίας αρρώστιας: πίσω από την πιο πρόσφατη εγγραφή, όσο δεν υπάρχει κενό πάνω από 2 μέρες */
export function illnessStart(c = cur()) {
  const L = illEntries(c); if (!L.length) return null;
  let from = L[0].t.slice(0, 10);
  for (const x of L) { const d = x.t.slice(0, 10); if ((parseISO(from) - parseISO(d)) / 864e5 > 2.01) break; if (d < from) from = d; }
  return from;
}
/** 📤 για την παιδίατρο, όπως τα ζητάει: μέρα, και από κάτω «ώρα 🌡️ θερμοκρασία - φάρμακο» (φάρμακο χωρίς θερμοκρασία σε δική του γραμμή) · desc = λίγα λόγια πάνω πάνω */
export function feverText(c = cur(), from = today(), to = today(), desc = '') {
  const L = [...logs(c).filter((x) => x.k === 'temp' || x.k === 'med'), ...medDoses(c)].filter((x) => { const d = x.t.slice(0, 10); return d >= from && d <= to; }).sort((a, b) => (a.t < b.t ? 1 : -1));
  const groups = episodes(L).reverse();
  const out = []; if (desc.trim()) out.push(desc.trim(), '');
  let day = '';
  for (const g of groups) {
    const d = g[0].t.slice(0, 10);
    if (d !== day) { if (day) out.push(''); const dt = parseISO(d); out.push(`${DAYN[dt.getDay()]} ${dd(d)}`, ''); day = d; }
    const tp = g.filter((x) => x.k === 'temp'), md = g.filter((x) => x.k === 'med');
    const t = tp.map((x) => `🌡️ ${decS(x.val)}°C`).join(', '), m = md.map((x) => medTxt(x)).join(', ');
    out.push(`${g[0].t.slice(11, 16)} ${t ? `${t}${m ? ` - ${m}` : ''}` : `💊 ${m}`}`);
  }
  return out.join('\n');
}
/** η αναφορά από `from` έως σήμερα: { from, to, text (για Viber/email), html (για PDF), n } */
export function illnessReport(c = cur(), from = illnessStart(c)) {
  const P = profile(c); const name = firstName(P) || 'Παιδί';
  const L = illEntries(c).filter((x) => x.t.slice(0, 10) >= from).reverse();
  const vis = visits(c).filter((v) => v.d >= from);
  const to = L.length ? L[L.length - 1].t.slice(0, 10) : today();
  const temps = L.filter((x) => x.k === 'temp' && !isNaN(num(x.val)));
  const max = temps.length ? Math.max(...temps.map((x) => num(x.val))) : null;
  const F = feverFrom(); const feverT = temps.filter((x) => num(x.val) >= F);
  const meds = new Map(); for (const x of L.filter((y) => y.k === 'med')) { const k = x.title || '—'; const m = meds.get(k) || { n: 0, doses: new Set() }; m.n++; if (x.val != null) m.doses.add(`${decS(x.val)} ${x.unit || ''}`.trim()); meds.set(k, m); }
  const w = latestWeight(c); const age = ageAt(today(), c);
  const line = (x) => {
    const hm = x.t.slice(11, 16);
    if (x.k === 'temp') return `${hm}  🌡️ ${decS(x.val)}°C${x.text ? ` (${x.text})` : ''}`;
    if (x.k === 'med') return `${hm}  💊 ${medTxt(x)}${x._med ? ' (αγωγή)' : ''}${x.text && !/^Αντιπυρετικό/.test(x.text) ? ` (${x.text})` : ''}`;
    return `${hm}  ${LOGK[x.k][0]} ${[x.title, x.text].filter(Boolean).join(': ')}${x.dr ? `\n        👩‍⚕️ ${x.dr}` : ''}`;
  };
  const days = new Map(); for (const x of L) { const d = x.t.slice(0, 10); if (!days.has(d)) days.set(d, []); days.get(d).push(x); }
  for (const v of vis) { if (!days.has(v.d)) days.set(v.d, []); }
  const ord = [...days.keys()].sort();
  const head = [`${name}${age ? ` · ${age}` : ''}${w ? ` · ${decS(w.w)} kg` : ''}`,
    `Πορεία ${from === to ? dd(from) : `${dd(from)} – ${dd(to)}`}`,
    [max != null ? `Μέγιστη ${decS(max)}°C` : null, feverT.length ? `πυρετός ≥${decS(F)}°C σε ${feverT.length} ${feverT.length === 1 ? 'μέτρηση' : 'μετρήσεις'}` : temps.length ? 'χωρίς πυρετό' : null].filter(Boolean).join(' · '),
    meds.size ? `Φάρμακα: ${[...meds].map(([k, m]) => `${k} ×${m.n}${m.doses.size ? ` (${[...m.doses].join(', ')})` : ''}`).join(' · ')}` : null].filter(Boolean);
  const body = ord.map((d) => { const dt = parseISO(d); const xs = days.get(d) || []; const vs = vis.filter((v) => v.d === d);
    return [`\n${DAYN[dt.getDay()]} ${dd(d)}`, ...vs.map((v) => `       🩺 ${v.title}${v.text ? `: ${v.text}` : ''}${v.meds?.length ? ` · ${v.meds.join(', ')}` : ''}`), ...xs.map(line)].join('\n'); });
  const text = [...head, ...body].join('\n');
  // HTML (PDF): ίδια στοιχεία, πίνακας ανά μέρα + διάγραμμα θερμοκρασίας
  const e = (x) => String(x ?? '').replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[m]);
  let svg = '';
  if (temps.length >= 2) {
    const W = 640, Hh = 170, pl = 34, pr = 10, pt = 10, pb = 22; const ts = temps.map((x) => new Date(x.t).getTime()); const t0 = Math.min(...ts), t1 = Math.max(...ts) || t0 + 1;
    const lo = Math.min(36.5, ...temps.map((x) => num(x.val))), hi = Math.max(39.5, max);
    const X = (t) => pl + ((t - t0) / (t1 - t0 || 1)) * (W - pl - pr), Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (Hh - pt - pb);
    svg = `<svg viewBox="0 0 ${W} ${Hh}" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif" style="width:100%;max-width:640px"><rect x="${pl}" y="${Y(hi)}" width="${W - pl - pr}" height="${Y(F) - Y(hi)}" fill="#fbe3e0"/>`;
    for (let v = Math.ceil(lo); v <= hi; v++) svg += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#dde"/><text x="${pl - 4}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#667">${v}</text>`;
    for (const x of L.filter((y) => y.k === 'med')) { const t = new Date(x.t).getTime(); if (t >= t0 && t <= t1) svg += `<line x1="${X(t)}" x2="${X(t)}" y1="${pt}" y2="${Hh - pb}" stroke="#2a9d8f" stroke-dasharray="3 3"/><text x="${X(t) + 2}" y="${Hh - pb - 3}" font-size="10" fill="#2a9d8f">${e(x.title || '')}</text>`; }
    svg += `<polyline fill="none" stroke="#c0392b" stroke-width="2" points="${temps.map((x) => `${X(new Date(x.t).getTime())},${Y(num(x.val))}`).join(' ')}"/>${temps.map((x) => `<circle cx="${X(new Date(x.t).getTime())}" cy="${Y(num(x.val))}" r="3.5" fill="#c0392b"/>`).join('')}`;
    for (const d of ord) { const t = parseISO(d).getTime(); if (t >= t0 && t <= t1) svg += `<text x="${X(t)}" y="${Hh - 6}" font-size="11" fill="#667">${dd(d)}</text>`; }
    svg += '</svg>';
  }
  const html = `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${e(name)} · πορεία ${e(dd(from))}–${e(dd(to))}</title><style>
    body{font:13px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2733;margin:22px}h1{font-size:19px;margin:0 0 2px}.s{color:#556;margin:2px 0}h2{font-size:14px;margin:14px 0 4px;border-bottom:1px solid #ccd;padding-bottom:2px}
    .r{display:flex;gap:10px;padding:3px 0;border-bottom:1px dotted #e3e8ed;break-inside:avoid}.t{color:#667;min-width:42px}.f{color:#c0392b;font-weight:700}.m{color:#1b7a6e;font-weight:600}.dr{color:#445;padding-left:52px;font-size:12px}@page{margin:14mm}</style></head><body>
    <h1>${e(head[0])}</h1>${head.slice(1).map((h) => `<div class="s">${e(h)}</div>`).join('')}${svg ? `<div style="margin-top:10px">${svg}</div>` : ''}
    ${ord.map((d) => { const dt = parseISO(d); return `<h2>${DAYN[dt.getDay()]} ${dd(d)}</h2>${vis.filter((v) => v.d === d).map((v) => `<div class="r"><span class="t"></span><span>🩺 <b>${e(v.title)}</b>${v.text ? ` — ${e(v.text)}` : ''}${v.meds?.length ? ` · ${e(v.meds.join(', '))}` : ''}</span></div>`).join('')}${(days.get(d) || []).map((x) => `<div class="r"><span class="t">${x.t.slice(11, 16)}</span><span class="${x.k === 'temp' ? (num(x.val) >= F ? 'f' : '') : x.k === 'med' ? 'm' : ''}">${e(line(x).slice(7).split('\n')[0])}</span></div>${x.dr ? `<div class="dr">👩‍⚕️ ${e(x.dr)}</div>` : ''}`).join('')}`; }).join('')}
    </body></html>`;
  return { from, to, text, html, n: L.length + vis.length };
}

/** 📤 όλο το ιστορικό ενός προσώπου σε απλό κείμενο (για να το στείλεις σε γιατρό ή στον Claude) */
export function exportText(c = cur()) {
  const META = new Set(['id', '_t', '_u', '_m', '_x', '_sp', '_cu', 'type', 'child', 'data', 'blob', 'thumb', 'img']);
  const fd = (d) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d || '');
  const flds = (r, skip = []) => Object.entries(r).filter(([k, v]) => !META.has(k) && !skip.includes(k) && v != null && v !== '' && !(Array.isArray(v) && !v.length) && typeof v !== 'object').map(([k, v]) => `${k}: ${v}`).join(' · ');
  const P = profile(c); const out = [`# Ιστορικό υγείας · ${P.name || ''}`, `Εξαγωγή: ${fd(new Date().toISOString().slice(0, 10))}`, ''];
  const pf = flds(P, ['name', 'adult']); if (pf) out.push(pf, '');
  const ev = events(c); if (ev.length) { out.push('## Συμβάντα / παθήσεις'); for (const e of ev) { out.push(`- ${fd(e.d)} · ${e.title || ''}${e.done ? ' (έκλεισε)' : ''}${e.text ? ` — ${e.text}` : ''}`); for (const u of e.ups || []) out.push(`  - ${fd(u.d)}: ${u.text || ''}${u.f ? ` (${u.f})` : ''}`); } out.push(''); }
  const vs = visits(c); if (vs.length) { out.push('## Επισκέψεις / διαγνώσεις / συνταγές'); for (const v of vs) out.push(`- ${fd(v.d)} · ${flds(v, ['d', 'docs'])}`); out.push(''); }
  const lb = labs(c); if (lb.length) { out.push('## Εξετάσεις'); for (const l of lb) { out.push(`### ${fd(l.d)}${l.lab ? ` · ${l.lab}` : ''}${l.title ? ` · ${l.title}` : ''}`); for (const r of l.rows || []) { const f = flag(r); out.push(`- ${aName(r[0])}: ${r[1]} ${r[2] || ''}${r[3] && r[3] !== '!' ? ` (ΤΑ ${r[3]})` : ''}${f === 'hi' ? ' ↑' : f === 'lo' ? ' ↓' : ''}`); } } out.push(''); }
  const vc = vaccines(c); if (vc.length) { out.push('## Εμβόλια'); for (const v of vc) out.push(`- ${flds(v)}`); out.push(''); }
  const lg = logs(c).filter((x) => ['med', 'sym', 'visit', 'exam', 'note', 'vacc'].includes(x.k)).slice(0, 80); if (lg.length) { out.push('## Ημερολόγιο (πρόσφατα)'); for (const x of lg) out.push(`- ${fd(x.t?.slice(0, 10))} ${LOGK[x.k]?.[1] || x.k}: ${flds(x, ['t', 'k'])}`); out.push(''); }
  // μετρήσεις σώματος από τη Διατροφή (μόνο για το δικό σου προφίλ: είναι στον προσωπικό σου χώρο)
  if (P.adult && firstName(P) === store.state.user) { const ws = FD.weights(); if (ws.length) { out.push('## Μετρήσεις σώματος'); for (const w of ws) out.push(`- ${fd(w.d)} · ${FD.measTxt(w)}${w.src ? ` · ${w.src}` : ''}${w.note ? ` · ${w.note}` : ''}`); out.push(''); } }
  const dc = docs(c); if (dc.length) { out.push('## Έγγραφα'); for (const d of dc) out.push(`- ${fd(d.d)} · ${d.title || d.file || ''}`); }
  return out.join('\n');
}

/** το κείμενο της εξαγωγής ως απλή σελίδα HTML (για εκτύπωση / αποθήκευση ως PDF) */
export function exportHtml(c = cur()) {
  const e = (x) => String(x).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[m]);
  const body = exportText(c).split('\n').map((l) => {
    if (l.startsWith('### ')) return `<h3>${e(l.slice(4))}</h3>`;
    if (l.startsWith('## ')) return `<h2>${e(l.slice(3))}</h2>`;
    if (l.startsWith('# ')) return `<h1>${e(l.slice(2))}</h1>`;
    if (l.startsWith('  - ')) return `<div class="li sub">${e(l.slice(4))}</div>`;
    if (l.startsWith('- ')) { const t = e(l.slice(2)); return `<div class="li${/[↑↓]$/.test(l) ? ' fl' : ''}">${t}</div>`; }
    return l.trim() ? `<p>${e(l)}</p>` : '';
  }).join('');
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${e(exportText(c).split('\n')[0].slice(2))}</title><style>
    body{font:12.5px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d2733;margin:24px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #ccd;padding-bottom:3px}
    h3{font-size:13px;margin:12px 0 4px;color:#445}.li{padding:2px 0 2px 12px;border-bottom:1px dotted #e3e8ed;break-inside:avoid}.li.sub{padding-left:28px;color:#556}.li.fl{font-weight:600;color:#a33}p{margin:2px 0;color:#556}
    @page{margin:14mm}</style></head><body>${body}</body></html>`;
}
