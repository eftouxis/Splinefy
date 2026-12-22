// Splinefy — υπενθυμίσεις με email (Google Apps Script, στον δικό σου λογαριασμό Google)
//
// Στήσιμο (μία φορά):
// 1. script.google.com → Νέο έργο → σβήσε ό,τι έχει και επικόλλησε όλο αυτό το αρχείο → Αποθήκευση (όνομα: Splinefy υπενθυμίσεις).
// 2. Πάνω, διάλεξε τη συνάρτηση «setup» → Εκτέλεση → δώσε άδεια (Advanced → Go to … → Allow).
//    Φτιάχνει το καθημερινό ξυπνητήρι (κάθε πρωί 7–8) και σου στέλνει ένα δοκιμαστικό email.
// 3. Ανάπτυξη (Deploy) → Νέα ανάπτυξη → τύπος «Εφαρμογή ιστού» (Web app)
//    Εκτέλεση ως: «Εγώ» · Ποιος έχει πρόσβαση: «Οποιοσδήποτε» → Ανάπτυξη → αντέγραψε τη διεύθυνση (…/exec).
// 4. Splinefy → Ρυθμίσεις → «Υπενθυμίσεις με email» → επικόλλησε τη διεύθυνση και το «Κλειδί» (ήρθε με το email του setup) → Αποθήκευση & δοκιμή.
//
// Κλειδί: το «setup» φτιάχνει ένα τυχαίο μυστικό κλειδί (μία φορά, μένει ίδιο) και σου το στέλνει με email.
// Το script δέχεται μόνο ό,τι έρχεται με αυτό το κλειδί — όποιος μάθει τη διεύθυνση /exec δεν μπορεί να κάνει τίποτα.
// Το ξαναβλέπεις τρέχοντας «showKey». Νέο κλειδί: «newKey» (μετά βάλε το νέο στην εφαρμογή).
//
// Η εφαρμογή στέλνει εδώ μόνο τις υπενθυμίσεις (σημειώσεις μαθητών, Εργασίες, Φάρμακα: κείμενο και ώρα) — τίποτα οικονομικό.
// Τα email πάνε μόνο σε εσένα (τον λογαριασμό που έτρεξε το script) και στη διεύθυνση του άλλου που έχεις στην εφαρμογή. Η πρώτη τέτοια
// διεύθυνση κλειδώνει· σε οποιαδήποτε άλλη δεν στέλνεται τίποτα και σου έρχεται email. Άλλαξε η διεύθυνση; Τρέξε «allowMail».
// 📅 Ημερολόγιο του Splinefy: διαβάζει όλα τα ημερολόγιά σου και γράφει τις αλλαγές σου (μετακίνηση, αντιγραφή, νέο, αλλαγή, διαγραφή) — calOp.
// «🔔 Στο κινητό»: το script βάζει γεγονός με ειδοποίηση στο Google Ημερολόγιο «Splinefy» (το βλέπεις στο κινητό σαν ειδοποίηση).
// Τα Μαθήματα διαβάζουν από εδώ το ημερολόγιο των ιδιαιτέρων (doGet με cal=…), ώστε ο έλεγχος να γίνεται σε κάθε άνοιγμα χωρίς σύνδεση Google.
// Μετά από ενημέρωση του κώδικα: ξανατρέξε «setup» (θα ζητήσει άδεια και για το Ημερολόγιο) — η διεύθυνση /exec μένει ίδια αν κάνεις
// «Διαχείριση αναπτύξεων → ✎ → Έκδοση: Νέα έκδοση».

