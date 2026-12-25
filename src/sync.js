// Sync: every device writes only its own files (ops/<device>-<time>.json) and reads everybody else's.
import * as store from './store.js';
import { CONFIG } from './config.js';
import { autoBackup } from './backup.js';

// ---------- Microsoft sign-in (OAuth 2.0 + PKCE, personal accounts) ----------
const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPES = 'offline_access User.Read Files.ReadWrite.All';
const redirect = () => location.origin + location.pathname;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pkce() {
  const v = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const c = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  return { v, c };
}
/** no internet (or Microsoft unreachable): the page stays where it is, with the saved data */
export const offline = () => navigator.onLine === false;
const netErr = () => Object.assign(new Error('Δεν υπάρχει σύνδεση στο ίντερνετ.'), { code: 'offline' });
export async function signIn(silent = false) {
  if (!CONFIG.clientId) throw new Error('Λείπει το Application ID (config.js).');
  if (offline()) throw netErr();        // αλλιώς ο browser πάει στη σελίδα της Microsoft και δείχνει «η ιστοσελίδα δεν είναι διαθέσιμη»
  const { v, c } = await pkce(); const st = b64url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem('pkce', JSON.stringify({ v, st, back: location.hash }));
  const q = new URLSearchParams({ client_id: CONFIG.clientId, response_type: 'code', redirect_uri: redirect(), scope: SCOPES,
    code_challenge: c, code_challenge_method: 'S256', state: st, response_mode: 'query' });
  if (silent) q.set('prompt', 'none');
  location.assign(`${AUTH}/authorize?${q}`);
}
async function tokenRequest(body) {
  const r = await fetch(`${AUTH}/token`, { signal: AbortSignal.timeout?.(20000), method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CONFIG.clientId, scope: SCOPES, ...body }) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error), { code: j.error });
  const tok = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
  await store.kv.set('token', tok); return tok;
}
/** called on start-up: finishes a sign-in redirect if there is one */
export async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.get('code') && !p.get('error')) return false;
  const saved = JSON.parse(sessionStorage.getItem('pkce') || '{}');
  history.replaceState(null, '', redirect() + (saved.back || ''));
  if (p.get('error')) { await store.kv.set('authError', p.get('error')); return false; }
  if (p.get('state') !== saved.st) return false;
  await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: redirect(), code_verifier: saved.v });
  await store.kv.set('authError', null); await forgetDirs();
  return true;
}
async function accessToken() {
  let tok = await store.kv.get('token');
  if (!tok) throw Object.assign(new Error('Δεν έχεις συνδεθεί στο OneDrive.'), { code: 'signin' });
  if (Date.now() < tok.exp) return tok.access;
  if (offline()) throw netErr();
  try { tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh }); return tok.access; }
  catch (e) {
    // μόνο αν απάντησε η Microsoft ότι η σύνδεση έληξε· χωρίς ίντερνετ (καμία απάντηση) δεν είναι λήξη, απλώς περιμένουμε
    if (typeof e.code !== 'string') throw netErr();      // και το όριο χρόνου έχει code, αλλά αριθμό
    throw Object.assign(new Error('Η σύνδεση έληξε.'), { code: 'signin' });
  }
}
export const signedIn = async () => !!(await store.kv.get('token'));
export async function signOut() { await store.kv.set('token', null); await forgetDirs(); await store.kv.set('dirsLast', null); }

