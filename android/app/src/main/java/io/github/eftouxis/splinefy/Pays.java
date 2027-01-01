package io.github.eftouxis.splinefy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/** 💳 Expenses from Google Wallet (src/gwallet.js). This app cannot read notifications: Play Protect does not let an apk that can be installed from
 *  outside the Play Store. The small helper (android/pay) reads them and sends here only the payments: shop, amount, time. Android lets through only
 *  an app signed with our own key (permission PAY in the manifest).
 *  Each payment waits in a list on the phone until the page marks it. A shop seen for the first time: a notification asks what it was.
 *  A shop that the page knows: the page is opened in the background and enters it.
 *  prefs «pays»: list = [{id, at, shop, c (cents), cur, x (answered)}], conf = from the page {on, tok, known: {shop: {n (name), t (category · for whom), ask?}}} */
public class Pays extends BroadcastReceiver {
    static final String HELPER = "io.github.eftouxis.splinefy.pay";
    private static final long KEEP = 30L * 24 * 3600_000, SAME = 60_000;

    @Override public void onReceive(Context c, Intent i) {
        try {
            String shop = i.getStringExtra("shop"), cur = i.getStringExtra("cur");
            long cents = i.getLongExtra("c", 0), at = i.getLongExtra("at", 0), now = System.currentTimeMillis();
            if (shop == null || shop.isEmpty() || shop.length() > 200 || cur == null || cur.length() > 4 || cents <= 0 || cents >= 1_000_000_000L || at > now + 3600_000L || at < now - KEEP) return;
            add(c, shop, cents, cur, at);
        } catch (Exception ignored) { }
    }

    /** the helper: «none» = not installed, «off» = it may not read notifications yet, «on» */
    static String helper(Context c) {
        try { c.getPackageManager().getPackageInfo(HELPER, 0); } catch (Exception e) { return "none"; }
        String l = android.provider.Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        if (l != null) for (String x : l.split(":")) if (x.startsWith(HELPER + "/")) return "on";
        return "off";
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("pays", Context.MODE_PRIVATE); }
    /** the same key as src/gwallet.js key() */
    private static String key(String shop) { return shop.toLowerCase(Locale.ROOT); }
    private static JSONArray list(Context c) { try { return new JSONArray(prefs(c).getString("list", "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static JSONObject conf(Context c) { try { return new JSONObject(prefs(c).getString("conf", "{}")); } catch (Exception e) { return new JSONObject(); } }

    private static synchronized void add(Context c, String shop, long cents, String cur, long at) throws Exception {
        JSONObject conf = conf(c);
        if (prefs(c).contains("conf") && conf.optInt("on") != 1) return;       // switched off, or this phone was wiped
        JSONArray old = list(c), l = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < old.length(); i++) {
            JSONObject o = old.getJSONObject(i);
            if (o.optString("shop").equals(shop) && o.optLong("c") == cents && Math.abs(o.optLong("at") - at) < SAME) return;      // Wallet wrote the same one again
            if (now - o.optLong("at") < KEEP) l.put(o);
        }
        String id = Long.toString(at, 36) + Long.toString(cents, 36);
        l.put(new JSONObject().put("id", id).put("at", at).put("shop", shop).put("c", cents).put("cur", cur));
        prefs(c).edit().putString("list", l.toString()).commit();

        // a shop we know goes in by itself: the page does it now, without being seen, and then says so in the same notification
        JSONObject k = conf.optJSONObject("known"); k = k == null ? null : k.optJSONObject(key(shop));
        boolean auto = k != null && !k.has("ask") && cur.equals("€");
        JSONArray acts = new JSONArray().put(new JSONObject().put("label", auto ? "Αλλαγή" : "Συμπλήρωσε").put("hash", "#/pay/edit/" + id));
        if (auto) acts.put(new JSONObject().put("label", "Αναίρεση").put("hash", "#/pay/undo/" + id + "~" + conf.optString("tok")));
        note(c, new JSONObject().put("id", id).put("at", at)
                .put("title", "💳 " + (k == null ? shop : k.optString("n")) + " " + String.format(new Locale("el", "GR"), "%,.2f", cents / 100.0) + " " + cur)
                .put("text", auto ? "Μπαίνει μόνο του · " + k.optString("t") : k == null ? "Πρώτη φορά εδώ: τι ήταν;" : "Πάτα για να το περάσεις")
                .put("hash", "#/pay/edit/" + id).put("actions", acts));
        if (auto && !MainActivity.pays()) BgSync.now(c);
    }

    // ---- for the page (Bridge)
    /** those not answered yet */
    static synchronized String waiting(Context c) {
        JSONArray l = list(c), out = new JSONArray();
        for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o != null && !o.has("x")) out.put(o); }
        return out.toString();
    }
    /** the notification of a payment, or its new text: {id, at, title, text, hash, actions} */
    static void note(Context c, JSONObject o) throws org.json.JSONException {
        Notifier.channel(c);
        Notifier.show(c, o.put("id", "gw:" + o.optString("id")).put("quiet", true));
    }
    static void note(Context c, String json) { try { note(c, new JSONObject(json)); } catch (Exception ignored) { } }
    static synchronized void mark(Context c, String id, boolean done) {
        JSONArray l = list(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i); if (o == null || !o.optString("id").equals(id)) continue;
            try { if (done) o.put("x", 1); else o.remove("x"); } catch (Exception ignored) { }
        }
        prefs(c).edit().putString("list", l.toString()).commit();
        if (done) c.getSystemService(android.app.NotificationManager.class).cancel(("gw:" + id).hashCode());
    }
    /** «{}» = the page was wiped from this phone: the list goes too */
    static synchronized void conf(Context c, String json) {
        SharedPreferences.Editor e = prefs(c).edit().putString("conf", json);
        if (json.equals("{}")) e.remove("list");
        e.commit();
    }
}