const P = PropertiesService.getScriptProperties();
const TZ = 'Europe/Athens';
const me = () => Session.getEffectiveUser().getEmail();
const out = (s) => ContentService.createTextOutput(s);
const todayStr = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// properties hold at most ~9 KB each: the list is kept in pieces
function putBig(key, val) {
  const str = JSON.stringify(val); const n = Math.ceil(str.length / 8000) || 1; const old = Number(P.getProperty(key + '#') || 0);
  const all = {}; for (let i = 0; i < n; i++) all[`${key}_${i}`] = str.slice(i * 8000, (i + 1) * 8000); all[key + '#'] = String(n);
  P.setProperties(all); for (let i = n; i < old; i++) P.deleteProperty(`${key}_${i}`);
}
function getBig(key, def) {
  const n = Number(P.getProperty(key + '#') || 0); if (!n) return def;
  let str = ''; for (let i = 0; i < n; i++) str += P.getProperty(`${key}_${i}`) || '';
  try { return JSON.parse(str); } catch (_) { return def; }
}
function locked(fn) { const l = LockService.getScriptLock(); if (!l.tryLock(20000)) return; try { fn(); } finally { l.releaseLock(); } }
const nowStr = () => Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm");
const li = (i) => `<li style="margin:6px 0">${esc(i.icon || '📌')} <b>${esc(i.who)}</b>${i.next ? ` · ${esc(i.next)}` : ''}<br>${esc(i.text)}</li>`;
// ποιες διευθύνσεις (εκτός από τη δική σου) επιτρέπονται: κι αν μάθει κάποιος το κλειδί, δεν στέλνει email σε τρίτους
const mailsOf = (list) => { const s = {}; list.forEach((i) => (Array.isArray(i.to) ? i.to : []).forEach((x) => { const a = String(x).trim().toLowerCase(); if (a !== 'me' && a !== me().toLowerCase() && /^[^@\s,;<>]+@[^@\s,;<>]+$/.test(a)) s[a] = 1; })); return Object.keys(s); };
function allowed(a) {
  a = String(a).trim().toLowerCase(); if (a === me().toLowerCase()) return true;
  if (!mailsOf([{ to: [a] }]).length) return false;
  const l = getBig('allow', null);
  if (!l) { putBig('allow', [a]); MailApp.sendEmail({ to: me(), subject: 'Splinefy: υπενθυμίσεις και στο ' + a, htmlBody: `Από εδώ και πέρα οι υπενθυμίσεις πάνε σε εσένα και στο <b>${esc(a)}</b>, σε κανέναν άλλον. Δεν το ξέρεις; Τρέξε «newKey» στο script.` }); return true; }
  if (l.indexOf(a) >= 0) return true;
  const told = getBig('told', []);
  if (told.length < 20 && told.indexOf(a) < 0) { putBig('told', told.concat(a)); MailApp.sendEmail({ to: me(), subject: 'Splinefy: δεν στάλθηκε υπενθύμιση στο ' + a, htmlBody: `Η διεύθυνση <b>${esc(a)}</b> δεν είναι στις επιτρεπόμενες (${esc(l.join(', '))}), οπότε η υπενθύμιση ήρθε σε εσένα.<br>Αν την άλλαξες εσύ στην εφαρμογή, τρέξε «allowMail» στο script. Αν όχι, τρέξε «newKey».` }); }
  return false;
}
/** τρέξ' το αν άλλαξες στην εφαρμογή το email του άλλου: επιτρέπονται μόνο όσες διευθύνσεις έχουν οι τωρινές υπενθυμίσεις */
function allowMail() {
  const l = mailsOf(getBig('items', [])); if (l.length) putBig('allow', l); else { P.deleteProperty('allow#'); } putBig('told', []);
  MailApp.sendEmail({ to: me(), subject: 'Splinefy: ποιοι παίρνουν email', htmlBody: l.length ? `Εσύ και: <b>${esc(l.join(', '))}</b>` : 'Μόνο εσύ. Η πρώτη διεύθυνση που θα ζητήσει η εφαρμογή θα κλειδώσει.' });
}
function send(list, tail) {
  // grouped by who gets them: «me» = the owner of the script, or another address (Αγωγές «και οι δύο»)
  const groups = {};
  list.forEach((i) => { const to = (i.to && i.to.length ? i.to : ['me']).map((x) => (x === 'me' || !allowed(x) ? me() : String(x).trim())).filter((x, k, l) => l.indexOf(x) === k).join(','); (groups[to] = groups[to] || []).push(i); });
  Object.keys(groups).forEach((to) => send1(to, groups[to], tail));
}
function send1(to, list, tail) {
  MailApp.sendEmail({ to, subject: `${list.length === 1 ? `${list[0].icon || '📌'} ${list[0].who} — ${list[0].text}` : `🔔 ${list.length} υπενθυμίσεις`} · Splinefy`.slice(0, 120),
    htmlBody: `<div style="font-family:sans-serif;font-size:15px"><ul style="padding-left:18px">${list.map(li).join('')}</ul><div style="color:#888;font-size:12px">${tail}</div></div>` });
}