// ---------- OneDrive (Microsoft Graph) provider ----------
const G = 'https://graph.microsoft.com/v1.0';
async function g(path, opt = {}) {
  const tok = await accessToken();
  const r = await fetch(path.startsWith('http') ? path : G + path, { signal: AbortSignal.timeout?.(60000), ...opt, headers: { Authorization: `Bearer ${tok}`, ...(opt.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`OneDrive ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
// remembered folder ids (path → {drive, item, at}); forgotten when a folder is gone and when the account changes
const DIR_MS = 12 * 36e5; let dirMem = null;
const dirs = async () => (dirMem ||= (await store.kv.get('dirs')) || {});
export async function forgetDirs() {
  const d = await dirs(); if (Object.keys(d).length) await store.kv.set('dirsLast', { ...((await store.kv.get('dirsLast')) || {}), ...d });
  dirMem = {}; await store.kv.set('dirs', null);
}
/** where a folder was the last time it was found, if it is still there (also after a rename, a move, or when a shared folder no longer shows by name) */
async function lastPlace(path) {
  const k = (await dirs())[path] || ((await store.kv.get('dirsLast')) || {})[path]; if (!k) return null;
  try { const r = await g(`/drives/${k.drive}/items/${k.item}?$select=id,folder,deleted`); const j = r && (await r.json()); return j && j.folder && !j.deleted ? { drive: k.drive, item: k.item } : null; }
  catch (e) { if (/^OneDrive (400|403|410):/.test(e.message)) return null; throw e; }       // άλλος λογαριασμός ή δεν υπάρχει πια
}
/** the folder is missing and must not be made again: a new empty one would split the data in two without anybody noticing */
const lost = (path) => Object.assign(new Error(`δεν βρέθηκε ο φάκελος «${path}» στο OneDrive. Μετονομάστηκε, μετακινήθηκε ή σβήστηκε; Αν είναι κοινός: OneDrive → Κοινόχρηστα → «Προσθήκη συντόμευσης στα Αρχεία μου». Οι αλλαγές σου περιμένουν σε αυτή τη συσκευή`), { code: 'lostfolder' });
/** an answer that must exist: 404 on a listing or an upload = the folder itself is gone */
async function must(r) { if (r) return r; await forgetDirs(); throw Object.assign(new Error('OneDrive: δεν βρέθηκε ο φάκελος'), { code: 'nofolder' }); }
export const OneDrive = {
  /** folder of a path; remembered for some hours, so a sync does not look up the same folders again and again */
  async folder(path, opt = {}) {
    const known = await dirs(); const hit = known[path];
    if (hit && Date.now() - hit.at < DIR_MS && hit.at <= Date.now()) return { drive: hit.drive, item: hit.item };
    const f = await OneDrive.find(path, opt);
    known[path] = { ...f, at: Date.now() }; await store.kv.set('dirs', known);
    return f;
  },
  /** resolve a folder path like «Β & Α/Εφαρμογή»; works for own folders and folders shared with you (added as shortcut) */
  /** top: the first folder of the path may be made (first use of a personal space). sub: the ones inside it may be made */
  async find(path, { top = false, sub = true } = {}) {
    const parts = path.split('/').filter(Boolean);
    let drive = null, item = null;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      let r = item ? await g(`/drives/${drive}/items/${item}:/${enc(name)}`) : await g(`/me/drive/root:/${enc(name)}`);
      let j = r && (await r.json());
      if (!j && i === 0) {   // shared with me (not added to My files)
        // Η Microsoft καταργεί αυτή τη λίστα (Νοέμβριος 2026): μπορεί να έρθει άδεια ή με λάθος. Τότε μετράει η τελευταία γνωστή θέση
        const r2 = await g('/me/drive/sharedWithMe').catch((e) => { if (/^OneDrive (4\d\d|501):/.test(e.message)) return null; throw e; });
        const hit = ((r2 && (await r2.json())?.value) || []).find((x) => x.name === name && x.remoteItem);
        if (hit) j = hit;
      }
      if (!j) {
        let was = null, n = parts.length; for (; n > i && !was; n--) was = await lastPlace(parts.slice(0, n).join('/'));      // αυτός ή ο κοντινότερος γνωστός πάνω από αυτόν
        if (was) { drive = was.drive; item = was.item; i = n; continue; }                                                       // n = η θέση του τελευταίου που βρέθηκε
        if (!(i === 0 ? top : sub)) throw lost(parts.slice(0, i + 1).join('/'));
        const parentUrl = item ? `/drives/${drive}/items/${item}/children` : '/me/drive/root/children';
        j = await (await g(parentUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) })).json();
      }
      if (j.remoteItem) { drive = j.remoteItem.parentReference.driveId; item = j.remoteItem.id; }
      else { drive = j.parentReference.driveId; item = j.id; }
    }
    return { drive, item };
  },
  async list(f) {
    let url = `/drives/${f.drive}/items/${f.item}/children?$select=name,id,size&$top=500`, out = [];
    while (url) { const j = await (await must(await g(url))).json(); out = out.concat(j.value); url = j['@odata.nextLink']; }
    return out;
  },
  async get(f, name) { const r = await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/content`); return r ? r.json() : null; },
  async del(f, name) { await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}`, { method: 'DELETE' }); },
  async put(f, name, data) {
    const body = JSON.stringify(data);
    if (body.length < 3.5e6) {
      await must(await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }));
      return;
    }
    const s = await (await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/createUploadSession`, { method: 'POST' })).json();
    const bytes = new TextEncoder().encode(body); const CH = 3276800;
    for (let o = 0; o < bytes.length; o += CH) {
      const part = bytes.slice(o, o + CH);
      const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${o}-${o + part.length - 1}/${bytes.length}` }, body: part });
      if (!r.ok) throw new Error(`OneDrive ${r.status}`);        // αλλιώς θα φαινόταν «ανέβηκε» χωρίς να έχει ανέβει
    }
  },
  /** a binary file (PDF, photo) as a Blob, or null if it is not there */
  async getBin(f, name) { const r = await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/content`); return r ? r.blob() : null; },
  /** upload a binary file (Blob / File) */
  async putBin(f, name, blob) {
    if (blob.size < 3.5e6) { await must(await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/content`, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob })); return; }
    const s = await (await g(`/drives/${f.drive}/items/${f.item}:/${enc(name)}:/createUploadSession`, { method: 'POST' })).json(); const CH = 3276800;
    for (let o = 0; o < blob.size; o += CH) {
      const part = blob.slice(o, Math.min(o + CH, blob.size));
      const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${o}-${o + part.size - 1}/${blob.size}` }, body: part });
      if (!r.ok) throw new Error(`OneDrive ${r.status}`);
    }
  },
};

