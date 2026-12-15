// Φύλακας εκκίνησης (απλό script, τρέχει πριν από την εφαρμογή): αν η εφαρμογή δεν ανοίξει, να μη μένει για πάντα στο «Φόρτωση…».
// Αιτίες: αρχείο που δεν κατέβηκε (αδύναμο Wi-Fi μόλις ξυπνάει το τάμπλετ) ή μισή ενημέρωση (καινούργια και παλιά αρχεία μαζί).
// Λύση: σβήνει τα αποθηκευμένα αρχεία της εφαρμογής (όχι τα δεδομένα σου) και ξαναφορτώνει — μία φορά μόνη της, μετά με κουμπί.
(function () {
  var KEY = 'bootFixAt', failed = false, shown = false;
  var up = function () { return !!window.__splinefyUp; };
  function fixed() { try { return Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000; } catch (_) { return false; } }
  function repair() {
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch (_) { /* */ }
    var done = function () { location.reload(); };
    var p = window.caches && navigator.onLine !== false ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
    p.then(done, done);   // χωρίς ίντερνετ μένουν τα αποθηκευμένα αρχεία (αλλιώς δεν θα άνοιγε καθόλου)
    setTimeout(done, 3000);
  }
  function show(msg) {
    if (up() || shown) return; shown = true;
    var a = document.getElementById('app'); if (!a) return;
    a.innerHTML = '<div style="text-align:center;margin-top:26vh;padding:0 24px;color:#6b7a86"><p>' + msg + '</p>' +
      '<button data-bootfix style="margin-top:14px;padding:12px 22px;border-radius:12px;border:0;background:#1f3a4d;color:#fff;font-size:16px;font-weight:700">⟳ Ξαναφόρτωση</button></div>';
    a.querySelector('[data-bootfix]').addEventListener('click', repair);
  }
  function fail() {
    if (up() || failed) return; failed = true;
    if (!fixed()) repair(); else show('Η εφαρμογή δεν άνοιξε (ίσως αδύναμο ίντερνετ).');
  }
  // αρχείο της εφαρμογής που δεν φόρτωσε / λάθος κατά το στήσιμο (π.χ. μισή ενημέρωση)
  window.addEventListener('error', function (e) {
    if (up()) return;
    var t = e.target;
    if (t && t.tagName === 'SCRIPT') return fail();
    if (e instanceof ErrorEvent && /SyntaxError|does not provide|import|module/i.test(String(e.message))) fail();
  }, true);
  window.__bootFail = fail;
  // ακόμη «Φόρτωση…» μετά από 10΄΄: μία φορά καθαρισμός μόνος του, μετά κουμπί
  setTimeout(function () { if (!up()) { if (!fixed()) repair(); else show('Αργεί να ανοίξει…'); } }, 10000);
})();