/** GET: έλεγχος ότι ζει · με ?cal=…&from=…&to=…&k=… δίνει στα Μαθήματα τα γεγονότα του ημερολογίου (μόνο ανάγνωση), για τον αυτόματο έλεγχο */
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.op) return calOp(q);
  if (!q.cal) return out('Splinefy υπενθυμίσεις: εντάξει');
  const json = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const K = P.getProperty('KEY'); if (!K || q.k !== K) return json({ err: 'forbidden' });
  const cal = CalendarApp.getCalendarsByName(q.cal)[0] || CalendarApp.getAllCalendars().filter((c) => c.getName().toLowerCase() === String(q.cal).toLowerCase())[0];
  if (!cal) return json({ err: 'nocal' });
  const day = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null;
  const from = day(q.from), to = day(q.to); if (!from || !to) return json({ err: 'dates' });
  const a = Utilities.parseDate(from + ' 00:00', TZ, 'yyyy-MM-dd HH:mm'), b = Utilities.parseDate(to + ' 23:59', TZ, 'yyyy-MM-dd HH:mm');
  const ev = cal.getEvents(a, b).filter((x) => !x.isAllDayEvent()).slice(0, 1500)
    .map((x) => ({ s: x.getTitle(), l: x.getLocation() || '', a: x.getStartTime().toISOString(), b: x.getEndTime().toISOString() }));
  return json({ ev });
}

/** the app sends the whole list of open reminders: [{id, show:'yyyy-mm-dd', at?:'yyyy-mm-ddTHH:mm', icon, who, text, next}] */
function doPost(e) {
  let body; try { body = JSON.parse(e.postData.contents); } catch (_) { return out('bad'); }
  if (body.op) return calOp(body);                         // 📅 αλλαγές από το ημερολόγιο του Splinefy
  const K = P.getProperty('KEY'); if (!K || body.k !== K) return out('forbidden');       // no key yet → run «setup» first
  if (body.test) MailApp.sendEmail({ to: me(), subject: '✓ Splinefy: οι υπενθυμίσεις με email δουλεύουν', htmlBody: 'Από εδώ και πέρα θα σου έρχονται εδώ οι υπενθυμίσεις: Εργασίες και σημειώσεις το πρωί (ή όποτε όρισες), Φάρμακα στην ώρα της δόσης (ή λίγο πριν).' });
  if (Array.isArray(body.items)) locked(() => {
    putBig('items', body.items.slice(0, 400));
    const ids = new Set(body.items.map((i) => i.id)); const sent = getBig('sent', {});
    Object.keys(sent).forEach((k) => { if (!ids.has(k.split('|')[0])) delete sent[k]; });         // forget the closed ones
    putBig('sent', sent);
  });
  const h = Number(Utilities.formatDate(new Date(), TZ, 'H'));
  if (h >= 8) daily();                                      // written after the morning email: today's ones go now
  tick();                                                   // (tick also brings the calendar up to date)
  return out('ok');
}

