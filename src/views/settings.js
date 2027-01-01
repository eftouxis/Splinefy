import { PA, PB, KID, tou, ton } from '../who.js';
import { esc, today } from '../util.js';
import * as store from '../store.js';
import * as sync from '../sync.js';
import { CONFIG, VERSION, VDATE } from '../config.js';
import * as EX from '../export.js';
import { startBal, mySpace } from './list.js';
import { askFile } from './common.js';
import { eur, dFull, parseAmount } from '../util.js';
import * as BK from '../backup.js';
import * as GC from '../gcal.js';
import * as RM from '../remind.js';
import { isApp, clearPhone, appVersion } from '../native.js';
import { last as bgLast } from '../bg.js';
import * as idb from '../idb.js';
import { hasLessons } from '../lessons.js';
import { weatherSheet } from './weather.js';
import * as WX from '../weather.js';
import { sheet, gcalRun } from './lessons/ui.js';
let bkInfo = null;
/** when the phone last synced by itself, with the app closed */
function bgText() {
  if (appVersion() < 26) return 'Για να έρχονται νέα και με κλειστή εφαρμογή χρειάζεται η νέα έκδοση για Android: <a href="https://github.com/eftouxis/Splinefy/releases/latest/download/Splinefy.apk">Λήψη</a>';
  const how = `Συγχρονίζει και με κλειστή εφαρμογή, περίπου κάθε ${appVersion() < 28 ? '1 με 2 ώρες' : 'μία ώρα, όχι από τις 21:00 ως τις 09:00'}.`;
  const b = bgLast(); if (!b) return how;
  const t = new Date(b.at), at = `${t.toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })} ${t.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  return `${how} Τελευταία φορά: ${at}${b.ok ? '' : ' · ⚠ δεν ολοκληρώθηκε'}`;
}

let signed = null;

/** χαμένη / δανεική συσκευή: φεύγουν στοιχεία, κλειδιά, αντίγραφα, ειδοποιήσεις και widget· στο OneDrive δεν αλλάζει τίποτα */
async function wipeDevice() {
  await sync.signOut(); clearPhone(); await idb.wipe();
  try { localStorage.clear(); sessionStorage.clear(); } catch (_) { /* */ }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (_) { /* */ }
  location.replace(location.pathname);
}

// Excel με επιλογή: τι, από–έως, λέξη
function exportSheet(ui) {
  const parts = EX.PARTS.filter(([k]) => hasLessons() || !['stu', 'les', 'pay'].includes(k));
  sheet(`<div class="mid">⬇ Εξαγωγή σε Excel</div>
    <div class="list" style="margin:8px 0">${parts.map(([k, n]) => `<label class="item"><input type="checkbox" data-part="${k}" checked style="width:auto"><div class="grow t">${n}</div></label>`).join('')}</div>
    <div class="grid2"><label class="small muted">Από<input type="date" data-from></label><label class="small muted">Έως<input type="date" data-to></label></div>
    <input data-q placeholder="🔍" autocomplete="off" style="margin:8px 0">
    <button class="btn primary" data-go style="width:100%">⬇ Excel</button>`, (el, close) => {
    el.querySelector('[data-go]').addEventListener('click', async (e) => {
      const sel = new Set([...el.querySelectorAll('[data-part]:checked')].map((x) => x.dataset.part));
      if (!sel.size) { ui.toast('Διάλεξε τουλάχιστον ένα'); return; }
      e.target.disabled = true;
      try {
        const all = sel.size === parts.length && !el.querySelector('[data-from]').value && !el.querySelector('[data-to]').value && !el.querySelector('[data-q]').value.trim();
        const n = await EX.excel(all ? {} : { parts: sel, from: el.querySelector('[data-from]').value, to: el.querySelector('[data-to]').value, q: el.querySelector('[data-q]').value });
        if (n < 0) ui.toast('Δεν υπάρχει τίποτα με αυτές τις επιλογές'); else { ui.toast(`Excel με ${n.toLocaleString('el-GR')} γραμμές ✓`); close(); }
      } catch (err) { ui.toast('Σφάλμα: ' + err.message, 4000); }
      e.target.disabled = false;
    });
  });
}
// σημείο αναφοράς: από πότε μετράει το «Όλα» στα δικά μου και με πόσα ξεκίνησα
function sbalSheet(ui) {
  const sb = startBal() || { d: '', a: '' };
  sheet(`<div class="mid">🏁 Αρχικό υπόλοιπο</div>
    <div class="grid2" style="margin:10px 0"><label class="f"><span>Από</span><input type="date" data-d value="${esc(sb.d)}"></label><label class="f"><span>Ποσό €</span><input data-a inputmode="decimal" value="${esc(String(sb.a).replace('.', ','))}"></label></div>
    <button class="btn primary" data-ok style="width:100%">Αποθήκευση</button>
    ${startBal() ? '<button class="btn ghost red" data-clr style="width:100%;margin-top:8px">Χωρίς αρχικό υπόλοιπο</button>' : ''}
    <button class="btn ghost" data-no style="width:100%;margin-top:8px">Άκυρο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    el.querySelector('[data-ok]').onclick = async () => {
      const d = el.querySelector('[data-d]').value; const a = parseAmount(el.querySelector('[data-a]').value);
      if (!d || a == null) { ui.toast('Βάλε ημερομηνία και ποσό'); return; }
      await store.put(mySpace(), 'balstart', { type: 'pref', d, a }); close(); ui.render(); ui.toast('Αποθηκεύτηκε ✓');
    };
    el.querySelector('[data-clr]')?.addEventListener('click', async () => { await store.del(mySpace(), 'balstart', { quiet: true }); close(); ui.render(); });
  });
}
export default {
  html() {
    const S = store.state;
    const counts = store.visibleSpaces().map((sp) => {
      const d = S.data[sp.id]; const n = d ? [...d.recs.values()].filter((r) => !r._x && r.type === 'tx').length : 0;
      return { sp, n, base: d?.hasBase };
    });
    const theme = document.documentElement.dataset.theme || 'auto';
    return `<div class="list"><a class="item" href="#/rec" style="text-decoration:none;color:inherit"><div class="dot">↻</div><div class="grow t">Επαναλαμβανόμενα έσοδα / έξοδα</div><div class="muted">›</div></a>
      <a class="item" href="#/cats" style="text-decoration:none;color:inherit"><div class="dot">🏷️</div><div class="grow t">Κατηγορίες και «Είδος»</div><div class="muted">›</div></a>
      ${(() => { const sb = startBal(); return `<div class="item click" data-sbal><div class="dot">🏁</div><div class="grow t">Αρχικό υπόλοιπο <span class="small muted">${sb ? `${sb.d.split('-').reverse().join('/')} · ${eur(sb.a)}` : '— δεν έχει οριστεί'}</span></div><div class="muted">›</div></div>`; })()}
      <div class="item click" data-wxset><div class="dot">🌤️</div><div class="grow t">Καιρός <span class="small muted">${esc(WX.place()?.off ? '' : WX.spotName())}</span></div><div class="muted">›</div></div>
      <a class="item" href="#/trash" style="text-decoration:none;color:inherit"><div class="dot">🗑</div><div class="grow t">Πρόσφατα διαγραμμένα <span class="small muted">(30 μέρες)</span></div><div class="muted">›</div></a>
      <label class="item"><div class="dot">📥</div><div class="grow t">Εισαγωγή <span class="small muted">(αρχεία .json)</span></div><div class="muted">›</div><input type="file" accept=".json,application/json" multiple data-import hidden></label>
</div>
    <h2>Συγχρονισμός (OneDrive)</h2>
    <div class="card">
      ${CONFIG.devServer ? `<div class="note">Δοκιμαστική λειτουργία: συγχρονισμός με τοπικό φάκελο δοκιμών.</div>` :
        !CONFIG.clientId ? `<div class="note">Η σύνδεση με το OneDrive ενεργοποιείται μόλις μπει το Application ID της Microsoft.</div>` :
        `<div class="row"><div class="grow">${signed ? '✓ Συνδεδεμένο με λογαριασμό Microsoft' : 'Δεν έχεις συνδεθεί'}</div>
          ${signed ? `<button class="btn sm" data-signout>Αποσύνδεση</button>` : `<button class="btn sm primary" data-signin>Σύνδεση</button>`}</div>`}
      <div class="row" style="margin-top:10px"><div class="grow small muted">${esc(syncLine())}</div><button class="btn sm" data-syncnow>Συγχρονισμός τώρα</button></div>
      <button class="btn sm ghost" data-wipe style="width:auto;margin-top:8px;color:var(--red)">Διαγραφή όλων από αυτή τη συσκευή</button>
    </div>
    <h2>Χώροι (φάκελοι στο OneDrive)</h2>
    <div class="card">
      ${counts.map(({ sp, n, base }) => `<div style="margin-bottom:12px">
        <div class="row"><b class="grow">${esc(sp.name)}</b><span class="small muted right">${n.toLocaleString('el-GR')} κινήσεις${base ? '' : ' · χωρίς αρχικά δεδομένα'}</span></div>
        <div class="small muted">${sp.members.length > 1 ? 'Το βλέπουν: ' + sp.members.join(', ') : 'Μόνο: ' + sp.members[0] + ' (ιδιωτικός φάκελος)'}</div>
        <input data-folder="${sp.id}" value="${esc(sp.folder)}" style="margin-top:6px"></div>`).join('')}
      <button class="btn sm" data-savefolders>Αποθήκευση φακέλων</button>
    </div>
    <h2>Αντίγραφο ασφαλείας</h2>
    <div class="card"><div class="small muted" style="margin-bottom:8px">🛟 <b>Αυτόματα</b>: κάθε μέρα, μετά τον συγχρονισμό, μπαίνει ένα πλήρες αντίγραφο στο OneDrive (φάκελος «${BK.BK_FOLDER}» μέσα στον φάκελο κάθε χώρου) και τα 3 τελευταία μένουν και σε αυτή τη συσκευή. Κρατιούνται: κάθε μέρα για 2 εβδομάδες, ένα την εβδομάδα για 3 μήνες, ένα τον μήνα για πάντα.</div>
      <div class="small" style="margin-bottom:8px">${bkInfo ? store.visibleSpaces().map((sp) => `${esc(sp.name)}: ${bkInfo[sp.id] ? 'τελευταίο ' + bkInfo[sp.id].split('-').reverse().join('/') : '<span class="muted">όχι ακόμα (μετά τον επόμενο συγχρονισμό)</span>'}`).join('<br>') : '…'}</div>
      <button class="btn" style="width:100%;margin-bottom:8px" data-restore>↺ Επαναφορά από αντίγραφο…</button>
      <div class="small muted" style="margin-bottom:8px">Και χειροκίνητα, σε αρχείο:</div>
      <div class="grid2"><button class="btn" data-xlsx>⬇ Excel (επιλογή)</button><button class="btn" data-json>⬇ Πλήρες αντίγραφο</button></div></div>
    ${hasLessons() ? (() => { const g = GC.pref(); return `<h2>Google Calendar (μαθήματα)</h2>
    <div class="card"><div class="small muted" style="margin-bottom:8px">Διαβάζει (μόνο διαβάζει) τα ιδιαίτερα από το ημερολόγιό σου. Αλλαγές ώρας, ημέρας και διάρκειας περνάνε μόνες τους· για νέο μάθημα ή μάθημα που λείπει σε ρωτάει στα Μαθήματα.</div>
      <div class="row small" style="margin-bottom:10px"><span class="grow">${GC.viaScript() ? '✓ Αυτόματα σε κάθε άνοιγμα, μέσω του script' : GC.scriptIsOld() ? '⚠ Το script απαντά με την παλιά έκδοση — ξανά «Νέα έκδοση» στην ανάπτυξη· ως τότε με σύνδεση Google' : !RM.pref().url ? 'Με σύνδεση Google (λήγει σε ~1 ώρα) — βάλε τη διεύθυνση του script στις «Υπενθυμίσεις με email» παρακάτω για αυτόματο έλεγχο' : '⚠ Λείπει το «Κλειδί» στις «Υπενθυμίσεις με email» παρακάτω (στο script: εκτέλεση «showKey», έρχεται με email) — ως τότε με σύνδεση Google'}${GC.last.at ? `<br><span class="muted">τελευταίος έλεγχος ${new Date(GC.last.at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })} · ${GC.last.via === 'script' ? 'μέσω script' : 'μέσω Google'}</span>` : ''}</span><button class="btn sm" data-gcnow style="width:auto">🔄 Έλεγχος τώρα</button></div>
      ${GC.viaScript() ? '<details class="small" style="margin-bottom:8px"><summary class="muted" style="cursor:pointer">Σύνδεση Google (δεν χρειάζεται με το script) ▾</summary>' : ''}<label class="f"><span>Client ID</span><input name="gcid" value="${esc(g.client || '')}"></label>${GC.viaScript() ? '</details>' : ''}
      <label class="f"><span>Ημερολόγιο</span><input name="gcal" value="${esc(g.cal || 'Εργασία')}"></label>
      <label class="f"><span>Να κοιτάει από</span><input type="date" name="gfrom" value="${esc(g.from || today())}"></label>
      <button class="btn sm primary" data-gconnect>${g.client && g.from ? 'Αποθήκευση & δοκιμή' : 'Σύνδεση'}</button>${g.client && g.from ? ' <span class="small pos">✓ ενεργό</span>' : ''}</div>`; })() : ''}
    ${isApp && RM.available() ? (() => { const r = RM.pref(); const tg = (k, l) => `<label class="row" style="gap:10px;margin:6px 0"><input type="checkbox" data-appn="${k}" style="width:auto" ${r[k] === false ? '' : 'checked'}> ${l}</label>`; return `<h2>Ειδοποιήσεις κινητού</h2>
    <div class="card small">${tg('appMeds', '💊 Φάρμακα και ✅ Εργασίες με «🔔 Κινητό»')}${tg('appCars', '🔧 Οχήματα: μια εβδομάδα πριν λήξουν και τη μέρα, σημειώσεις για το συνεργείο στη μέρα τους (9:00)')}${tg('appKm', '🚲 «Γράψε τα km» όταν δεν έχεις γράψει εδώ και 2 εβδομάδες (19:00)')}${tg('appExp', `💶 Νέο έξοδο στο Κοινό από ${ton(S.user === PA ? PB : PA)}`)}${tg('appRef', '⏳ Επιστροφή χρημάτων που δεν ήρθε σε 14 μέρες (9:00)')}${tg('appCalx', '💶 Έξοδα από ημερολόγιο: στην ώρα του συμβάντος «ποιος πλήρωσε;»')}${hasLessons() ? tg('appPay', '💶 «Πλήρωσε;» μόλις τελειώσει το μάθημα (ή το τελευταίο του μήνα), με «Ναι» και «Άλλο ποσό»') : ''}
      ${typeof window.SplinefyApp?.pays === 'function' ? `<a class="row" href="#/pay" style="margin:10px 0 4px;color:var(--brand);text-decoration:none;font-weight:600"><span class="grow">💳 Έξοδα από το Πορτοφόλι Google</span>›</a>` : ''}
      <div class="muted" style="margin-top:6px">Πατώντας την ειδοποίηση ανοίγει το σωστό σημείο. Ποιο φάρμακο / ποια εργασία: στο καθένα, «Ειδοποίηση» → «🔔 Κινητό».</div>
      <div class="muted" style="margin-top:6px">${bgText()}</div></div>`; })() : ''}
    ${RM.available() ? (() => { const r = RM.pref(); return `<h2>Υπενθυμίσεις με email</h2>
    <div class="card"><div class="small muted" style="margin-bottom:8px">Οι ✅ Εργασίες (το πρωί που λήγουν), τα 💊 Φάρμακα (στην ώρα κάθε δόσης)${hasLessons() ? ' και οι σημειώσεις 📌 των μαθητών' : ''} σου έρχονται με email — ή, όπου διάλεξες «🔔 Στο κινητό», σαν ειδοποίηση από το Google Ημερολόγιο «Splinefy». Μέσα από το δικό σου Google (Apps Script) — φεύγουν μόνο το κείμενο και η μέρα, τίποτα οικονομικό.</div>
      <label class="f"><span>Διεύθυνση του script</span><input name="rmurl" value="${esc(r.url || '')}"></label>
      <label class="f"><span>Κλειδί</span><input name="rmkey" value="${esc(r.key || '')}" autocomplete="off"></label>
      <label class="f"><span>Email ${store.state.user === PA ? tou(PB) : tou(PA)}</span><input name="rmcc" type="email" value="${esc(r.cc || '')}"></label>
      <button class="btn sm primary" data-rmsave>Αποθήκευση & δοκιμή</button>${r.url ? ' <span class="small pos">✓ ενεργό</span> <button class="btn sm" data-rmoff>Σταμάτημα</button>' : ''}
      <button type="button" class="btn sm" data-rmcopy style="width:auto;margin-left:6px">📋 Κώδικας script</button></div>`; })() : ''}
    <h2>Σάρωση αποδείξεων (QR)</h2>
    <div class="card">${(() => { const q = store.records('pref').find((x) => x.id === 'qr') || {}; return `<div class="small muted" style="margin-bottom:8px">Με τον δικό σου Cloudflare Worker η σάρωση παίρνει τα στοιχεία από τη σελίδα της απόδειξης (QR). Χωρίς αυτόν διαβάζει τη φωτογραφία.</div>
      <label class="f"><span>Διεύθυνση Worker</span><input name="qrw" value="${esc(q.worker || '')}"></label>
      <label class="f"><span>Κλειδί</span><input name="qrk" value="${esc(q.key || '')}"></label>
      <button class="btn sm" data-qrsave>Αποθήκευση</button>${q.worker ? ' <span class="small pos">✓ ενεργό</span>' : ''}`; })()}</div>
    <h2>Εμφάνιση</h2>
    <div class="card"><div class="chips">${[['auto', 'Αυτόματο'], ['light', 'Φωτεινό'], ['dark', 'Σκούρο']].map(([v, l]) => `<button class="chip ${theme === v ? 'on' : ''}" data-theme="${v}">${l}</button>`).join('')}</div></div>
    <details class="small muted center" style="margin:16px 0 4px"><summary style="cursor:pointer">Σε αυτή τη συσκευή: ${esc(S.user || '—')} (αλλαγή)</summary>
      <div class="chips" style="justify-content:center;margin-top:6px">${[PA, PB].map((u) => `<button class="chip ${S.user === u ? 'on' : ''}" data-user="${u}">${u}</button>`).join('')}</div><a href="#/who" style="display:inline-block;margin-top:8px">✎ Ονόματα: ${PA} · ${PB}${KID === 'Παιδί' ? '' : ' · ' + KID}</a></details>
    <div class="small muted center" style="margin:4px 0 16px">Συσκευή ${esc(S.device)} · έκδοση ${VERSION} (${VDATE})</div>`;
  },
  mount(root, p, ui) {
    if (signed === null) sync.signedIn().then((s) => { signed = s; if (location.hash.startsWith('#/settings')) ui.render(); });
    if (!bkInfo || Date.now() - (bkInfo._at || 0) > 60000) Promise.all(store.visibleSpaces().map(async (sp) => [sp.id, await BK.lastBackup(sp.id)])).then((l) => { const n = { ...Object.fromEntries(l), _at: Date.now() }; const ch = JSON.stringify({ ...n, _at: 0 }) !== JSON.stringify({ ...(bkInfo || {}), _at: 0 }); bkInfo = n; if (ch && location.hash.startsWith('#/settings')) ui.render(); });
    root.querySelector('[data-restore]')?.addEventListener('click', () => restoreSheet(ui));
    root.querySelector('[data-gcnow]')?.addEventListener('click', async () => {
      const r = await gcalRun(ui, true);
      ui.toast(!r ? 'Ελέγχει ήδη…' : r.err ? 'Ημερολόγιο: ' + r.err : r.ask ? `${r.ask} ${r.ask === 1 ? 'μάθημα θέλει' : 'μαθήματα θέλουν'} απάντηση στα Μαθήματα` : r.auto ? `✓ Πέρασαν ${r.auto} ${r.auto === 1 ? 'αλλαγή' : 'αλλαγές'} από το ημερολόγιο` : '✓ Όλα ίδια με το ημερολόγιο', 5000);
    });
    root.querySelector('[data-gconnect]')?.addEventListener('click', async () => {
      const client = root.querySelector('[name=gcid]').value.trim(), cal = root.querySelector('[name=gcal]').value.trim() || 'Εργασία', from = root.querySelector('[name=gfrom]').value || today();
      if (!client) { ui.toast('Γράψε το Client ID'); return; }
      await GC.setPref({ client, cal, from });
      try {
        await GC.signIn('consent'); const cs = await GC.calendars();
        const ok = cs.some((c) => c.summary === cal || c.summary?.toLowerCase() === cal.toLowerCase());
        ui.toast(ok ? `✓ Συνδέθηκε — ημερολόγιο «${cal}»` : `Συνδέθηκε, αλλά δεν βρέθηκε το «${cal}». Υπάρχουν: ${cs.map((c) => c.summary).join(', ')}`, 6000);
      } catch (e) { ui.toast('Google: ' + e.message, 5000); }
      ui.render();
    });
    root.querySelector('[data-rmsave]')?.addEventListener('click', async () => {
      const url = root.querySelector('[name=rmurl]').value.trim();
      if (!RM.URLOK.test(url)) { ui.toast('Η διεύθυνση πρέπει να είναι του script και να τελειώνει σε /exec', 5000); return; }
      const cc = root.querySelector('[name=rmcc]').value.trim();
      if (cc && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cc)) { ui.toast('Το email δεν είναι σωστό'); return; }
      await RM.setPref({ url, cc: cc || null, key: root.querySelector('[name=rmkey]').value.trim() || null });
      try { await RM.test(url); ui.toast('✓ Στάλθηκε — κοίτα το email σου σε λίγο', 5000); } catch (e) { ui.toast('Δεν στάλθηκε: ' + e.message, 5000); }
      if (hasLessons() && GC.pref().from && GC.viaScript()) {          // και δοκιμή του ημερολογίου μέσω script
        const r = await gcalRun(ui); if (r) setTimeout(() => ui.toast(r.err ? 'Ημερολόγιο μέσω script: ' + r.err : '✓ Το ημερολόγιο διαβάζεται μέσω script — αυτόματα σε κάθε άνοιγμα', 6000), 2500);
      }
      ui.render();
    });
    root.querySelector('[data-rmcopy]')?.addEventListener('click', async () => {
      try { const txt = await (await fetch('tools/reminders-gas.js', { cache: 'no-store' })).text(); await navigator.clipboard.writeText(txt); ui.toast('✓ Αντιγράφηκε'); } catch (e) { ui.toast('Δεν αντιγράφηκε: ' + e.message, 5000); }
    });
    root.querySelector('[data-rmoff]')?.addEventListener('click', async () => { await RM.setPref({ url: null }); ui.toast('Σταμάτησαν τα email'); ui.render(); });
    root.querySelector('[data-qrsave]')?.addEventListener('click', async () => {
      const sp = store.state.spaces.find((s) => s.owner === store.state.user && s.members.length === 1)?.id || 'shared';
      await store.put(sp, 'qr', { type: 'pref', worker: root.querySelector('[name=qrw]').value.trim() || null, key: root.querySelector('[name=qrk]').value.trim() || null });
      ui.toast('Αποθηκεύτηκε ✓');
    });
    root.querySelectorAll('[data-user]').forEach((b) => b.addEventListener('click', async () => { await store.setUser(b.dataset.user); ui.render(); }));
    root.querySelector('[data-signin]')?.addEventListener('click', () => sync.signIn().catch((e) => ui.toast(e.message, 4000)));
    root.querySelector('[data-signout]')?.addEventListener('click', async () => { await sync.signOut(); signed = false; ui.render(); });
    root.querySelector('[data-wipe]')?.addEventListener('click', async () => {
      let n = 0; for (const sp of store.state.spaces) n += (await store.pendingOps(sp.id)).length;
      if (!(await ui.confirm(`Αποσύνδεση και διαγραφή όλων των στοιχείων, κλειδιών και αντιγράφων <b>από αυτή τη συσκευή</b>; Ό,τι έχει ανέβει στο OneDrive μένει εκεί.${n ? `\n<b>${n} αλλαγές δεν έχουν ανέβει ακόμα και θα χαθούν.</b>` : ''}`, 'Διαγραφή', true))) return;
      await wipeDevice();
    });
    root.querySelector('[data-syncnow]')?.addEventListener('click', () => ui.syncNow(true));
    root.querySelector('[data-savefolders]')?.addEventListener('click', async () => {
      const list = store.state.spaces.map((sp) => ({ ...sp, folder: root.querySelector(`[data-folder="${sp.id}"]`)?.value.trim() || sp.folder }));
      await store.setSpaces(list); ui.toast('Αποθηκεύτηκε ✓');
    });
    root.querySelector('[data-import]')?.addEventListener('change', async (e) => {
      for (const file of e.target.files) {
        try {
          const j = JSON.parse(await file.text());
          if (j.splinefy === 'pet' || j.splinefy === 'health') {      // booklet history (κατοικίδιο / Υγεία του παιδιού): same as «Εισαγωγή ιστορικού» inside the app
            const m = j.splinefy === 'pet' ? await import('../pet.js') : await import('../health.js');
            const n = await m.importFile(file, askFile(ui));
            ui.toast(`${j.splinefy === 'pet' ? '🐕 Κατοικίδιο' : '🩺 Υγεία'}: ${n} εγγραφές ✓`, 3500); continue;
          }
          if (j.mode === 'changes') {                    // corrections over several spaces
            const by = {};
            for (const c of j.changes) {
              const d = store.state.data[c.sp]; if (!d) continue;
              if (c.set?.type === 'pref' || d.recs.get(c.id)?.type === 'pref') continue;                       // ποτέ ρυθμίσεις / κλειδιά από αρχείο
              if (!d.recs.has(c.id) && (c.delete || !c.set?.type)) continue;      // new records need their type
              (by[c.sp] = by[c.sp] || []).push(c.delete ? { id: c.id, del: true } : { id: c.id, set: c.set });
            }
            let n = 0; for (const [sp, ch] of Object.entries(by)) n += await store.addFile(sp, ch, askFile(ui));
            ui.toast(`${j.what || file.name}: ${n} αλλαγές ✓`, 3500); continue;
          }
          if (!j.space || !j.records) throw new Error('άγνωστη μορφή');
          if (j.mode === 'merge') {                      // e.g. lessons from the Excel: added as normal changes (they sync)
            if (!store.state.data[j.space.id]?.hasBase) throw new Error('φέρε πρώτα τα βασικά δεδομένα αυτού του χώρου');
            const ch = j.records.filter((r) => r.type !== 'pref' && store.state.data[j.space.id].recs.get(r.id)?.type !== 'pref').map(({ id, ...set }) => ({ id, set }));
            const other = {};
            for (const l of j.links || []) {
              const sp = l.sp || j.space.id; const cur = store.state.data[sp]?.recs.get(l.id); if (!cur || cur.type === 'pref' || l.set?.type === 'pref') continue;
              if (sp === j.space.id) ch.push({ id: l.id, set: l.set }); else (other[sp] = other[sp] || []).push({ id: l.id, set: l.set });
            }
            const n = await store.addFile(j.space.id, ch, askFile(ui));
            for (const [sp, c2] of Object.entries(other)) await store.putMany(sp, c2, { quiet: true });
            ui.toast(`${j.what || file.name}: ${n} εγγραφές ✓`, 3000); continue;
          }
          // πλήρες αντίγραφο ενώ υπάρχουν ήδη δεδομένα: εδώ θα άλλαζε μόνο αυτή τη συσκευή, χωρίς να φτάσει στις άλλες
          if (store.state.data[j.space.id]?.recs.size) throw new Error('είναι πλήρες αντίγραφο. Άνοιξέ το από την «Επαναφορά από αντίγραφο»');
          if (!store.spaceById(j.space.id)) await store.setSpaces([...store.state.spaces, { ...j.space, folder: j.space.name, owner: j.space.members[0] }]);
          await store.importBase(j.space.id, BK.keepPrefs(j));
          ui.toast(`${file.name}: ${j.records.length.toLocaleString('el-GR')} εγγραφές ✓`);
        } catch (err) { ui.toast(`${file.name}: ${err.message}`, 4000); }
      }
      ui.render();
    });
    root.querySelector('[data-wxset]')?.addEventListener('click', () => weatherSheet(ui));
    root.querySelector('[data-sbal]')?.addEventListener('click', () => sbalSheet(ui));
    root.querySelector('[data-xlsx]')?.addEventListener('click', () => exportSheet(ui));
    root.querySelector('[data-json]')?.addEventListener('click', () => { const n = EX.json(); ui.toast(`Αντίγραφο ${n.toLocaleString('el-GR')} εγγραφών ✓`); });
    root.querySelectorAll('[data-appn]').forEach((b) => b.addEventListener('change', async () => { await RM.setPref({ [b.dataset.appn]: b.checked }); import('../native.js').then((N) => N.update()); }));
    root.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.theme;
      if (v === 'auto') { delete document.documentElement.dataset.theme; localStorage.removeItem('theme'); }
      else { document.documentElement.dataset.theme = v; localStorage.setItem('theme', v); }
      ui.render();
    }));
  },
};
function syncLine() {
  const s = window.__ui?.sync?.() || {};
  return s.err ? `Τελευταίο πρόβλημα: ${s.err}` : s.last ? `Τελευταίος συγχρονισμός: ${new Date(s.last).toLocaleString('el-GR', { hour12: false })}` : 'Δεν έχει γίνει ακόμα συγχρονισμός';
}

