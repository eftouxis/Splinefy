// Πρώτη χρήση (και Ρυθμίσεις → Ονόματα): ποιοι είναι στο σπίτι και ποιανού είναι αυτή η συσκευή
import * as store from '../store.js';
import * as W from '../who.js';
import * as sync from '../sync.js';
import { esc } from '../util.js';

let known = {};
/** ό,τι βρέθηκε στα δεδομένα της συσκευής, για να είναι ήδη γραμμένο στη φόρμα */
export const prefill = (n) => { known = n || {}; };
const cap = (s) => { const v = s.trim().normalize('NFC'); return v.charAt(0).toUpperCase() + v.slice(1); };

export default {
  html() {
    const v = W.ready ? { a: W.PA, b: W.PB, k: W.KID === 'Παιδί' ? '' : W.KID, user: store.state.user } : known;
    const f = (n, l, x, h) => `<label class="f" style="text-align:left"><span>${l}</span><input name="${n}" value="${esc(x || '')}" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="${h}"></label>`;
    return `<div style="max-width:420px;margin:32px auto;text-align:center">
      <div style="font-size:54px">💶</div><h1 style="font-size:26px">Splinefy</h1>
      <p class="muted">Γράψε τα ονόματα, με τόνους και ακριβώς όπως στις άλλες συσκευές. Μένουν μόνο εδώ και στα δικά σου δεδομένα.</p>
      <div class="card">${f('a', 'Όποιος έχει τα Μαθήματα', v.a, 'μικρό όνομα')}${f('b', 'Όποιος έχει το Γραφείο', v.b, 'μικρό όνομα')}${f('k', 'Παιδί (προαιρετικά)', v.k, 'μικρό όνομα')}
        <div class="small muted" data-folder style="text-align:left"></div></div>
      <p class="muted">Ποιος χρησιμοποιεί αυτή τη συσκευή;</p>
      <div class="grid2"><button class="btn primary" data-u="a" style="padding:18px"></button><button class="btn primary" data-u="b" style="padding:18px"></button></div>
      ${W.ready ? '<button class="btn ghost" data-back style="margin-top:10px">Άκυρο</button>' : ''}
      <p class="small muted" style="margin-top:22px">Ο καθένας βλέπει τα κοινά και μόνο τα δικά του προσωπικά.</p></div>`;
  },
  mount(root, p, ui) {
    const q = (n) => cap(root.querySelector(`[name=${n}]`).value);
    const show = () => {
      root.querySelector('[data-u=a]').textContent = q('a') || '—'; root.querySelector('[data-u=b]').textContent = q('b') || '—';
      root.querySelector('[data-folder]').textContent = q('a') && q('b') ? `Κοινός φάκελος στο OneDrive: «${q('b')} & ${q('a')}/Εφαρμογή»` : '';
    };
    root.querySelectorAll('input').forEach((i) => i.addEventListener('input', show)); show();
    root.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', async () => {
      const n = { a: q('a'), b: q('b'), k: q('k') };
      if (![n.a, n.b, ...(n.k ? [n.k] : [])].every(W.okName)) { ui.toast('Κάθε όνομα: μία λέξη, μόνο γράμματα', 4000); return; }
      const same = W.ready && n.a === W.PA && n.b === W.PB && (n.k || 'Παιδί') === W.KID;
      if (W.ready && !same) {
        if (!(await ui.confirm('Αλλαγή ονομάτων; Οι κινήσεις και οι φάκελοι που υπάρχουν γράφουν τα παλιά ονόματα και δεν αλλάζουν. Κάν\' το μόνο για να διορθώσεις ένα λάθος.', 'Αλλαγή'))) return;
        await store.kv.set('spaces', null); await sync.forgetDirs();
      }
      if (!same && !(await W.save(n))) { ui.toast('Τα ονόματα πρέπει να είναι διαφορετικά μεταξύ τους (ή ο browser δεν επιτρέπει αποθήκευση)', 5000); return; }
      await store.setUser(n[b.dataset.u]);
      if (same) { ui.go('#/settings'); return; }
      history.replaceState(null, '', '#/settings'); location.reload();       // τα ονόματα διαβάζονται μία φορά, στο άνοιγμα
    }));
  },
};
