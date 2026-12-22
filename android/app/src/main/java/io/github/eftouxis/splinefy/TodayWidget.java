package io.github.eftouxis.splinefy;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** Home-screen widget «Σήμερα»: today's lessons, then what is coming up. Data comes from the page each time the app syncs. */
public class TodayWidget extends AppWidgetProvider {
    private static final int[] ROWS = {R.id.r0, R.id.r1, R.id.r2, R.id.r3, R.id.r4, R.id.r5, R.id.r6, R.id.r7, R.id.r8, R.id.r9, R.id.r10, R.id.r11};
    private static final String[] WD = {"Δευ", "Τρί", "Τετ", "Πέμ", "Παρ", "Σάβ", "Κυρ"};

    static void save(Context c, String json) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("data", json).apply();
        refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TodayWidget.class));
        if (ids.length > 0) for (int id : ids) m.updateAppWidget(id, render(c));
        CardsWidget.refresh(c);
        CalWidget.refresh(c);                    // «Όλα» shows the same «Προσεχώς» and cards
        planMidnight(c);
    }

    static final int[] CARD_BTNS = {R.id.c1, R.id.c2, R.id.c3, R.id.c4, R.id.c5, R.id.c6, R.id.c7, R.id.c8, R.id.c9, R.id.c10, R.id.c11, R.id.c12, R.id.c13, R.id.c14, R.id.c15};
    static final int[] CARD_ROWS = {R.id.cr1, R.id.cr2, R.id.cr3};

    static JSONObject data(Context c) {
        try { return new JSONObject(c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("data", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    /** 🏠 (app home), Έξοδο and the cards picked in Κάρτες → 📲 Widget (page sends «wc»: [{name, h}]; older pages only «cards» = 📌 1–3).
     *  3 cards next to Έξοδο, then rows of 4 below; returns how many cards */
    static int cardButtons(Context c, RemoteViews v, JSONObject o) {
        Intent home = new Intent(c, MainActivity.class).putExtra("hash", "#/").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.home, PendingIntent.getActivity(c, 6, home, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent exp = new Intent(c, MainActivity.class).putExtra("hash", "#/add/exp").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.e0, PendingIntent.getActivity(c, 9, exp, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        JSONArray cs = o.optJSONArray("wc");
        boolean old = cs == null;
        if (old) cs = o.optJSONArray("cards");
        int n = 0;
        if (cs != null) for (int i = 0; i < cs.length() && n < CARD_BTNS.length; i++) {
            JSONObject x = cs.optJSONObject(i); if (x == null) continue;
            String h = old ? "#/cards/pin/" + x.optInt("n") : x.optString("h", "#/cards");
            Intent open = new Intent(c, MainActivity.class).putExtra("hash", h).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setTextViewText(CARD_BTNS[n], x.optString("name"));
            v.setOnClickPendingIntent(CARD_BTNS[n], PendingIntent.getActivity(c, 100 + n, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            v.setViewVisibility(CARD_BTNS[n], View.VISIBLE);
            n++;
        }
        // the rest: hidden in the first row (Έξοδο stretches), kept as blank space in a started row below so the grid stays even
        for (int i = n; i < CARD_BTNS.length; i++) v.setViewVisibility(CARD_BTNS[i], i < 3 ? View.GONE : View.INVISIBLE);
        for (int r = 0; r < CARD_ROWS.length; r++) v.setViewVisibility(CARD_ROWS[r], n > 3 + r * 4 ? View.VISIBLE : View.GONE);
        return n;
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, render(c));
        planMidnight(c);
    }

    private static String day(LocalDate d) { return WD[d.getDayOfWeek().getValue() - 1] + " " + d.getDayOfMonth() + "/" + d.getMonthValue(); }

    private static CharSequence line(Context c, String pre, String text, boolean warn) {
        android.text.SpannableStringBuilder b = new android.text.SpannableStringBuilder();
        if (!pre.isEmpty()) {
            b.append(pre).append("  ");
            int col = warn ? 0xFFC0392B : c.getColor(R.color.w_muted);
            b.setSpan(new android.text.style.ForegroundColorSpan(col), 0, pre.length(), 0);
            b.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 0, pre.length(), 0);
        }
        b.append(text);
        return b;
    }

    private static RemoteViews render(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
        LocalDate today = LocalDate.now();
        String t = today.toString();
        long now = System.currentTimeMillis();
        List<CharSequence> rows = new ArrayList<>();
        List<String> hashes = new ArrayList<>();
        JSONObject o = data(c);
        cardButtons(c, v, o);
        boolean any = o.length() > 0;
        try {
            if (o.optBoolean("lessons")) {
                JSONArray ls = o.optJSONObject("days") == null ? null : o.optJSONObject("days").optJSONArray(t);
                if (ls == null || ls.length() == 0) { rows.add(line(c, "", "📚 Κανένα μάθημα σήμερα", false)); hashes.add("#/lessons"); }
                else for (int i = 0; i < ls.length(); i++) { rows.add(line(c, "", "📚 " + ls.optString(i), false)); hashes.add("#/lessons"); }
            }
            JSONArray it = o.optJSONArray("items");
            if (it != null) for (int i = 0; i < it.length(); i++) {
                JSONObject x = it.getJSONObject(i);
                String d = x.optString("d");
                long at = x.optLong("at", 0);
                if (at > 0 ? at < now - 3600_000L : (d.compareTo(t) < 0 && !x.optBoolean("keep"))) continue;
                boolean late = d.compareTo(t) < 0;
                String pre = late ? "⚠" : d.equals(t) ? "" : day(LocalDate.parse(d));
                rows.add(line(c, pre, x.optString("t"), late));
                hashes.add(x.optString("h", "#/"));
            }
        } catch (Exception ignored) { }
        v.setTextViewText(R.id.head, "Σήμερα · " + day(today));
        if (!any) { rows.add("Άνοιξε το Splinefy μία φορά για να γεμίσει"); hashes.add("#/"); }
        else if (rows.isEmpty()) { rows.add("Τίποτα για σήμερα ✓"); hashes.add("#/"); }
        for (int i = 0; i < ROWS.length; i++) {
            if (i < rows.size()) {
                v.setTextViewText(ROWS[i], rows.get(i)); v.setViewVisibility(ROWS[i], View.VISIBLE);
                Intent go = new Intent(c, MainActivity.class).putExtra("hash", hashes.get(i)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                v.setOnClickPendingIntent(ROWS[i], PendingIntent.getActivity(c, 200 + i, go, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            } else v.setViewVisibility(ROWS[i], View.GONE);
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    /** redraw just after midnight so «today» moves on even if the app is not opened */
    private static void planMidnight(Context c) {
        long at = LocalDateTime.of(LocalDate.now().plusDays(1), java.time.LocalTime.of(0, 1)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, AlarmReceiver.class).setAction("widget"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, pi);
    }
}
