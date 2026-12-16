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
        // 💶 πληρωμή με ποσό («eur»): τα χαρτονομίσματα/κέρματα του ποσού ως μεγάλη εικόνα (ίδιο σχέδιο με src/cash.js)
        double eur = o.optDouble("eur", 0);
        if (eur > 0) { Bitmap cash = cashBitmap(eur); if (cash != null) b.setStyle(new Notification.BigPictureStyle().bigPicture(cash).setSummaryText(o.optString("text"))); }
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

    private static final double[] DEN = {500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01};
    private static int noteCol(double v) {
        if (v >= 500) return 0xFF8A5BB5; if (v >= 200) return 0xFFC9A23A; if (v >= 100) return 0xFF3FA35A;
        if (v >= 50) return 0xFFE8913A; if (v >= 20) return 0xFF3F7CC4; if (v >= 10) return 0xFFD0574A; return 0xFF8D9399;
    }

    /** 45 € → 20 + 20 + 5: απλά δικά μας χαρτονομίσματα (ορθογώνια με χρώμα + αξία) και κέρματα, σε μια σειρά */
    static Bitmap cashBitmap(double amount) {
        try {
            long c = Math.round(amount * 100); java.util.List<Double> xs = new java.util.ArrayList<>();
            for (double v : DEN) { long u = Math.round(v * 100); while (c >= u && xs.size() < 14) { xs.add(v); c -= u; } }
            if (xs.isEmpty()) return null;
            int W = 1024, H = 512, nw = 420, nh = 224, r = 56, pad = 40;
            int notes = 0; for (double v : xs) if (v >= 5) notes++;
            int coins = xs.size() - notes;
            int coinsW = coins == 0 ? 0 : Math.min(coins * (2 * r + 10), notes == 0 ? W - 2 * pad : W / 2);
            int areaN = W - 2 * pad - (coins > 0 && notes > 0 ? coinsW + 20 : coinsW);
            float scale = 0.67f;
            if (notes > 0 && areaN < nw * scale) scale = areaN / (float) nw;
            float stepN = notes <= 1 ? 0 : Math.min(nw * scale + 16, (areaN - nw * scale) / (float) (notes - 1));
            Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(bm);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), t = new Paint(Paint.ANTI_ALIAS_FLAG);
            t.setColor(0xFFFFFFFF); t.setFakeBoldText(true);
            float usedN = notes == 0 ? 0 : nw * scale + stepN * (notes - 1);
            float x = (W - usedN - (coins > 0 ? coinsW + (notes > 0 ? 20 : 0) : 0)) / 2f;
            float y = (H - nh * scale) / 2f;
            int i = 0;
            for (double v : xs) {
                if (v < 5) continue;
                float w = nw * scale, h = nh * scale, rx = x + stepN * i, ry = y + (i % 2 == 0 ? -10 : 10);
                p.setStyle(Paint.Style.FILL); p.setColor(0x33000000); cv.drawRoundRect(rx + 6, ry + 8, rx + w + 6, ry + h + 8, 18, 18, p);
                p.setColor(noteCol(v)); cv.drawRoundRect(rx, ry, rx + w, ry + h, 18, 18, p);
                p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(4); p.setColor(0x88FFFFFF);
                cv.drawRoundRect(rx + 18 * scale, ry + 18 * scale, rx + w - 18 * scale, ry + h - 18 * scale, 10, 10, p);
                p.setStyle(Paint.Style.FILL); p.setColor(0x55FFFFFF); cv.drawCircle(rx + w - 110 * scale, ry + h / 2, 62 * scale, p);
                t.setTextAlign(Paint.Align.LEFT); t.setTextSize(110 * scale); cv.drawText(String.valueOf((int) v), rx + 34 * scale, ry + h / 2 + 40 * scale, t);
                t.setTextAlign(Paint.Align.CENTER); t.setTextSize(80 * scale); cv.drawText("€", rx + w - 110 * scale, ry + h / 2 + 28 * scale, t);
                i++;
            }
            float cx = W - pad - coinsW + r, step = coins <= 1 ? 0 : Math.min(2 * r + 10, (coinsW - 2 * r) / (float) (coins - 1));
            if (notes == 0) cx = (W - (2 * r + step * (coins - 1))) / 2f + r;
            Paint ct = new Paint(Paint.ANTI_ALIAS_FLAG); ct.setColor(0xFF333333); ct.setFakeBoldText(true); ct.setTextAlign(Paint.Align.CENTER);
            int j = 0;
            for (double v : xs) {
                if (v >= 5) continue;
                float px = cx + step * j, py = H / 2f + (j % 2 == 0 ? -8 : 8);
                p.setStyle(Paint.Style.FILL); p.setColor(0x33000000); cv.drawCircle(px + 4, py + 6, r, p);
                p.setColor(v >= 1 ? 0xFFD9B44A : v >= 0.1 ? 0xFFE3C25A : 0xFFC07A45); cv.drawCircle(px, py, r, p);
                if (v >= 1) { p.setColor(0xFFC9CCD0); cv.drawCircle(px, py, r - 22, p); }
                else { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(4); p.setColor(0x66FFFFFF); cv.drawCircle(px, py, r - 12, p); }
                ct.setTextSize(v >= 1 ? 52 : 42);
                cv.drawText(v >= 1 ? String.valueOf((int) v) : String.valueOf(Math.round(v * 100)), px, py + (v >= 1 ? 18 : 15), ct);
                j++;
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
