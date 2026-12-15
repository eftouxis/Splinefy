package io.github.eftouxis.splinefy;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.Icon;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** Planned notifications: the page sends the list, one alarm wakes us at the next one, we show what is due and plan the next. */
public class Notifier {
    static final String CH = "reminders";
    private static final long LATE = 3 * 3600_000L;     // shown up to 3 hours late (phone was off), never older ones

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("notif", Context.MODE_PRIVATE); }

    static void save(Context c, String json) {
        prefs(c).edit().putString("list", json).apply();
        reschedule(c);
    }

    static void channel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Υπενθυμίσεις", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Φάρμακα, Εργασίες, οχήματα");
            nm.createNotificationChannel(ch);
        }
    }

    /** show what is due now, then set the alarm for the next one */
    static synchronized void reschedule(Context c) {
        channel(c);
        SharedPreferences p = prefs(c);
        Set<String> fired = new HashSet<>(p.getStringSet("fired", new HashSet<>()));
        long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
        Set<String> keep = new HashSet<>();
        try {
            JSONArray list = new JSONArray(p.getString("list", "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                String id = o.optString("id"); long at = o.optLong("at");
                if (fired.contains(id)) { keep.add(id); continue; }
                if (at <= now + 30_000) {
                    if (at > now - LATE) show(c, o);
                    keep.add(id);
                } else if (at < next) next = at;
            }
        } catch (Exception ignored) { }
        p.edit().putStringSet("fired", keep).apply();      // only ids still in the list (so the set stays small)
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent(c, AlarmReceiver.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        if (next == Long.MAX_VALUE) return;
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
    }

    private static void show(Context c, JSONObject o) {
        String id = o.optString("id");
        Intent open = new Intent(c, MainActivity.class).putExtra("hash", o.optString("hash", "#/")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(c, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(c, CH)
                .setSmallIcon(smallIcon(id, o.optString("title")))
                .setColor(0xFF1F3A4D)
                .setContentTitle(o.optString("title"))
                .setContentText(o.optString("text"))
                .setStyle(new Notification.BigTextStyle().bigText(o.optString("text")))
                .setWhen(o.optLong("at"))
                .setShowWhen(true)
                .setAutoCancel(true)
                .setContentIntent(pi);
        Icon big = emojiIcon(o.optString("title")); if (big != null) b.setLargeIcon(big);
        // κουμπιά (π.χ. «Πλήρωσε;» → «Ναι» / «Άλλο ποσό»): το καθένα ανοίγει την εφαρμογή σε δική του σελίδα και κλείνει την ειδοποίηση
        JSONArray acts = o.optJSONArray("actions");
        if (acts != null) for (int k = 0; k < acts.length() && k < 3; k++) {
            JSONObject a = acts.optJSONObject(k); if (a == null) continue;
            Intent ai = new Intent(c, MainActivity.class).putExtra("hash", a.optString("hash", "#/")).putExtra("cancel", id.hashCode())
                    .setAction("act:" + id + ":" + k).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent api = PendingIntent.getActivity(c, (id + ":" + k).hashCode(), ai, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            b.addAction(new Notification.Action.Builder(null, a.optString("label"), api).build());
        }
        Notification n = b.build();
        try { c.getSystemService(NotificationManager.class).notify(id.hashCode(), n); } catch (SecurityException ignored) { }
    }

    /** διαφορετικό σύμβολο ανά είδος (γραμμή κατάστασης + πάνω στην ειδοποίηση): φάρμακο, πυρετός, εργασία, όχημα, μάθημα, έξοδο */
    static int smallIcon(String id, String title) {
        if (title.startsWith("🌡")) return R.drawable.ic_n_temp;
        if (id.startsWith("md:") || title.startsWith("💊")) return R.drawable.ic_n_med;
        if (id.startsWith("ch:")) return R.drawable.ic_n_check;
        if (id.startsWith("cr:") || id.startsWith("km:")) return R.drawable.ic_n_car;
        if (id.startsWith("pq:")) return R.drawable.ic_n_lesson;
        if (id.startsWith("ce:")) return R.drawable.ic_n_euro;
        return R.drawable.ic_notif;
    }

    /** το emoji στην αρχή του τίτλου (💊 🌡️ 🔧 💶 ✅ …) σε χρώμα, μεγάλο στα δεξιά της ειδοποίησης */
    static Icon emojiIcon(String title) {
        if (title == null || title.isEmpty()) return null;
        int sp = title.indexOf(' '); String e = sp > 0 ? title.substring(0, sp) : title;
        if (e.length() > 8 || Character.isLetterOrDigit(e.codePointAt(0))) return null;
        try {
            int n = 160; Bitmap bm = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setTextSize(n * 0.72f); p.setTextAlign(Paint.Align.CENTER);
            Paint.FontMetrics fm = p.getFontMetrics();
            new Canvas(bm).drawText(e, n / 2f, n / 2f - (fm.ascent + fm.descent) / 2f, p);
            return Icon.createWithBitmap(bm);
        } catch (Exception ex) { return null; }
    }
}