/** every morning: one email with what starts today (or earlier and was never sent) — not the timed ones */
function daily() {
  locked(() => {
    const items = getBig('items', []); const sent = getBig('sent', {}); const t = todayStr();
    const due = items.filter((i) => i.ch !== 'cal' && !i.at && i.show && i.show <= t && !sent[`${i.id}|${i.show}`]);
    if (!due.length) return;
    send(due, 'Όταν γίνει, πάτα ✓ / ☐ στην εφαρμογή.');
    due.forEach((i) => { sent[`${i.id}|${i.show}`] = t; }); putBig('sent', sent);
  });
}
/** every 5 minutes: the timed ones (medicine doses) whose time came (up to 3 hours late, not older) */
function tick() {
  locked(() => {
    const items = getBig('items', []); const sent = getBig('sent', {}); const n = nowStr();
    const old = Utilities.formatDate(new Date(Date.now() - 3 * 36e5), TZ, "yyyy-MM-dd'T'HH:mm");
    const due = items.filter((i) => i.ch !== 'cal' && i.at && i.at <= n && i.at >= old && !sent[`${i.id}|${i.at}`]);
    if (!due.length) return;
    send(due, 'Όταν τη δώσεις, πάτα ✓ Δόθηκε στην εφαρμογή — η επόμενη μετράει από εκεί.');
    due.forEach((i) => { sent[`${i.id}|${i.at}`] = n; }); putBig('sent', sent);
  });
  syncCal();
}

/** «🔔 Στο κινητό» (ch:'cal'): an event with a pop-up in the calendar «Splinefy», for what comes in the next 2 days;
 *  when it is done / given / deleted in the app, its future event goes away */
function calendar() { return CalendarApp.getCalendarsByName('Splinefy')[0] || CalendarApp.createCalendar('Splinefy', { color: CalendarApp.Color.BLUE }); }
function syncCal() {
  locked(() => {
    const items = getBig('items', []).filter((i) => i.ch === 'cal' && (!i.to || !i.to.length || i.to.indexOf('me') >= 0));
    const map = getBig('cal', {}); const now = Date.now(); const ahead = now + 48 * 36e5;
    const want = {};
    items.forEach((i) => { const w = i.at || (i.show ? i.show + 'T09:00' : ''); if (!w) return;
      const t = Utilities.parseDate(w, TZ, "yyyy-MM-dd'T'HH:mm").getTime(); if (t < now - 10 * 60000 || t > ahead) return; want[`${i.id}|${w}`] = { i, t }; });
    let cal = null; const getCal = () => cal || (cal = calendar());
    Object.keys(map).forEach((k) => {
      const e = map[k];
      if (!want[k] && e.t > now) { try { const ev = getCal().getEventById(e.ev); if (ev) ev.deleteEvent(); } catch (_) { /* already gone */ } delete map[k]; }
      else if (e.t < now - 2 * 864e5) delete map[k];
    });
    Object.keys(want).forEach((k) => {
      if (map[k]) return; const { i, t } = want[k];
      const ev = getCal().createEvent(`${i.icon || '🔔'} ${i.who} — ${i.text}`.slice(0, 200), new Date(t), new Date(t + 10 * 60000), { description: `${i.next || ''}\nΣτην εφαρμογή: ✓ όταν γίνει.` });
      ev.removeAllReminders(); ev.addPopupReminder(0);
      map[k] = { ev: ev.getId(), t };
    });
    putBig('cal', map);
  });
}

/** run once (and again after updating the code): the alarms + a test email */
const key = () => { let k = P.getProperty('KEY'); if (!k) { k = Utilities.getUuid().replace(/-/g, ''); P.setProperty('KEY', k); } return k; };
function showKey() { Logger.log('Κλειδί: ' + key()); MailApp.sendEmail({ to: me(), subject: 'Splinefy: το κλειδί του script', htmlBody: `Κλειδί: <b>${key()}</b><br>Splinefy → Ρυθμίσεις → Υπενθυμίσεις με email → «Κλειδί».` }); }
function newKey() { P.deleteProperty('KEY'); showKey(); }
function setup() {
  ScriptApp.getProjectTriggers().forEach((x) => ScriptApp.deleteTrigger(x));
  ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  const l = mailsOf(getBig('items', [])); if (l.length && !getBig('allow', null)) putBig('allow', l);      // το email του άλλου, από τις τωρινές υπενθυμίσεις
  calendar();                                                // asks for calendar permission now and makes «Splinefy»
  MailApp.sendEmail({ to: me(), subject: 'Splinefy: το script στήθηκε', htmlBody: `Κλειδί: <b>${key()}</b><br><br>Αν δεν το έχεις κάνει: «Ανάπτυξη → Εφαρμογή ιστού». Μετά, στις Ρυθμίσεις της εφαρμογής βάλε τη διεύθυνση (…/exec) και το κλειδί.` });
}

