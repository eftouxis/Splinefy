package io.github.eftouxis.splinefy;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** «🧸 Ήρθε / Έφυγε» (src/sitter.js): one button. While the sitter is here also the time, which the phone counts by itself.
 *  Both buttons open the app at a link that the page prepared: there the visit starts, or ends and the amount to pay comes up.
 *  Data from the page: {name, in, out, hin | open: {at (ms), from, hout}}; {} = not set up yet */
public class SitterWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }

    static void save(Context c, String json) {
        c.getSharedPreferences("sitter", Context.MODE_PRIVATE).edit().putString("data", json).apply();
        refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, SitterWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = render(c);
        for (int id : ids) m.updateAppWidget(id, v);
    }

    private static PendingIntent open(Context c, int code, String hash) {
        Intent i = new Intent(c, MainActivity.class).putExtra("hash", hash).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static RemoteViews render(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_sitter);
        JSONObject o;
        try { o = new JSONObject(c.getSharedPreferences("sitter", Context.MODE_PRIVATE).getString("data", "{}")); } catch (Exception e) { o = new JSONObject(); }
        JSONObject here = o.optJSONObject("open");
        String page = "#/sitter", go = page, label = "🧸 Splinefy";
        if (here != null) {
            long gone = Math.max(0, System.currentTimeMillis() - here.optLong("at"));
            v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() - gone, null, true);
            v.setTextViewText(R.id.from, "από τις " + here.optString("from"));
            go = here.optString("hout", page); label = o.optString("out");
        } else {
            v.setChronometer(R.id.clock, SystemClock.elapsedRealtime(), null, false);
            if (o.has("in")) { go = o.optString("hin", page); label = "🧸 " + o.optString("in"); }
        }
        v.setViewVisibility(R.id.here, here != null ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.btn, label);
        v.setOnClickPendingIntent(R.id.root, open(c, 23, page));
        v.setOnClickPendingIntent(R.id.btn, open(c, 24, go));
        return v;
    }
}
