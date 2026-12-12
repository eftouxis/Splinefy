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
    @Override public RemoteViewsFactory onGetViewFactory(Intent intent) { return new Factory(getApplicationContext()); }

    static class Row { boolean head; String day, label, time, title, sub, loc, hash; int color; long sort; }

    static class Factory implements RemoteViewsFactory {
        private final Context c; private final List<Row> rows = new ArrayList<>();
        Factory(Context c) { this.c = c; }

        static int col(String s, int def) { try { return 0xFF000000 | Integer.parseInt(s.replace("#", "").trim(), 16); } catch (Exception e) { return def; } }
        static String hm(ZonedDateTime z) { return String.format("%02d:%02d", z.getHour(), z.getMinute()); }

        @Override public void onDataSetChanged() {
            rows.clear();
            JSONObject o = CalWidget.data(c);
            JSONArray cals = o.optJSONArray("cals"), ev = o.optJSONArray("ev");
            if (ev == null) return;
            Map<String, Integer> colors = new HashMap<>(); Map<String, String> names = new HashMap<>(); java.util.Set<String> bdays = new java.util.HashSet<>();
            if (cals != null) for (int i = 0; i < cals.length(); i++) { JSONObject k = cals.optJSONObject(i); if (k == null) continue; colors.put(k.optString("id"), col(k.optString("col"), 0xFF5B8DEF)); names.put(k.optString("id"), k.optString("name")); if (k.optInt("bd") == 1) bdays.add(k.optString("id")); }
            ZoneId zone = ZoneId.systemDefault(); LocalDate today = LocalDate.now(); LocalDate last = today.plusDays(13);
            long now = System.currentTimeMillis();
            List<Row> evs = new ArrayList<>();
            for (int i = 0; i < ev.length(); i++) {
                JSONObject e = ev.optJSONObject(i); if (e == null) continue;
                String cal = e.optString("cal"); if (!colors.containsKey(cal)) continue;
                Row r = new Row(); r.title = e.optString("s"); if (r.title.isEmpty()) r.title = "(χωρίς τίτλο)";
                r.loc = e.optString("l"); r.color = e.optString("col").isEmpty() ? colors.get(cal) : col(e.optString("col"), colors.get(cal));
                boolean bday = bdays.contains(cal) || names.getOrDefault(cal, "").toLowerCase().matches(".*(γενέθλια|birthday).*");
                try {
                    if (e.optInt("ad") == 1) {
                        LocalDate a = LocalDate.parse(e.optString("a")), b = LocalDate.parse(e.optString("b"));
                        if (!b.isAfter(today) || a.isAfter(last)) continue;
                        LocalDate d = a.isBefore(today) ? today : a;
                        r.day = d.toString(); r.time = bday ? "🎂" : "•"; r.sub = bday ? "Γενέθλια" : (b.minusDays(1).isAfter(a) ? "έως " + b.minusDays(1).getDayOfMonth() + "/" + b.minusDays(1).getMonthValue() : "Ημερήσια");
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
                v.setOnClickFillInIntent(R.id.label, new Intent().putExtra("hash", "#/cal/" + r.day));
                v.setOnClickFillInIntent(R.id.hadd, new Intent().putExtra("hash", "#/cal/new/" + r.day));
                return v;
            }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cal_row_ev);
            v.setInt(R.id.sw, "setColorFilter", r.color);
            v.setTextViewText(R.id.tm, r.time);
            int lum = (int) (0.299 * ((r.color >> 16) & 255) + 0.587 * ((r.color >> 8) & 255) + 0.114 * (r.color & 255));
            v.setTextColor(R.id.tm, lum > 160 ? 0xFF1D2733 : 0xFFFFFFFF);
            v.setTextViewText(R.id.title, r.title);
            v.setTextViewText(R.id.sub, r.sub);
            boolean hasLoc = r.loc != null && !r.loc.isEmpty();
            v.setViewVisibility(R.id.loc, hasLoc ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.map, hasLoc ? View.VISIBLE : View.GONE);
            if (hasLoc) { v.setTextViewText(R.id.loc, "📍 " + r.loc); v.setOnClickFillInIntent(R.id.map, new Intent().putExtra("geo", r.loc)); }
            v.setOnClickFillInIntent(R.id.row, new Intent().putExtra("hash", r.hash));
            return v;
        }

        @Override public int getCount() { return rows.size(); }
        @Override public int getViewTypeCount() { return 2; }
        @Override public long getItemId(int i) { return i; }
        @Override public boolean hasStableIds() { return false; }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public void onCreate() { }
        @Override public void onDestroy() { rows.clear(); }
    }
}