// ---------- 📅 Ημερολόγιο του Splinefy (doGet ?op=…&k=…) ----------
// cals: τα ημερολόγιά σου · ev: τα γεγονότα from..to (yyyy-mm-dd) · move / copy / save / del: αλλαγές που γράφονται στο Google Calendar.
// Ένα γεγονός ορίζεται από ημερολόγιο + id + αρχική ώρα έναρξης (στα επαναλαμβανόμενα αλλάζει μόνο εκείνη η φορά).
const EVCOL = { 1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000' };
function calOp(q) {
  const json = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const K = P.getProperty('KEY'); if (!K || q.k !== K) return json({ err: 'forbidden' });
  try {
    const ymd = (d) => Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
    const day = (s) => Utilities.parseDate(s + ' 00:00', TZ, 'yyyy-MM-dd HH:mm');
    const getCal = (id) => { const c = CalendarApp.getCalendarById(id); if (!c) throw new Error('nocal'); return c; };
    const find = (c, id, a) => {
      const t = new Date(a); const allDay = /^\d{4}-\d{2}-\d{2}$/.test(a);
      const list = allDay ? c.getEventsForDay(day(a)) : c.getEvents(new Date(t.getTime() - 60000), new Date(t.getTime() + 60000));
      const ev = list.filter((x) => x.getId() === id)[0]; if (!ev) throw new Error('notfound'); return ev;
    };
    const pack = (x, ci) => {
      const ad = x.isAllDayEvent(); let col = ''; try { col = EVCOL[x.getColor()] || ''; } catch (_) { /* */ }
      return { c: ci, i: x.getId(), s: x.getTitle(), l: x.getLocation() || '', n: (x.getDescription() || '').slice(0, 1500), ad: ad ? 1 : 0,
        a: ad ? ymd(x.getAllDayStartDate()) : x.getStartTime().toISOString(), b: ad ? ymd(x.getAllDayEndDate()) : x.getEndTime().toISOString(),
        r: x.isRecurringEvent() ? 1 : 0, col };
    };
    const setTimes = (ev, ad, a, b) => { if (ad) ev.setAllDayDates(day(a), day(b)); else ev.setTime(new Date(a), new Date(b)); };
    if (q.op === 'cals') {
      const def = CalendarApp.getDefaultCalendar().getId();
      return json({ cals: CalendarApp.getAllCalendars().map((c) => ({ id: c.getId(), name: c.getName(), col: c.getColor(), own: c.isOwnedByMe() ? 1 : 0, def: c.getId() === def ? 1 : 0, hid: c.isHidden() ? 1 : 0 })) });
    }
    if (q.op === 'ev') {
      const a = day(q.from), b = day(q.to); b.setDate(b.getDate() + 1);
      const ids = String(q.cals || '').split(',').filter(Boolean); const ev = []; const bad = [];
      ids.forEach((id, ci) => { try { getCal(id).getEvents(a, b).forEach((x) => ev.push(pack(x, ci))); } catch (e) { bad.push(id); } });
      const bd = birthdays(ev);
      return json({ ev: ev.slice(0, 3000), bad, bd });
    }
    const o = q.o || JSON.parse(q.d || '{}');
    if (q.op === 'move') { const c = getCal(o.cal); const ev = find(c, o.id, o.a); setTimes(ev, ev.isAllDayEvent(), o.na, o.nb); return json({ ok: 1, e: pack(ev, 0) }); }
    if (q.op === 'copy') {
      const c = getCal(o.cal); const src = find(c, o.id, o.a); const opt = { location: src.getLocation() || '', description: src.getDescription() || '' };
      const ev = src.isAllDayEvent() ? c.createAllDayEvent(src.getTitle(), day(o.na), day(o.nb), opt) : c.createEvent(src.getTitle(), new Date(o.na), new Date(o.nb), opt);
      try { const col = src.getColor(); if (col) ev.setColor(col); } catch (_) { /* */ }
      return json({ ok: 1, e: pack(ev, 0) });
    }
    if (q.op === 'save') {
      const c = getCal(o.cal); const opt = { location: o.l || '', description: o.n || '' };
      if (o.n == null && o.id) opt.description = find(c, o.id, o.a).getDescription() || '';
      if (!o.id) { const ev = o.ad ? c.createAllDayEvent(o.s || '(χωρίς τίτλο)', day(o.na), day(o.nb), opt) : c.createEvent(o.s || '(χωρίς τίτλο)', new Date(o.na), new Date(o.nb), opt); return json({ ok: 1, e: pack(ev, 0) }); }
      const ev = find(c, o.id, o.a);
      if (o.ncal && o.ncal !== o.cal) {                          // άλλο ημερολόγιο: νέο εκεί, σβήνει το παλιό
        const n = getCal(o.ncal); const ne = o.ad ? n.createAllDayEvent(o.s || '(χωρίς τίτλο)', day(o.na), day(o.nb), opt) : n.createEvent(o.s || '(χωρίς τίτλο)', new Date(o.na), new Date(o.nb), opt);
        ev.deleteEvent(); return json({ ok: 1, e: pack(ne, 0) });
      }
      ev.setTitle(o.s || '(χωρίς τίτλο)'); ev.setLocation(o.l || ''); if (o.n != null) ev.setDescription(o.n);
      if (!!o.ad !== ev.isAllDayEvent()) { if (o.ad) ev.setAllDayDates(day(o.na), day(o.nb)); else ev.setTime(new Date(o.na), new Date(o.nb)); } else setTimes(ev, !!o.ad, o.na, o.nb);
      return json({ ok: 1, e: pack(ev, 0) });
    }
    if (q.op === 'title') { const c = getCal(o.cal); const ev = find(c, o.id, o.a); ev.setTitle(o.s || '(χωρίς τίτλο)');
      if (o.x === 1) ev.removeAllReminders(); else if (o.x === 0) ev.resetRemindersToDefault();   // ακυρωμένο: χωρίς ειδοποιήσεις
      return json({ ok: 1, e: pack(ev, 0) }); }   // ακύρωση / επαναφορά
    if (q.op === 'del') {
      const c = getCal(o.cal); const ev = find(c, o.id, o.a);
      if (o.scope === 'all' && ev.isRecurringEvent()) { ev.getEventSeries().deleteEventSeries(); return json({ ok: 1 }); }
      if (o.scope === 'fwd' && ev.isRecurringEvent()) { cutSeries(o.cal, c, o.id, ev); return json({ ok: 1 }); }
      ev.deleteEvent(); return json({ ok: 1 });
    }
    return json({ err: 'op' });
  } catch (e) { return json({ err: String(e.message || e) }); }
}

/** «αυτό και τα επόμενα»: η σειρά σταματάει πριν από αυτή τη φορά (UNTIL) — με την υπηρεσία «Google Calendar API» του script, αν είναι ενεργή·
 *  αλλιώς σβήνει μία-μία τις επόμενες φορές (ως 3 χρόνια μπροστά) */
function cutSeries(calId, c, id, ev) {
  const at = ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime();
  try {
    if (typeof Calendar === 'undefined') throw new Error('no advanced');
    const m = Calendar.Events.list(calId, { iCalUID: id }).items.filter((x) => x.recurrence)[0]; if (!m) throw new Error('no master');
    const until = Utilities.formatDate(new Date(at.getTime() - 1000), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
    const rec = m.recurrence.map((r) => (/^RRULE:/.test(r) ? r.replace(/;(UNTIL|COUNT)=[^;]*/g, '') + ';UNTIL=' + until : r));
    Calendar.Events.patch({ recurrence: rec }, calId, m.id);
  } catch (e) {
    const end = new Date(at.getTime() + 3 * 365 * 864e5);
    c.getEvents(new Date(at.getTime() - 60000), end).filter((x) => x.getId() === id && x.getStartTime().getTime() >= at.getTime() - 60000).forEach((x) => x.deleteEvent());
  }
}

// 🎂 «Γενέθλια του/της Μαρία» → «Μαρία (32)» με τη φωτογραφία της επαφής (bt, bp). Ηλικία και φωτογραφία από τις Επαφές Google:
// στο script, Υπηρεσίες (＋) → «People API». Χωρίς αυτή, μόνο το όνομα.
const BDAY = /^(?:Γενέθλια(?: του\/της| του| της)?|Birthday(?: of)?|Happy birthday)[:\s]+(.+?)\s*$|^(.+?)['’]s birthday$/i;
const nkey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
function contacts() {
  const cache = CacheService.getScriptCache(); const hit = cache.get('bdays2'); if (hit) return { map: JSON.parse(hit), st: 'ok' };
  const map = {};
  if (typeof People === 'undefined') return { map, st: 'noapi' };
  try {
    let tok = '';
    do {
      const r = People.People.Connections.list('people/me', { personFields: 'names,birthdays,photos', pageSize: 1000, pageToken: tok || undefined });
      (r.connections || []).forEach((p) => {
        const b = (p.birthdays || []).map((x) => x.date).filter((d) => d && d.year)[0]; const ph = (p.photos || []).filter((x) => !x.default)[0];
        (p.names || []).forEach((n) => { [n.displayName, n.givenName && n.familyName ? n.givenName + ' ' + n.familyName : '', n.givenName].filter(Boolean).forEach((k) => {
          const key = nkey(k); if (!map[key] || (!map[key].y && b)) map[key] = { y: b ? b.year : 0, p: ph ? ph.url.replace(/=s\d+$/, '=s96') : '' };
        }); });
      });
      tok = r.nextPageToken || '';
    } while (tok);
  } catch (e) { return { map, st: /permission|scope|auth/i.test(String(e)) ? 'auth' : String(e.message || e).slice(0, 200) }; }   // δεν μπαίνει στην cache: ξαναδοκιμάζει
  try { cache.put('bdays2', JSON.stringify(map), 21600); } catch (_) { /* πολύ μεγάλο */ }
  return { map, st: 'ok' };
}
// Τρέξ' το μία φορά από τον editor (▷ Εκτέλεση): ζητάει την άδεια για τις Επαφές και γράφει στο αρχείο καταγραφής τι βρήκε.
function testContacts() {
  CacheService.getScriptCache().remove('bdays2');
  if (typeof People === 'undefined') { Logger.log('Λείπει το «People API»: Υπηρεσίες (＋) → People API → Προσθήκη.'); return; }
  const r = People.People.Connections.list('people/me', { personFields: 'names,birthdays', pageSize: 1000 });
  const all = r.connections || []; const yr = all.filter((p) => (p.birthdays || []).some((x) => x.date && x.date.year));
  Logger.log(`OK: ${all.length} επαφές, ${yr.length} με έτος γέννησης (μόνο αυτές δείχνουν ηλικία).`);
  const a = new Date(), b = new Date(a.getTime() + 60 * 864e5);
  CalendarApp.getAllCalendars().filter((c) => /γενέθλια|birthday|contacts/i.test(c.getName() + c.getId())).forEach((c) => c.getEvents(a, b).slice(0, 3).forEach((x) => {
    const ev = [{ ad: 1, s: x.getTitle(), a: Utilities.formatDate(x.getAllDayStartDate(), TZ, 'yyyy-MM-dd') }]; birthdays(ev); Logger.log(`«${x.getTitle()}» → ${ev[0].bt || '(δεν αναγνωρίστηκε)'}`);
  }));
}
function birthdays(ev) {
  const list = ev.filter((e) => e.ad && BDAY.test(e.s)); if (!list.length) return '';
  const { map, st } = contacts();
  list.forEach((e) => {
    const m = e.s.match(BDAY); const name = (m[1] || m[2] || '').trim(); const c = map[nkey(name)];
    const age = c && c.y ? Number(String(e.a).slice(0, 4)) - c.y : 0;
    e.bt = age > 0 && age < 130 ? `${name} (${age})` : name; if (c && c.p) e.bp = c.p;
  });
  return st;
}
