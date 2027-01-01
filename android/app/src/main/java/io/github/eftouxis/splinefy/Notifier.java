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
    static final String CH = "reminders", QUIET = "pays";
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
            ch.setDescription("Φάρμακα, Εργασίες, οχήματα, νέα έξοδα");
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(QUIET) == null) {
            NotificationChannel ch = new NotificationChannel(QUIET, "Έξοδα από το Πορτοφόλι", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Πληρωμές με το κινητό, για καταχώριση");
            ch.setSound(null, null);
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

    /** quiet: appears without a sound (the one it is about has just made its own) */
    static void show(Context c, JSONObject o) {
        String id = o.optString("id");
        Intent open = new Intent(c, MainActivity.class).putExtra("hash", o.optString("hash", "#/")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(c, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(c, o.optBoolean("quiet") ? QUIET : CH)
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
        // 💶 πληρωμή με ποσό («eur»): τα χαρτονομίσματα/κέρματα του ποσού ως μεγάλη εικόνα (όπως το src/cash.js)
        double eur = o.optDouble("eur", 0);
        if (eur > 0) { Bitmap cash = cashBitmap(c, eur); if (cash != null) b.setStyle(new Notification.BigPictureStyle().bigPicture(cash).setSummaryText(o.optString("text"))); }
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
        if (id.startsWith("ce:") || id.startsWith("tx:") || id.startsWith("gw:")) return R.drawable.ic_n_euro;
        return R.drawable.ic_notif;
    }

    private static final double[] DEN = {500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01};

    /** εικόνα (res/drawable-nodpi, επίσημες της ΕΚΤ: χαρτονομίσματα με «SPECIMEN», κέρματα η κοινή όψη) και πραγματικό μέγεθος σε mm */
    private static int res(double v) {
        if (v >= 500) return R.drawable.eur_n500; if (v >= 200) return R.drawable.eur_n200; if (v >= 100) return R.drawable.eur_n100;
        if (v >= 50) return R.drawable.eur_n50; if (v >= 20) return R.drawable.eur_n20; if (v >= 10) return R.drawable.eur_n10;
        if (v >= 5) return R.drawable.eur_n5; if (v >= 2) return R.drawable.eur_c200; if (v >= 1) return R.drawable.eur_c100;
        if (v >= 0.5) return R.drawable.eur_c50; if (v >= 0.2) return R.drawable.eur_c20; if (v >= 0.1) return R.drawable.eur_c10;
        if (v >= 0.05) return R.drawable.eur_c5; if (v >= 0.02) return R.drawable.eur_c2; return R.drawable.eur_c1;
    }
    private static float[] mm(double v) {      // χαρτονόμισμα: πλάτος, ύψος · κέρμα: διάμετρος ×1,6 (να φαίνεται δίπλα στα χαρτονομίσματα)
        if (v >= 500) return new float[]{160, 82}; if (v >= 200) return new float[]{153, 77}; if (v >= 100) return new float[]{147, 77};
        if (v >= 50) return new float[]{140, 77}; if (v >= 20) return new float[]{133, 72}; if (v >= 10) return new float[]{127, 67};
        if (v >= 5) return new float[]{120, 62};
        float d = v >= 2 ? 25.75f : v >= 1 ? 23.25f : v >= 0.5 ? 24.25f : v >= 0.2 ? 22.25f : v >= 0.1 ? 19.75f : v >= 0.05 ? 21.25f : v >= 0.02 ? 18.75f : 16.25f;
        return new float[]{d * 1.6f, d * 1.6f};
    }

    /** 45 € → 20 + 20 + 5: τα χαρτονομίσματα (και κέρματα) του ποσού σε μια σειρά, για τη μεγάλη εικόνα της ειδοποίησης */
    static Bitmap cashBitmap(Context ctx, double amount) {
        try {
            long c = Math.round(amount * 100); java.util.List<Double> xs = new java.util.ArrayList<>();
            for (double v : DEN) { long u = Math.round(v * 100); while (c >= u && xs.size() < 14) { xs.add(v); c -= u; } }
            if (xs.isEmpty()) return null;
            int W = 1024, H = 512, pad = 36; int notes = 0; for (double v : xs) if (v >= 5) notes++;
            float ov = notes > 3 ? 0.45f : 1f;           // πολλά χαρτονομίσματα: το ένα πάνω στο άλλο (φαίνεται η αξία αριστερά)
            // πλάτος σε mm, για να βρούμε την κλίμακα (px ανά mm, το πολύ 2,6: ποτέ μεγαλύτερο από το πραγματικό στα 72 dpi)
            float tot = 0; int ni = 0, ci = 0, coins = xs.size() - notes;
            for (double v : xs) { float[] m = mm(v);
                if (v >= 5) { ni++; tot += ni < notes ? m[0] * ov + (ov == 1f ? 4 : 0) : m[0]; }
                else { ci++; tot += ci < coins ? m[0] * (coins > 4 ? 0.65f : 1f) + (coins > 4 ? 0 : 2) : m[0]; } }
            if (notes > 0 && coins > 0) tot += 8;
            float k = Math.min(2.6f, (W - 2 * pad) / tot); k = Math.min(k, (H - 2 * pad) / 82f);
            Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(bm);
            Paint img = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG), sh = new Paint(Paint.ANTI_ALIAS_FLAG); sh.setColor(0x40000000);
            float x = (W - tot * k) / 2f; ni = 0; ci = 0;
            for (double v : xs) {
                float[] m = mm(v); float w = m[0] * k, h = m[1] * k, y = (H - h) / 2f;
                Bitmap src = android.graphics.BitmapFactory.decodeResource(ctx.getResources(), res(v));
                if (v >= 5) {
                    ni++; cv.drawRoundRect(x + 3, y + 5, x + w + 3, y + h + 5, 8, 8, sh);
                    if (src != null) cv.drawBitmap(src, null, new android.graphics.RectF(x, y, x + w, y + h), img);
                    x += ni < notes ? w * ov + (ov == 1f ? 4 * k : 0) : w + (coins > 0 ? 8 * k : 0);
                } else {
                    ci++; cv.drawCircle(x + w / 2 + 2, y + h / 2 + 4, w / 2, sh);
                    if (src != null) cv.drawBitmap(src, null, new android.graphics.RectF(x, y, x + w, y + h), img);
                    x += coins > 4 ? w * 0.65f : w + 2 * k;
                }
                if (src != null) src.recycle();
            }
            return bm;
        } catch (Exception ex) { return null; }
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
