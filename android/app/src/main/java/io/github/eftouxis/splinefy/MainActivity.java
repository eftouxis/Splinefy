package io.github.eftouxis.splinefy;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.Arrays;

/** A thin shell: the live Splinefy site in a WebView, plus a bridge (window.SplinefyApp) for notifications, widget and files. */
public class MainActivity extends Activity {
    static final String SITE = "https://eftouxis.github.io/Splinefy/";
    private static final int REQ_FILE = 1, REQ_CAM = 2, REQ_NOTIF = 3, REQ_LOC = 4, REQ_PHONE = 5, REQ_CARD = 21, REQ_CARDPERM = 22;

    WebView web;
    /** the app is on the screen now (BgSync has nothing to do then) */
    static volatile boolean front;
    private static java.lang.ref.WeakReference<MainActivity> shown = new java.lang.ref.WeakReference<>(null);
    /** a payment came (PayListener): if the app is on the screen, its page takes it now. false = it is not */
    static boolean pays() {
        MainActivity m = shown.get();
        if (!front || m == null) return false;
        m.runOnUiThread(() -> m.web.evaluateJavascript("window.__pays&&window.__pays()", null));
        return true;
    }
    /** a page asked for by a widget / notification, until the page has taken it (the page may be reloading when it comes) */
    volatile String pendingHash;
    private ValueCallback<Uri[]> fileCb;
    private Uri photoUri;
    private PermissionRequest pendingPerm;
    private GeolocationPermissions.Callback pendingLoc;
    private String locOrigin;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        cancelNotif(getIntent());
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(this), "SplinefyApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (stays(u)) return false;
                openExternal(u);
                return true;
            }
            @Override
            public void onPageFinished(WebView v, String url) { if (url != null && url.startsWith("http")) applyHash(); }
            /** no internet: our own page instead of Android's «Η ιστοσελίδα δεν είναι διαθέσιμη» */
            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) showOffline();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent pick = p.createIntent();
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                Intent chooser = Intent.createChooser(pick, null);
                boolean images = Arrays.stream(p.getAcceptTypes()).anyMatch(a -> a.startsWith("image") || a.isEmpty());
                photoUri = null;
                if (images && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    try {
                        ContentValues cv = new ContentValues();
                        cv.put(MediaStore.Images.Media.DISPLAY_NAME, "Splinefy_" + System.currentTimeMillis() + ".jpg");
                        cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                        photoUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                    } catch (Exception ignored) { photoUri = null; }
                }
                // <input capture> (📷 Φωτογραφία): straight to the camera, no chooser
                if (photoUri != null && p.isCaptureEnabled()) {
                    try { startActivityForResult(new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photoUri), REQ_FILE); return true; } catch (ActivityNotFoundException ignored) { }
                }
                try { startActivityForResult(chooser, REQ_FILE); } catch (ActivityNotFoundException e) { fileCb = null; return false; }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest req) {
                if (!Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { req.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingPerm = req;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                }
            }

            /** weather «Εκεί που βρίσκομαι»: approximate location, only for our own site, asked the first time it is turned on */
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                Uri u = Uri.parse(origin);
                if (!"https".equals(u.getScheme()) || !"eftouxis.github.io".equals(u.getHost())) { cb.invoke(origin, false, false); return; }
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
                if (pendingLoc != null) pendingLoc.invoke(locOrigin, false, false);
                pendingLoc = cb; locOrigin = origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
            }
        });
        if (saved != null) {
            web.restoreState(saved);
            if ((getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0 && !hashOf(getIntent()).isEmpty()) pendingHash = hashOf(getIntent());
        } else web.loadUrl(SITE + hashOf(getIntent()));

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.CAMERA}, REQ_NOTIF);
        } else if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED && getPreferences(MODE_PRIVATE).getBoolean("askCam", true)) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("askCam", false).apply();
            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_NOTIF);
        }
        boolean night = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        bars(night ? 0xFF10161C : 0xFFF4F6F8, night);
        Notifier.reschedule(this);
        Updater.check(this);
        BgSync.plan(this);
    }

    /** status bar + Android's bottom bar in the page's background colour, with dark or light icons to match */
    void bars(int color, boolean dark) {
        runOnUiThread(() -> {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(color);
            if (Build.VERSION.SDK_INT >= 30) {
                int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : light, light);
            } else {
                int f = getWindow().getDecorView().getSystemUiVisibility();
                int light = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                getWindow().getDecorView().setSystemUiVisibility(dark ? f & ~light : f | light);
            }
        });
    }

    /** κουμπί ειδοποίησης («Ναι» / «Άλλο ποσό»): η ειδοποίηση κλείνει, αφού απαντήθηκε */
    private void cancelNotif(Intent i) {
        if (i == null || !i.hasExtra("cancel")) return;
        try { getSystemService(android.app.NotificationManager.class).cancel(i.getIntExtra("cancel", 0)); } catch (Exception ignored) { }
    }

    private static String hashOf(Intent i) {
        String h = i == null ? null : i.getStringExtra("hash");
        return h != null && h.startsWith("#") ? h : "";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        cancelNotif(intent);
        setIntent(intent);
        String h = hashOf(intent);
        if (!h.isEmpty()) { pendingHash = h; applyHash(); }
    }

    /** the page also asks for it (SplinefyApp.takeHash) when it becomes visible, so a reload or a late page does not lose it */
    void applyHash() {
        String h = pendingHash; if (h == null || web == null) return;
        web.evaluateJavascript("(function(h){if(location.hash!==h)location.hash=h;})(" + org.json.JSONObject.quote(h) + ")", null);
    }
    String takeHash() { String h = pendingHash; pendingHash = null; return h == null ? "" : h; }

    /** «Δεν υπάρχει σύνδεση» + «Ξανά» (back to the app, which opens from its saved files); goes back by itself when the internet returns */
    void showOffline() {
        boolean night = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        String bg = night ? "#10161C" : "#F4F6F8", fg = night ? "#E6EDF3" : "#1F2A33", mu = night ? "#9AA8B4" : "#6B7A86";
        String html = "<!DOCTYPE html><html lang=el><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
                + "<style>body{margin:0;font-family:sans-serif;background:" + bg + ";color:" + fg + ";text-align:center}"
                + "div{margin-top:28vh;padding:0 28px}h1{font-size:22px;margin:14px 0 8px}p{color:" + mu + ";font-size:15px;line-height:1.45}"
                + "a{display:inline-block;margin-top:18px;padding:13px 34px;border-radius:12px;background:#1f3a4d;color:#fff;font-size:17px;font-weight:700;text-decoration:none}</style></head>"
                + "<body><div><div style='font-size:54px;margin:0;padding:0'>📴</div><h1>Δεν υπάρχει σύνδεση</h1>"
                + "<p>Έλεγξε το Wi-Fi ή τα δεδομένα κινητής. Τα στοιχεία σου είναι αποθηκευμένα στο κινητό· με «Ξανά» ανοίγει η εφαρμογή με τα τελευταία συγχρονισμένα.</p>"
                + "<a href='" + SITE + "'>Ξανά</a></div>"
                + "<script>addEventListener('online',function(){location.href='" + SITE + "'})</script></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    /** the domain itself or a subdomain of it («login.live.com» yes, «evil-live.com» no) */
    private static boolean inside(String host, String domain) { return host.equals(domain) || host.endsWith("." + domain); }

    /** the app itself and the Microsoft sign-in (it comes back to the app) stay inside; other links open outside */
    static boolean stays(Uri u) {
        String host = u.getHost() == null ? "" : u.getHost();
        return "https".equals(u.getScheme()) && (host.equals("eftouxis.github.io") || inside(host, "microsoftonline.com") || inside(host, "microsoft.com")
                || inside(host, "live.com") || inside(host, "msauth.net") || inside(host, "msftauth.net"));
    }

    /** links that open outside: web, maps, phone, messages, mail. Nothing else (files, other apps' internal screens) */
    private static final java.util.Set<String> OUT = new java.util.HashSet<>(Arrays.asList("http", "https", "geo", "tel", "sms", "smsto", "mailto", "waze", "google.navigation", "market"));

    void openExternal(Uri u) {
        try {
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
            Intent i;
            if (scheme.equals("intent")) {                 // like Chrome: only screens that other apps open to web pages, never a named one
                i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
                i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            } else if (OUT.contains(scheme)) i = new Intent(Intent.ACTION_VIEW, u);
            else return;
            startActivity(i);
        } catch (Exception ignored) { }
    }

    /** the student's contact that the page asked for, while Android asks for the permission or shows the list */
    private org.json.JSONObject card;

    void contact(String json) {
        org.json.JSONObject q;
        try { q = new org.json.JSONObject(json); } catch (org.json.JSONException e) { return; }
        String at = web.getUrl();
        if (at == null || !at.startsWith(SITE)) return;          // only our own page may ask
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            if (q.optBoolean("quiet")) { cardErr(q, "denied"); return; }
            if (card != null) cardErr(card, "none");
            card = q; requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, REQ_CARDPERM); return;
        }
        if (q.optString("op").equals("pick")) {
            if (card != null && card != q) cardErr(card, "none");
            card = q;
            try { startActivityForResult(new Intent(Intent.ACTION_PICK, ContactsContract.Contacts.CONTENT_URI), REQ_CARD); }
            catch (Exception e) { card = null; cardErr(q, "none"); }
        } else cardRun(q, Uri.parse(q.optString("uri")));
    }

    private void cardRun(org.json.JSONObject q, Uri u) {
        new Thread(() -> {
            try { cardSend(q, q.optString("op").equals("find") ? ContactCard.find(this, q.getJSONArray("who")) : ContactCard.read(this, u)); }
            catch (Exception e) { cardErr(q, "none"); }
        }).start();
    }

    private void cardErr(org.json.JSONObject q, String err) {
        try { cardSend(q, new org.json.JSONObject().put("err", err)); } catch (org.json.JSONException ignored) { }
    }

    private void cardSend(org.json.JSONObject q, org.json.JSONObject res) {
        runOnUiThread(() -> {
            String at = web.getUrl();
            if (at == null || !at.startsWith(SITE)) return;
            web.evaluateJavascript("window.__card&&window.__card(" + q.optInt("id") + "," + org.json.JSONObject.quote(res.toString()) + ")", null);
        });
    }

    /** Android's contact picker (phone numbers). No permission to read the contacts: Android opens to us only the number that was tapped, with its name */
    void pickPhone() {
        try { startActivityForResult(new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), REQ_PHONE); }
        catch (Exception e) { sendPhone(null); }
    }

    private void sendPhone(Uri u) {
        String n = "", name = "";
        if (u != null) {
            try (Cursor c = getContentResolver().query(u, new String[]{ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    if (c.getString(0) != null) n = c.getString(0);
                    if (c.getString(1) != null) name = c.getString(1);
                }
            } catch (Exception ignored) { }
        }
        String at = web.getUrl();
        if (at == null || !at.startsWith(SITE)) return;          // only our own page gets it
        web.evaluateJavascript("window.__contact&&window.__contact(" + org.json.JSONObject.quote(n) + "," + org.json.JSONObject.quote(name) + ")", null);
    }

    /** until when the page's request for the keyboard counts: the window may not be in front yet when a widget opens the app */
    private long keysUntil;

    void showKeyboard() {
        keysUntil = android.os.SystemClock.uptimeMillis() + 3000;
        web.requestFocus();
        web.postDelayed(this::tryKeyboard, 80);          // the WebView needs a moment to tell Android about the field
    }

    private void tryKeyboard() {
        if (keysUntil == 0 || !hasWindowFocus()) return;                // onWindowFocusChanged comes back here
        if (android.os.SystemClock.uptimeMillis() > keysUntil) { keysUntil = 0; return; }
        android.view.inputmethod.InputMethodManager im = getSystemService(android.view.inputmethod.InputMethodManager.class);
        if (im.isActive(web) && im.showSoftInput(web, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT)) keysUntil = 0;
        else web.postDelayed(this::tryKeyboard, 120);
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has && keysUntil != 0) web.postDelayed(this::tryKeyboard, 80);
    }

    /** «Notification access»: straight to our own switch where Android has such a page, else the list of apps */
    void payAllow() {
        if (Build.VERSION.SDK_INT >= 30) try {
            startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, PayListener.me(this).flattenToString()));
            return;
        } catch (Exception ignored) { }
        try { startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } catch (Exception ignored) { }
    }

    void keepAwake(boolean on) {
        runOnUiThread(() -> {
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_CARD) {
            org.json.JSONObject q = card; card = null;
            if (q == null) return;
            if (res == RESULT_OK && data != null && data.getData() != null) cardRun(q, data.getData()); else cardErr(q, "none");
            return;
        }
        if (req == REQ_PHONE) { sendPhone(res == RESULT_OK && data != null ? data.getData() : null); return; }
        if (req != REQ_FILE || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                out = new Uri[data.getClipData().getItemCount()];
                for (int k = 0; k < out.length; k++) out[k] = data.getClipData().getItemAt(k).getUri();
            } else if (data != null && data.getData() != null) {
                out = new Uri[]{data.getData()};
            } else if (photoUri != null) {
                out = new Uri[]{photoUri};
            }
        }
        if (out == null && photoUri != null) { try { getContentResolver().delete(photoUri, null, null); } catch (Exception ignored) { } }
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == REQ_LOC && pendingLoc != null) {
            pendingLoc.invoke(locOrigin, res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED, false);
            pendingLoc = null;
        }
        if (req == REQ_CARDPERM && card != null) {
            org.json.JSONObject q = card; card = null;
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) contact(q.toString()); else cardErr(q, "denied");
        }
        if (req == REQ_CAM && pendingPerm != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) pendingPerm.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pendingPerm.deny();
            pendingPerm = null;
        }
    }

    @Override
    public void onBackPressed() {
        // the site handles its own back (open sheets, previous page); at the start page leave the app
        web.evaluateJavascript("(function(){var s=document.querySelector('.sheet-bg');if(s){s.click();return 1}if(location.hash&&location.hash!=='#/'&&location.hash!=='#'){history.back();return 1}return 0})()",
                v -> { if (!"1".equals(v)) moveTaskToBack(true); });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        front = true; shown = new java.lang.ref.WeakReference<>(this);
        web.onResume();
    }

    @Override
    protected void onPause() {
        front = false;
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }
}
