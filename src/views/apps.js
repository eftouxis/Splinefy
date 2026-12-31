// #/apps — Εφαρμογές: the small apps in one place (Φάρμακα, Εργασίες, Αυτοκίνητα, Ταξίδια, παιδί, Υγεία του παιδιού, Εργασίες γραφείου)
import { PA, KID } from '../who.js';
import { esc } from '../util.js';
import * as store from '../store.js';
import * as C from '../chores.js';
import { hasOffice } from '../office.js';
import { healthBadge, healthTitle } from './health.js';
import { petTitle, petBadge } from './pet.js';
import * as SIT from '../sitter.js';
import { kidFace } from '../health.js';

const tile = (href, ic, t, s, badge = '', tone = '') => `<a class="card" href="${href}" style="display:block;margin:0;padding:16px;text-decoration:none;color:inherit;${tone ? `border-left:4px solid ${tone}` : ''}">
  <div style="font-size:30px;line-height:1">${ic}</div><div style="font-weight:700;font-size:17px;margin-top:10px">${t}</div>
  ${badge ? `<div class="small" style="margin-top:6px;font-weight:700;color:${tone}">${esc(badge)}</div>` : ''}</a>`;
export default {
  live: true,
  html() {
    const me = store.state.user;
    const due = C.dueNow(); const odue = due.filter((c) => c.office); const hdue = due.filter((c) => !c.office);
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      ${tile('#/cal', '📅', 'Ημερολόγιο', 'Google ημερολόγια')}
      ${tile('#/health', '🩺', esc(healthTitle()), 'Πυρετός, φάρμακα, επισκέψεις, εξετάσεις, εμβόλια', healthBadge(), healthBadge() ? '#e9a23b' : '')}
      ${tile('#/cards', '💳', 'Κάρτες: QR και barcode', 'QR και barcodes: δικές μας και κοινές')}
      ${tile('#/chores', '✅', 'Εργασίες', 'Καθαρισμοί, εμβόλια, ανανεώσεις', hdue.length ? `${hdue.length} ${hdue.length === 1 ? 'έληξε' : 'έληξαν'}` : '', hdue.length ? '#e05a4f' : '')}
      ${hasOffice() ? tile('#/office/tasks', '🗂️', 'Εργασίες γραφείου', 'Ό,τι επαναλαμβάνεται στο γραφείο', odue.length ? `${odue.length} ${odue.length === 1 ? 'έληξε' : 'έληξαν'}` : '', odue.length ? '#e05a4f' : '') : ''}
      ${tile('#/pet', '🐕', esc(petTitle()), 'Βιβλιάριο: εμβόλια, βάρος, περιστατικά', petBadge(), petBadge() ? '#e9a23b' : '')}
      ${tile('#/gym', '🏋️', 'Γυμναστική', 'Προπονήσεις, ρεκόρ, χρονόμετρο')}
      ${tile('#/wizard', '🧙', 'Wizard', 'Σκορ, οδηγίες, ιστορικό')}
      ${tile('#/phase10', '🔟', 'Phase 10', 'Σκορ, οδηγίες, ιστορικό')}
      ${tile('#/duel', '⚔️', '7 Wonders Duel', 'Οδηγίες, σκορ, ιστορικό')}
      ${tile('#/food', '🥗', 'Διατροφή', 'Πρόγραμμα εβδομάδας, βάρος')}
      ${me === PA ? tile('#/kid', kidFace(KID), `${KID} · κουμπαράς`, 'Τα λεφτά του') : ''}
      ${tile('#/sitter', '🧸', esc(SIT.conf()?.name || SIT.TITLE), 'Ώρες και πληρωμές', SIT.badge(), SIT.badge() ? 'var(--teal)' : '')}
      ${tile('#/books', '📚', 'Βιβλία', 'Διαβάζω, ακούω, θέλω — σημειώσεις')}
      ${tile('#/cars', '🚗', 'Οχήματα', 'Καύσιμα, χιλιόμετρα, service')}
      ${tile('#/trips', '✈️', 'Ταξίδια', 'Έξοδα ανά ταξίδι')}
      ${tile('#/bills', '🧾', 'Λογαριασμοί', 'Ρεύμα, νερό, κοινόχρηστα, θέρμανση')}
      ${tile('#/inv', '📈', 'Επενδύσεις', 'Επενδύσεις, αποταμίευση')}
      ${tile('#/recon', '🧮', 'Έλεγχος υπολοίπου', 'Συμφωνούν τα λεφτά σου;')}
      ${tile('#/goals', '🎯', 'Στόχοι', 'Ξεχρέωμα, αποταμίευση')}
    </div>`;
  },
};
