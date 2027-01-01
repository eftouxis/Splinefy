// Offline + γρήγορο άνοιγμα: η εφαρμογή ανοίγει από τα αποθηκευμένα αρχεία της τρέχουσας έκδοσης.
const CACHE = 'oikonomika-v416';
const FILES = ['./', 'index.html', 'src/boot.js', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'src/main.js', 'src/keys.js', 'src/done.js', 'src/native.js', 'src/bg.js', 'src/txnews.js', 'src/util.js', 'src/who.js', 'src/hlc.js', 'src/idb.js', 'src/store.js', 'src/ledger.js', 'src/recops.js', 'src/remind.js', 'src/chores.js', 'src/views/chores.js', 'src/meds.js', 'src/views/meds.js', 'src/views/apps.js', 'src/gym.js', 'src/views/gym.js', 'src/wizard.js', 'src/views/wizard.js', 'src/phase10.js', 'src/views/phase10.js', 'src/duel.js', 'src/views/duel.js', 'src/views/duelart.js', 'src/sitter.js', 'src/sitcal.js', 'src/views/sitter.js', 'src/views/w531.js', 'src/w531.js', 'src/views/run.js', 'src/run.js', 'src/barcode.js', 'src/codeimg.js', 'src/books.js', 'src/views/books.js', 'src/food.js', 'src/views/food.js', 'src/datefix.js', 'src/season.js', 'src/namedays.js', 'src/cards.js', 'src/views/cards.js', 'src/sync.js', 'src/config.js',
  'src/refund.js', 'src/views/refund.js', 'src/gwallet.js', 'src/views/pay.js', 'src/views/common.js', 'src/views/home.js', 'src/weather.js', 'src/views/weather.js', 'src/views/paydue.js', 'src/views/form.js', 'src/views/list.js', 'src/views/settings.js', 'src/views/welcome.js',
  'src/lessons.js', 'src/views/lessons/index.js', 'src/views/lessons/ui.js', 'src/views/lessons/student.js', 'src/views/lessons/press.js', 'src/views/lessons/more.js', 'src/contacts.js', 'src/views/lessons/contact.js', 'src/views/rec.js', 'src/views/cats.js', 'src/stats.js', 'src/views/stats.js', 'src/cars.js', 'src/views/cars.js', 'src/carphotos.js', 'src/views/carphotos.js', 'src/xlsx.js', 'src/export.js', 'src/people.js', 'src/views/people.js', 'src/views/othui.js', 'src/views/calc.js', 'src/trips.js', 'src/views/trips.js', 'src/views/bills.js', 'src/views/invest.js', 'src/views/recon.js', 'src/recon.js', 'src/views/kid.js', 'src/health.js', 'src/views/health.js', 'src/views/photoedit.js', 'src/pet.js', 'src/views/pet.js', 'src/views/freq.js', 'src/plan.js', 'src/views/goals.js', 'src/views/trash.js', 'src/trash.js', 'src/views/balances.js', 'src/views/debts.js', 'src/views/couple.js', 'src/tidy.js', 'src/office.js', 'src/views/office/index.js', 'src/views/office/entry.js', 'src/views/odebt.js', 'src/backup.js', 'src/scan.js', 'src/gcal.js', 'src/lesplan.js', 'src/calendar.js', 'src/views/cal.js', 'src/calexp.js', 'src/views/calexp.js', 'src/dups.js', 'src/cash.js', 'img/euro/n5.jpg', 'img/euro/n10.jpg', 'img/euro/n20.jpg', 'img/euro/n50.jpg', 'img/euro/n100.jpg', 'img/euro/n200.jpg', 'img/euro/n500.jpg', 'img/euro/c200.png', 'img/euro/c100.png', 'img/euro/c50.png', 'img/euro/c20.png', 'img/euro/c10.png', 'img/euro/c5.png', 'img/euro/c2.png', 'img/euro/c1.png'];
// Αρχεία της εφαρμογής: πρώτα από τα αποθηκευμένα (ανοίγει αμέσως, και από widget), όλα από την ίδια έκδοση.
// Νέα έκδοση = άλλο CACHE: ο browser βλέπει ότι άλλαξε αυτό το αρχείο, κατεβάζει όλη τη νέα έκδοση στο παρασκήνιο
// και η σελίδα ξαναφορτώνει όταν φύγεις από την εφαρμογή (main.js, controllerchange). ΠΑΝΤΑ αλλαγή CACHE σε κάθε έκδοση.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => fetch(new Request(f, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(f); return c.put(f, r); })))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== LIBS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// lib/: οι βιβλιοθήκες σάρωσης (μεγάλες, με την έκδοση στο όνομα του φακέλου): κατεβαίνουν στην πρώτη χρήση και μένουν και στις επόμενες εκδόσεις
const LIBS = 'splinefy-lib';
const fromLib = (req) => caches.open(LIBS).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
const fromNet = (req) => fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return r; });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;     // Graph / login go straight to the network
  if (u.pathname.includes('/lib/')) { e.respondWith(fromLib(e.request)); return; }
  if (u.search && !e.request.mode.startsWith('nav')) { e.respondWith(fromNet(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))); return; }
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fromNet(e.request)));
});