/** pick a backup (this device or OneDrive) → see what changes → restore (synced to every device) */
function restoreSheet(ui) {
  const sps = store.visibleSpaces();
  sheet(`<div class="mid">↺ Επαναφορά από αντίγραφο</div><div class="small muted">Διάλεξε χώρο και ημερομηνία. Πριν αλλάξει οτιδήποτε θα δεις τι θα αλλάξει. Η επαναφορά περνάει σε όλες τις συσκευές.</div>
    <div class="chips" style="margin:10px 0" data-sps>${sps.map((sp, i) => `<button class="chip ${i ? '' : 'on'}" data-sp="${esc(sp.id)}">${esc(sp.name)}</button>`).join('')}</div>
    <div data-bklist class="list" style="max-height:45vh;overflow:auto"><div class="item muted">…</div></div>
    <label class="small" style="display:block;margin:10px 2px">ή από αρχείο (Αντίγραφα/…json): <input type="file" accept=".json,application/json" data-bkfile></label>
    <button class="btn ghost" data-no>Κλείσιμο</button>`, (el, close) => {
    el.querySelector('[data-no]').onclick = close;
    let cur = sps[0]?.id;
    const ask = async (snap, label) => {
      let x; try { x = BK.diff(snap); } catch (e) { ui.toast(e.message, 4000); return; }
      if (!x.ch.length) { ui.toast('Ίδιο με τώρα — τίποτα να αλλάξει'); return; }
      const ok = await ui.confirm(`Επαναφορά «${esc(snap.space.name)}» στο αντίγραφο ${label};\n${x.add} θα ξαναμπούν · ${x.upd} θα αλλάξουν · ${x.del} θα σβηστούν (όσα μπήκαν μετά).`, 'Επαναφορά', true);
      if (!ok) return;
      await BK.restore(snap); close(); ui.toast('Έγινε η επαναφορά ✓ — συγχρονίζεται', 4000); ui.syncNow?.(true);
    };
    const load = async () => {
      el.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('on', b.dataset.sp === cur));
      const box = el.querySelector('[data-bklist]'); box.innerHTML = '<div class="item muted">…</div>';
      const sp = store.spaceById(cur); const loc = await BK.localBackups(cur);
      let drv = null; try { drv = await BK.driveBackups(sync.provider(), sp); } catch (e) { drv = { err: e.message }; }
      const fmt = (d) => d.split('-').reverse().join('/');
      box.innerHTML = loc.map((b, i) => `<div class="item" data-loc="${i}"><div class="dot">📱</div><div class="grow"><div class="t">${fmt(b.date)}</div><div class="s">σε αυτή τη συσκευή · ${b.n} εγγραφές</div></div><span class="muted">›</span></div>`).join('')
        + (drv.err ? `<div class="item muted small">OneDrive: ${esc(drv.err)}</div>` : drv.list.map((x) => `<div class="item" data-drv="${esc(x.name)}"><div class="dot">☁️</div><div class="grow"><div class="t">${fmt(x.name.slice(0, 10))}</div><div class="s">OneDrive · ${Math.round((x.size || 0) / 1024)} KB</div></div><span class="muted">›</span></div>`).join(''))
        || '<div class="item muted">Κανένα αντίγραφο ακόμα</div>';
      box.querySelectorAll('[data-loc]').forEach((b) => b.addEventListener('click', () => { const x = loc[Number(b.dataset.loc)]; ask(x.snap, fmt(x.date)); }));
      box.querySelectorAll('[data-drv]').forEach((b) => b.addEventListener('click', async () => { const snap = await sync.provider().get(drv.f, b.dataset.drv); if (snap) ask(snap, fmt(b.dataset.drv.slice(0, 10))); }));
    };
    el.querySelectorAll('[data-sp]').forEach((b) => b.addEventListener('click', () => { cur = b.dataset.sp; load(); }));
    el.querySelector('[data-bkfile]').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const snap = JSON.parse(await f.text()); if (snap.format !== 1 || !snap.records) throw new Error('δεν είναι αντίγραφο'); ask(BK.keepPrefs(snap), esc(f.name)); } catch (err) { ui.toast(err.message, 4000); }
    });
    load();
  });
}
