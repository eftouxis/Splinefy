// Συγχρονισμός στο παρασκήνιο (apk 26+, BgSync.java): το κινητό ανοίγει κάθε λίγες ώρες αυτή τη σελίδα χωρίς να φαίνεται.
// Καμία οθόνη: μόνο συγχρονισμός, ειδοποιήσεις και widgets, και μετά η σελίδα κλείνει.
import * as store from './store.js';
import * as sync from './sync.js';
import * as native from './native.js';
import * as W from './who.js';

const KEY = 'splinefy.bg', TRIED = 'bgSignIn';
/** the last check in the background: {at, ok}, or null (Ρυθμίσεις) */
export const last = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; } };
const note = (ok) => { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ok })); } catch (_) { /* */ } };

export async function run() {
  window.__splinefyUp = true;                      // ο φύλακας εκκίνησης (boot.js) δεν έχει δουλειά εδώ
  try {
    if (!W.ready) return;
    await sync.handleRedirect().catch(() => false);
    await store.init();
    if (!store.state.user) return;
    await import('./gwallet.js').then((g) => g.run(true)).catch((e) => console.warn('pays', e));      // 💳 πληρωμή με το κινητό: πρώτα αυτή, και χωρίς ίντερνετ
    if (!(await sync.signedIn())) return;
    const r = await sync.syncAll();
    // Η Microsoft κρατάει τη σύνδεση μιας σελίδας 24 ώρες: ανανεώνεται μόνη της, χωρίς κωδικό. Μία προσπάθεια σε κάθε έλεγχο
    if (r.signin && !sessionStorage.getItem(TRIED)) { sessionStorage.setItem(TRIED, '1'); await sync.signIn(true); await new Promise(() => {}); }      // η σελίδα φεύγει και ξαναέρχεται εδώ
    if (!r.offline) note(!r.errors.length);
    await import('./sitcal.js').then((c) => c.bg()).catch(() => {});      // 🧸 φύλαξη: ο χρόνος από το κοινό ημερολόγιο, και οι ώρες που έκλεισε ο άλλος προς αυτό
    await native.updateNow();
  } catch (e) { console.warn('bg', e); note(false); } finally { native.bgDone(); }
}
