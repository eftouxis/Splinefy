package io.github.eftouxis.splinefy;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Every hour of the day (not at night), with the app closed: the same site in a WebView that is never shown. The page only syncs, sends the notifications and the
 *  widgets (src/bg.js) and says done(). It is a page and not Java code because the sign-in to OneDrive belongs to the page: Microsoft lets it
 *  last 24 hours and renews it only by a visit to its own page, with the cookies that this WebView shares with the app. */
public class BgSync extends JobService {
    private static final int JOB = 7, NOW = 8;
    private static final long EVERY = 3600_000L, LIMIT = 3 * 60_000L;

    private static final int NIGHT = 21, MORNING = 9;       // from 21:00 to 09:00 nothing runs; the first one in the morning brings what came meanwhile

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private JobParameters job;

    /** plan it once; it survives a restart and an update of the app */
    static void plan(Context c) {
        try {
            JobScheduler js = c.getSystemService(JobScheduler.class);
            JobInfo old = js.getPendingJob(JOB);
            if (old != null && old.getIntervalMillis() == EVERY) return;      // another interval = planned by an older apk
            js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, BgSync.class))
                    .setPeriodic(EVERY).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        } catch (Exception ignored) { }
    }

    /** once, right away and at any hour: a payment has to go in (PayListener) */
    static void now(Context c) {
        try {
            JobInfo.Builder b = new JobInfo.Builder(NOW, new ComponentName(c, BgSync.class));
            if (android.os.Build.VERSION.SDK_INT >= 31) b.setExpedited(true); else b.setOverrideDeadline(0);
            c.getSystemService(JobScheduler.class).schedule(b.build());
        } catch (Exception ignored) { }                     // it goes in the next time the app opens or syncs
    }

    @Override public boolean onStartJob(JobParameters p) {
        if (MainActivity.front) return false;               // the app is open: it syncs by itself
        if (web != null) {                                  // one page at a time: the payment waits for the hourly one to finish
            if (p.getJobId() == NOW) { new Handler(Looper.getMainLooper()).postDelayed(() -> jobFinished(p, true), 500); return true; }
            return false;
        }
        int h = java.time.LocalTime.now().getHour();
        if (p.getJobId() != NOW && (h >= NIGHT || h < MORNING)) return false;
        try {
            job = p;
            web = new WebView(getApplicationContext());
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setAllowFileAccess(false);
            web.addJavascriptInterface(new Phone(), "SplinefyApp");
            web.setWebViewClient(new WebViewClient() {
                /** the app and the Microsoft sign-in; nothing else opens from here */
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) { return !MainActivity.stays(req.getUrl()); }
                @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) { if (req.isForMainFrame()) main.post(BgSync.this::finish); }
                /** Android took the memory back: without this answer it would close the app too */
                @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { main.post(BgSync.this::finish); return true; }
            });
            main.postDelayed(this::finish, LIMIT);
            web.loadUrl(MainActivity.SITE);
            return true;
        } catch (Exception e) {                             // e.g. the WebView is being updated right now: next time
            close();
            return false;
        }
    }

    /** Android wants it to stop (e.g. the internet was lost): what was not finished is done in the next one */
    @Override public boolean onStopJob(JobParameters p) {
        if (job != null && job.getJobId() == p.getJobId()) close();
        return p.getJobId() == NOW;
    }

    private void finish() {
        JobParameters p = job;
        close();
        if (p != null) jobFinished(p, false);
    }

    private void close() {
        main.removeCallbacksAndMessages(null);
        job = null;
        WebView w = web; web = null;
        if (w == null) return;
        try { CookieManager.getInstance().flush(); w.stopLoading(); w.destroy(); } catch (Exception ignored) { }
    }

    /** window.SplinefyApp of this page: only what has no screen. done() is also how the page knows that it is in the background */
    private class Phone {
        @JavascriptInterface public int version() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public void schedule(String json) { Notifier.save(getApplicationContext(), json); }
        @JavascriptInterface public void widget(String json) { TodayWidget.save(getApplicationContext(), json); }
        @JavascriptInterface public void fever(String json) { FeverWidget.save(getApplicationContext(), json); }
        @JavascriptInterface public void sitter(String json) { SitterWidget.save(getApplicationContext(), json); }
        @JavascriptInterface public void payConf(String json) { PayListener.conf(getApplicationContext(), json); }
        @JavascriptInterface public String pays() { return PayListener.waiting(getApplicationContext()); }
        @JavascriptInterface public void payMark(String id, boolean done) { PayListener.mark(getApplicationContext(), id, done); }
        @JavascriptInterface public void payNote(String json) { PayListener.note(getApplicationContext(), json); }
        @JavascriptInterface public void done() { main.post(BgSync.this::finish); }
    }
}
