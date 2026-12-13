package io.github.eftouxis.splinefy;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

/** «🌡️ Πυρετός»: one tap → the «Πυρετός τώρα» screen (temperature + which antipyretic, how much, from when).
 *  Shows, for each child with a temperature / medicine in the last 36 hours, what was given and from when each antipyretic is allowed.
 *  Data from the page: {kids: [{name, hash, head, last (ms), drugs: [{n, at (ms, 0 = now)}]}]} */
public class FeverWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }

    static void save(Context c, String json) {
        c.getSharedPreferences("fever", Context.MODE_PRIVATE).edit().putString("data", json).apply();
        refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, FeverWidget.class));
        if (ids.length == 0) return;
        long[] next = {0};
        RemoteViews v = render(c, next);
        for (int id : ids) m.updateAppWidget(id, v);
        // redraw when the next antipyretic becomes allowed («από 09:37» → «✓ τώρα»)
        if (next[0] > 0) {
            Intent u = new Intent(c, FeverWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            PendingIntent pi = PendingIntent.getBroadcast(c, 22, u, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.set(AlarmManager.RTC, next[0] + 20000, pi);
        }
    }

    private static String when(long at, long now) {
        Calendar a = Calendar.getInstance(), n = Calendar.getInstance();
        a.setTimeInMillis(at); n.setTimeInMillis(now);
        String hm = new SimpleDateFormat("HH:mm", Locale.US).format(a.getTime());
        if (a.get(Calendar.DAY_OF_YEAR) != n.get(Calendar.DAY_OF_YEAR) || a.get(Calendar.YEAR) != n.get(Calendar.YEAR)) return "αύριο " + hm;
        return hm;
    }

    static RemoteViews render(Context c, long[] next) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_fever);
        String hash = "#/health/fever";
        StringBuilder sb = new StringBuilder();
        long now = System.currentTimeMillis();
        try {
            JSONArray kids = new JSONObject(c.getSharedPreferences("fever", Context.MODE_PRIVATE).getString("data", "{}")).optJSONArray("kids");
            for (int i = 0; kids != null && i < kids.length(); i++) {
                JSONObject k = kids.getJSONObject(i);
                if (now - k.optLong("last", now) > 36L * 3600000L) continue;
                if (sb.length() == 0) hash = k.optString("hash", hash); else sb.append("\n");
                sb.append(k.optString("name")).append(": ").append(k.optString("head"));
                JSONArray ds = k.optJSONArray("drugs");
                StringBuilder dl = new StringBuilder();
                for (int j = 0; ds != null && j < ds.length(); j++) {
                    JSONObject d = ds.getJSONObject(j); long at = d.optLong("at", 0);
                    if (dl.length() > 0) dl.append(" · ");
                    if (at <= now) dl.append(d.optString("n")).append(" ✓ τώρα");
                    else { dl.append(d.optString("n")).append(" από ").append(when(at, now)); if (next[0] == 0 || at < next[0]) next[0] = at; }
                }
                if (dl.length() > 0) sb.append("\n💊 ").append(dl);
            }
        } catch (Exception ignored) { }
        v.setTextViewText(R.id.info, sb.length() > 0 ? sb.toString() : "Θερμοκρασία και ποιο αντιπυρετικό, με ένα πάτημα");
        Intent open = new Intent(c, MainActivity.class).putExtra("hash", hash).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 21, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
