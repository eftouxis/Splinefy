package io.github.eftouxis.splinefy;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.time.LocalDate;

/** Home-screen widget «Ημερολόγιο»: the next events of all Google calendars (Σήμερα, Αύριο, …), ＋ new event, 🗺️ navigation.
 *  The page sends the script address/key, the calendars and what it has loaded; the widget also asks the script by itself
 *  (every 30΄ and with ⟳), so it stays fresh without opening the app. */
public class CalWidget extends AppWidgetProvider {
    static final String REFRESH = "io.github.eftouxis.splinefy.CAL_REFRESH";
    static final String[] WD = {"Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο", "Κυριακή"};
    static final String[] MG = {"Ιανουαρίου", "Φεβρουαρίου", "Μαρτίου", "Απριλίου", "Μαΐου", "Ιουνίου", "Ιουλίου", "Αυγούστου", "Σεπτεμβρίου", "Οκτωβρίου", "Νοεμβρίου", "Δεκεμβρίου"};

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("calw", Context.MODE_PRIVATE); }
    static JSONObject data(Context c) { try { return new JSONObject(prefs(c).getString("data", "{}")); } catch (Exception e) { return new JSONObject(); } }

    /** from the page: {url, key, cals:[{id, col, name}], ev:[{cal, s, l, ad, a, b, col}]} */
    static void save(Context c, String json) { prefs(c).edit().putString("data", json).apply(); refresh(c); }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (boolean all : new boolean[]{false, true}) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, all ? AllWidget.class : CalWidget.class));
            if (ids.length == 0) continue;
            for (int id : ids) m.updateAppWidget(id, render(c, id, all));
            m.notifyAppWidgetViewDataChanged(ids, R.id.list);
        }
    }

    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (REFRESH.equals(i.getAction())) fetchAsync(c);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        boolean all = getClass() == AllWidget.class;
        for (int id : ids) m.updateAppWidget(id, render(c, id, all));
        m.notifyAppWidgetViewDataChanged(ids, R.id.list);
        fetchAsync(c);
    }

    private void fetchAsync(Context c) {
        final PendingResult r = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> { try { fetch(app); } catch (Exception ignored) { } finally { refresh(app); r.finish(); } }).start();
    }

    /** asks the script for the next 14 days of the calendars the page shows */
    static void fetch(Context c) throws Exception {
        JSONObject o = data(c);
        String url = o.optString("url"), key = o.optString("key");
        JSONArray cals = o.optJSONArray("cals");
        if (url.isEmpty() || key.isEmpty() || cals == null || cals.length() == 0) return;
        StringBuilder ids = new StringBuilder();
        for (int i = 0; i < cals.length(); i++) { if (i > 0) ids.append(','); ids.append(cals.getJSONObject(i).optString("id")); }
        LocalDate t = LocalDate.now();
        String q = url + "?op=ev&k=" + enc(key) + "&from=" + t + "&to=" + t.plusDays(14) + "&cals=" + enc(ids.toString());
        HttpURLConnection h = (HttpURLConnection) new URL(q).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(30000); h.setInstanceFollowRedirects(true);
        String body;
        try (InputStream in = h.getInputStream()) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) b.write(buf, 0, n); body = b.toString("UTF-8"); }
        finally { h.disconnect(); }
        JSONObject j = new JSONObject(body);
        JSONArray ev = j.optJSONArray("ev"); if (ev == null) return;
        JSONArray out = new JSONArray();
        for (int i = 0; i < ev.length(); i++) {
            JSONObject e = ev.getJSONObject(i); int ci = e.optInt("c", -1);
            if (ci < 0 || ci >= cals.length()) continue;
            e.put("cal", cals.getJSONObject(ci).optString("id")); out.put(e);
        }
        o.put("ev", out); o.put("at", System.currentTimeMillis());
        prefs(c).edit().putString("data", o.toString()).apply();
    }
    static String enc(String s) { try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return s; } }

    static PendingIntent open(Context c, String hash, int code) {
        Intent i = new Intent(c, MainActivity.class).putExtra("hash", hash).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static final int[] UP = {R.id.u0, R.id.u1, R.id.u2, R.id.u3, R.id.u4};
    /** «Προσεχώς» (only in «Όλα»), fixed under the calendar so it is always in view: medicines, Εργασίες, vehicles */
    private static void upcoming(Context c, RemoteViews v) {
        JSONArray it = TodayWidget.data(c).optJSONArray("items"); int n = 0;
        String t = LocalDate.now().toString(); long now = System.currentTimeMillis();
        if (it != null) for (int i = 0; i < it.length() && n < UP.length; i++) {
            JSONObject x = it.optJSONObject(i); if (x == null) continue;
            String d = x.optString("d"); long at = x.optLong("at", 0);
            if (at > 0 ? at < now - 3600_000L : (d.compareTo(t) < 0 && !x.optBoolean("keep"))) continue;
            String pre = d.compareTo(t) < 0 ? "⚠ " : d.equals(t) ? "" : LocalDate.parse(d).getDayOfMonth() + "/" + LocalDate.parse(d).getMonthValue() + "  ";
            v.setTextViewText(UP[n], pre + x.optString("t")); v.setViewVisibility(UP[n], android.view.View.VISIBLE);
            v.setOnClickPendingIntent(UP[n], open(c, x.optString("h", "#/"), 60 + n)); n++;
        }
        for (int i = n; i < UP.length; i++) v.setViewVisibility(UP[i], android.view.View.GONE);
        v.setViewVisibility(R.id.up, n > 0 ? android.view.View.VISIBLE : android.view.View.GONE);
    }

    private static RemoteViews render(Context c, int wid, boolean all) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cal);
        v.setViewVisibility(R.id.cards, all ? android.view.View.VISIBLE : android.view.View.GONE);
        if (all) { TodayWidget.cardButtons(c, v, TodayWidget.data(c)); upcoming(c, v); }
        v.setOnClickPendingIntent(R.id.opencal, open(c, "#/cal", 44));
        LocalDate t = LocalDate.now();
        v.setTextViewText(R.id.dnum, String.valueOf(t.getDayOfMonth()));
        v.setTextViewText(R.id.dwk, WD[t.getDayOfWeek().getValue() - 1]);
        v.setTextViewText(R.id.dmon, MG[t.getMonthValue() - 1]);
        v.setOnClickPendingIntent(R.id.dhead, open(c, "#/cal", 40));
        v.setOnClickPendingIntent(R.id.add, open(c, "#/cal/new", 41));
        Intent rf = new Intent(c, CalWidget.class).setAction(REFRESH);
        v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(c, 42, rf, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent svc = new Intent(c, CalWidgetService.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, wid).putExtra("all", all);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.list, svc);
        v.setEmptyView(R.id.list, R.id.empty);
        Intent tpl = new Intent(c, OpenActivity.class);
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 43, tpl, PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