// ---------- development provider (local test server) ----------
export const DevServer = (base) => ({
  async folder(path) { return { path }; },
  async list(f) { return (await (await fetch(`${base}/list?p=${encodeURIComponent(f.path)}`)).json()); },
  async get(f, name) { const r = await fetch(`${base}/get?p=${encodeURIComponent(f.path + '/' + name)}`); return r.ok ? r.json() : null; },
  async put(f, name, data) { await fetch(`${base}/put?p=${encodeURIComponent(f.path + '/' + name)}`, { method: 'POST', body: JSON.stringify(data) }); },
  async getBin(f, name) { const r = await fetch(`${base}/get?p=${encodeURIComponent(f.path + '/' + name)}`); return r.ok ? r.blob() : null; },
  async putBin(f, name, blob) { await fetch(`${base}/put?p=${encodeURIComponent(f.path + '/' + name)}`, { method: 'POST', body: blob }); },
});

/** a file name not used in that folder yet («… (2).jpg»): a second document with the same date and title must not replace the first */
export async function freeName(P, f, name) {
  const used = new Set((await P.list(f)).map((x) => x.name.normalize('NFC').toLowerCase())), [, a, ext] = name.match(/^(.*?)(\.\w+)?$/); let n = name;
  for (let k = 2; used.has(n.normalize('NFC').toLowerCase()); k++) n = `${a} (${k})${ext || ''}`;
  return n;
}

// ---------- the sync itself ----------
const REREAD_DAYS = 30;
/** when an operations file was uploaded: «<device>-<time in base 36>.json» */
const fileTime = (name) => parseInt(name.replace(/\.json$/, '').split('-').pop(), 36) || 0;
let running = null;
const held = new Map();       // downloaded but not applied yet, because a form was open: «<space>/<file>» → its content
export function provider() { return CONFIG.devServer ? DevServer(CONFIG.devServer) : OneDrive; }

/** opts.ready: waits for a quiet moment; false = a form is open, so what came stays aside until it closes (res.held).
 *  Otherwise the form would be saved with the old values and undo what the other device changed. opts.draw(fn): fn puts the news in memory and redraws */
