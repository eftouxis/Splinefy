package io.github.eftouxis.splinefy;

import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The rows of the «Ημερολόγιο» widget: a day header (Σήμερα / Αύριο / Δευτέρα 15 Δεκεμβρίου, with ＋) and the events of that day. */
public class CalWidgetService extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent intent) { return new Factory(getApplicationContext(), intent.getBooleanExtra("all", false)); }

    static class Row { boolean head, item, x; String day, label, time, title, sub, loc, hash, photo; int color; long sort; CharSequence text; }

    static class Factory implements RemoteViewsFactory {
        private final Context c; private final boolean all; private final List<Row> rows = new ArrayList<>();
        Factory(Context c, boolean all) { this.c = c; this.all = all; }

        /** «9⁰⁰» like Business Calendar: the hour big, the minutes small and raised */
        static CharSequence big(String a, String b) {
            android.text.SpannableStringBuilder s = new android.text.SpannableStringBuilder(a);
            if (b != null && !b.isEmpty()) { int i = s.length(); s.append(b); s.setSpan(new android.text.style.RelativeSizeSpan(0.55f), i, s.length(), 0); s.setSpan(new android.text.style.SuperscriptSpan(), i, s.length(), 0); }
            return s;
        }

        /** «Προσεχώς» (only in «Όλα»): medicines, Εργασίες, vehicles — what the «Σήμερα» widget shows, without the lessons (they are in the calendar) */
        private void upcoming() {
            JSONObject o = TodayWidget.data(c); JSONArray it = o.optJSONArray("items"); if (it == null) return;
            String t = LocalDate.now().toString(); long now = System.currentTimeMillis(); List<Row> out = new ArrayList<>();
            for (int i = 0; i < it.length(); i++) {
                JSONObject x = it.optJSONObject(i); if (x == null) continue;
                String d = x.optString("d"); long at = x.optLong("at", 0);
                if (at > 0 ? at < now - 3600_000L : (d.compareTo(t) < 0 && !x.optBoolean("keep"))) continue;
                Row r = new Row(); r.item = true; r.hash = x.optString("h", "#/");
                String pre = d.compareTo(t) < 0 ? "⚠ " : d.equals(t) ? "" : LocalDate.parse(d).getDayOfMonth() + "/" + LocalDate.parse(d).getMonthValue() + "  ";
                r.text = pre + x.optString("t"); out.add(r);
                if (out.size() >= 20) break;
            }
            if (out.isEmpty()) return;
            Row h = new Row(); h.head = true; h.label = "Προσεχώς"; h.day = null; rows.add(h); rows.addAll(out);
        }

        static int col(String s, int def) { try { return 0xFF000000 | Integer.parseInt(s.replace("#", "").trim(), 16); } catch (Exception e) { return def; } }
        static String hm(ZonedDateTime z) { return String.format("%02d:%02d", z.getHour(), z.getMinute()); }

        private int last0 = 13;                                   // «Όλα»: σήμερα, αύριο, μεθαύριο

        @Override public void onDataSetChanged() {
            rows.clear();
            try { events(); } catch (Exception ignored) { }
        }

        private void events() {
            JSONObject o = CalWidget.data(c);
            JSONArray cals = o.optJSONArray("cals"), ev = o.optJSONArray("ev");
            if (ev == null) return;
            if (all) last0 = 2;
            boolean hideX = o.optInt("hideX") == 1;
            Map<String, Integer> colors = new HashMap<>(); Map<String, String> names = new HashMap<>(); java.util.Set<String> bdays = new java.util.HashSet<>();
            if (cals != null) for (int i = 0; i < cals.length(); i++) { JSONObject k = cals.optJSONObject(i); if (k == null) continue; colors.put(k.optString("id"), col(k.optString("col"), 0xFF5B8DEF)); names.put(k.optString("id"), k.optString("name")); if (k.optInt("bd") == 1) bdays.add(k.optString("id")); }
            ZoneId zone = ZoneId.systemDefault(); LocalDate today = LocalDate.now(); LocalDate last = today.plusDays(last0);
            long now = System.currentTimeMillis();
            List<Row> evs = new ArrayList<>();
            for (int i = 0; i < ev.length(); i++) {
                JSONObject e = ev.optJSONObject(i); if (e == null) continue;
                String cal = e.optString("cal"); if (!colors.containsKey(cal)) continue;
                Row r = new Row(); r.title = e.optString("s");
                if (r.title.startsWith("❌")) { if (hideX) continue; r.x = true; r.title = r.title.replaceFirst("^❌\\s*", ""); }
                if (!e.optString("bt").isEmpty()) r.title = e.optString("bt");
                if (r.title.isEmpty()) r.title = "(χωρίς τίτλο)";
                r.photo = e.optString("bp");
                r.loc = e.optString("l"); r.color = e.optString("col").isEmpty() ? colors.get(cal) : col(e.optString("col"), colors.get(cal));
                boolean bday = !e.optString("bt").isEmpty() || bdays.contains(cal) || names.getOrDefault(cal, "").toLowerCase().matches(".*(γενέθλια|birthday).*");
                try {
                    if (e.optInt("ad") == 1) {
                        LocalDate a = LocalDate.parse(e.optString("a")), b = LocalDate.parse(e.optString("b"));
                        if (!b.isAfter(today) || a.isAfter(last)) continue;
                        LocalDate d = a.isBefore(today) ? today : a;
                        r.day = d.toString(); r.time = bday ? "🎂" : "24ω"; r.sub = bday ? "Γενέθλια" : (b.minusDays(1).isAfter(a) ? "έως " + b.minusDays(1).getDayOfMonth() + "/" + b.minusDays(1).getMonthValue() : "Ημερήσια");
                        r.sort = d.atStartOfDay(zone).toInstant().toEpochMilli() - 1;
                    } else {
                        ZonedDateTime a = Instant.parse(e.optString("a")).atZone(zone), b = Instant.parse(e.optString("b")).atZone(zone);
                        if (b.toInstant().toEpochMilli() <= now) continue;
                        LocalDate d = a.toLocalDate().isBefore(today) ? today : a.toLocalDate(); if (d.isAfter(last)) continue;
                        r.day = d.toString(); r.time = hm(a); r.sub = hm(a) + " – " + hm(b);
                        r.sort = a.toInstant().toEpochMilli();
                    }
                } catch (Exception x) { continue; }
                r.hash = "#/cal/" + r.day;
                evs.add(r);
            }
            evs.sort((x, y) -> x.day.equals(y.day) ? Long.compare(x.sort, y.sort) : x.day.compareTo(y.day));
            String cur = "";
            for (Row r : evs) {
                if (!r.day.equals(cur)) {
                    cur = r.day; Row h = new Row(); h.head = true; h.day = cur; LocalDate d = LocalDate.parse(cur);
                    h.label = d.equals(today) ? "Σήμερα" : d.equals(today.plusDays(1)) ? "Αύριο" : CalWidget.WD[d.getDayOfWeek().getValue() - 1] + " " + d.getDayOfMonth() + " " + CalWidget.MG[d.getMonthValue() - 1];
                    rows.add(h);
                }
                rows.add(r);
                if (rows.size() > 150) break;
            }
        }

        @Override public RemoteViews getViewAt(int i) {
            if (i >= rows.size()) return null;
            Row r = rows.get(i);
            if (r.head) {
                RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_row_head);
                v.setTextViewText(R.id.label, r.label);
                if (r.day == null) { v.setViewVisibility(R.id.hadd, View.INVISIBLE); v.setOnClickFillInIntent(R.id.label, new Intent().putExtra("hash", "#/")); return v; }
                v.setOnClickFillInIntent(R.id.label, new Intent().putExtra("hash", "#/cal/" + r.day));
                v.setOnClickFillInIntent(R.id.hadd, new Intent().putExtra("hash", "#/cal/new/" + r.day));
                return v;
            }
            if (r.item) {
                RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_row_item);
                v.setTextViewText(R.id.it, r.text);
                v.setOnClickFillInIntent(R.id.it, new Intent().putExtra("hash", r.hash));
                return v;
            }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_row_ev);
            android.graphics.Bitmap bmp = r.photo == null || r.photo.isEmpty() ? null : photo(r.photo);
            if (bmp != null) { v.setImageViewBitmap(R.id.sw, bmp); r.time = ""; } else v.setInt(R.id.sw, "setColorFilter", r.color);
            String[] p = r.time.split(":");
            v.setTextViewText(R.id.tm, p.length == 2 ? big(String.valueOf(Integer.parseInt(p[0])), p[1]) : r.time.equals("24ω") ? big("24", "ω") : r.time);
            int lum = (int) (0.299 * ((r.color >> 16) & 255) + 0.587 * ((r.color >> 8) & 255) + 0.114 * (r.color & 255));
            v.setTextColor(R.id.tm, lum > 160 ? 0xFF1D2733 : 0xFFFFFFFF);
            if (r.x) { android.text.SpannableString t = new android.text.SpannableString(r.title); t.setSpan(new android.text.style.StrikethroughSpan(), 0, t.length(), 0); v.setTextViewText(R.id.title, t); v.setTextViewText(R.id.sub, "Ακυρώθηκε · " + r.sub); }
            else v.setTextViewText(R.id.title, r.title);
            if (!r.x) v.setTextViewText(R.id.sub, r.sub);
            boolean hasLoc = r.loc != null && !r.loc.isEmpty();
            v.setViewVisibility(R.id.loc, hasLoc ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.map, hasLoc ? View.VISIBLE : View.GONE);
            if (hasLoc) { v.setTextViewText(R.id.loc, "📍 " + r.loc); v.setOnClickFillInIntent(R.id.map, new Intent().putExtra("geo", r.loc)); }
            v.setOnClickFillInIntent(R.id.row, new Intent().putExtra("hash", r.hash));
            return v;
        }

        /** contact photo for birthdays (from the script's People API), kept while the widget lives */
        private final Map<String, android.graphics.Bitmap> photos = new HashMap<>();
        private android.graphics.Bitmap photo(String url) {
            if (photos.containsKey(url)) return photos.get(url);
            android.graphics.Bitmap b = null;
            try { java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL(url).openConnection(); h.setConnectTimeout(8000); h.setReadTimeout(8000);
                try (java.io.InputStream in = h.getInputStream()) { b = android.graphics.BitmapFactory.decodeStream(in); } finally { h.disconnect(); }
                if (b != null) b = android.graphics.Bitmap.createScaledBitmap(b, 96, 96, true);
            } catch (Exception ignored) { }
            photos.put(url, b); return b;
        }

        @Override public int getCount() { return rows.size(); }
        @Override public int getViewTypeCount() { return 3; }
        @Override public long getItemId(int i) { return i; }
        @Override public boolean hasStableIds() { return false; }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public void onCreate() { }
        @Override public void onDestroy() { rows.clear(); }
    }
}