export async function syncAll(onStatus = () => {}, { ready = async () => true, draw = (fn) => fn() } = {}) {
  if (running) return running;
  running = (async () => {
    const P = provider(); const res = { up: 0, down: 0, errors: [] }; const news = [];
    if (!CONFIG.devServer && offline()) { res.offline = true; onStatus(''); return res; }   // χωρίς ίντερνετ: τίποτα, οι αλλαγές σου περιμένουν εδώ
    const again = new Set();
    const todo = [...store.visibleSpaces()];
    for (const sp of todo) {
      try {
        onStatus(`Συγχρονισμός: ${sp.name}…`);
        // μόνο την πρώτη φορά φτιάχνονται φάκελοι (ο κοινός ποτέ: τον φτιάχνει και τον μοιράζεται ένας από τους δύο στο OneDrive)
        const had = !!((await store.kv.get(`seen:${sp.id}`)) || []).length;
        const root = await P.folder(sp.folder, { top: !had && sp.members.length === 1, sub: !had }), opsF = await P.folder(sp.folder + '/ops', { sub: !had });
        // base snapshot
        if (!store.hasBase(sp.id)) {
          const b = await P.get(root, 'base.json'); if (b) await store.importBase(sp.id, b);
        } else if (!(await store.kv.get(`baseUp:${sp.id}`))) {
          const files = await P.list(root);
          if (!files.some((x) => x.name === 'base.json')) await P.put(root, 'base.json', await store.getBase(sp.id));
          await store.kv.set(`baseUp:${sp.id}`, true);
        }
        const seen = new Set((await store.kv.get(`seen:${sp.id}`)) || []);
        // upload my pending changes
        const pend = await store.pendingOps(sp.id);
        if (pend.length) {
          const name = `${store.state.device}-${Date.now().toString(36)}.json`;
          await P.put(opsF, name, { device: store.state.device, user: store.state.user, ops: pend.map(({ i, r, s, x, u, ux, p, q, f }) => ({ i, r, s, x, u, ...(ux ? { ux } : {}), ...(p ? { p } : {}), ...(q ? { q } : {}), ...(f ? { f } : {}) })) });
          await store.markSynced(pend, name); seen.add(name); res.up += pend.length;
        }
        // download what this device has not read yet
        // όλα τα αρχεία πρώτα, μετά μία εφαρμογή: η οθόνη δεν δείχνει ενδιάμεσες καταστάσεις (εμφανίζεται-εξαφανίζεται)
        const all = (await P.list(opsF)).filter((x) => x.name.endsWith('.json'));
        // once: read again the files of the last days, also our own, so that changes lost on this device before 3.051 come back (reading twice changes nothing)
        const reread = !(await store.kv.get(`reread:${sp.id}`));
        if (reread) for (const x of all) { if (Date.now() - fileTime(x.name) < REREAD_DAYS * 864e5) seen.delete(x.name); else if (x.name.startsWith(store.state.device + '-')) seen.add(x.name); }
        const files = all.filter((x) => !seen.has(x.name));
        // 8 at a time (the first sync of a new device has hundreds of files); order kept for applying
        const res2 = new Array(files.length); let next = 0, done = 0;
        const worker = async () => { while (next < files.length) { const k = next++; const hk = `${sp.id}/${files[k].name}`; res2[k] = held.get(hk) ?? await P.get(opsF, files[k].name).catch(() => undefined); if (res2[k] != null) held.set(hk, res2[k]); done++; if (files.length > 20 && done % 10 === 0) onStatus(`Συγχρονισμός: ${sp.name} ${done}/${files.length}…`); } };
        await Promise.all(Array.from({ length: Math.min(8, files.length) }, worker));
        const got = [];
        files.forEach((fl, k) => { const j = res2[k]; if (j == null) return; if (j && j.ops) got.push(...j.ops); seen.add(fl.name); });   // failed (timeout) or listed but not readable yet (404 right after the upload): again next time
        news.push({ sp, got, seen, reread, files });
      } catch (e) {
        if (e.code === 'nofolder' && !again.has(sp.id)) { again.add(sp.id); todo.push(sp); continue; }   // ο φάκελος άλλαξε: μία φορά ακόμα, με νέα αναζήτηση
        if (e.code === 'offline' || (e.name === 'TypeError' && /fetch|network|load failed/i.test(e.message)) || e.name === 'TimeoutError' || e.name === 'AbortError') { res.offline = true; break; }   // το δίκτυο έπεσε στη μέση: ξανά όταν επανέλθει
        res.errors.push(`${sp.name}: ${e.message}`); if (e.code === 'signin') { res.signin = true; break; }
      }
    }
    // ό,τι ήρθε από όλους τους χώρους μπαίνει μαζί, με μία ανανέωση της οθόνης
    const some = news.some((n) => n.got.length);
    if (some && !(await ready())) res.held = true;
    else {
      let saved = [];
      if (some) draw(() => { saved = news.map((n) => (n.got.length ? store.applyRemote(n.sp.id, n.got, true) : null)); store.flush(); });
      for (const [k, n] of news.entries()) {
        try {
          await saved[k]; res.down += n.got.length;
          await store.kv.set(`seen:${n.sp.id}`, [...n.seen]); if (n.reread) await store.kv.set(`reread:${n.sp.id}`, 1);      // «διαβάστηκε» μόνο αφού γραφτεί στη συσκευή
          for (const x of n.files) held.delete(`${n.sp.id}/${x.name}`);
          if (!res.offline) await autoBackup(P, n.sp).catch((e) => console.warn('backup', e));
        } catch (e) { res.errors.push(`${n.sp.name}: ${e.message}`); }
      }
    }
    if (!res.offline && !res.held) await store.kv.set('lastSync', Date.now());
    try { await store.compact(); } catch (e) { console.warn('compact', e); }      // το ιστορικό της συσκευής μένει μικρό: γρήγορο άνοιγμα
    onStatus(''); return res;
  })();
  try { return await running; } finally { running = null; }
}
