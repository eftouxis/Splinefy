package io.github.eftouxis.splinefy;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

/** 💳 Expenses from Google Wallet (src/gwallet.js). Android gives every notification of the phone; the first line of take() lets go of all except
 *  those of Google Wallet, and of these only the payments are kept: shop, amount, time. Nothing else is read, written or sent.
 *  Each payment waits in a list on the phone until the page marks it. A shop seen for the first time: a notification asks what it was.
 *  A shop that the page knows: the page is opened in the background and enters it.
 *  prefs «pays»: list = [{id, at, shop, c (cents), cur, x (answered)}], conf = from the page {on, tok, known: {shop: {n (name), t (category · for whom), ask?}}} */
public class PayListener extends NotificationListenerService {
    private static final String WALLET = "com.google.android.apps.walletnfcrel";
    private static final long KEEP = 30L * 24 * 3600_000, SAME = 60_000;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("pays", Context.MODE_PRIVATE); }
    static ComponentName me(Context c) { return new ComponentName(c, PayListener.class); }

    static boolean allowed(Context c) {
        return c.getSystemService(android.app.NotificationManager.class).isNotificationListenerAccessGranted(me(c));
    }

    @Override public void onNotificationPosted(StatusBarNotification s) { take(s); }

    /** just allowed, or the phone restarted: also what is still on the screen */
    @Override public void onListenerConnected() {
        try { for (StatusBarNotification s : getActiveNotifications()) take(s); } catch (Exception ignored) { }
    }
    @Override public void onListenerDisconnected() { try { requestRebind(me(this)); } catch (Exception ignored) { } }

    private void take(StatusBarNotification s) {
        if (s == null || !WALLET.equals(s.getPackageName())) return;
        try {
            Notification n = s.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle b = n.extras;
            String shop = PayText.shop(str(b, Notification.EXTRA_TITLE));
            PayText p = PayText.of(str(b, Notification.EXTRA_TEXT));
            if (p == null) p = PayText.of(str(b, Notification.EXTRA_BIG_TEXT));
            if (p == null || shop.isEmpty()) return;
            long at = n.when > 0 && Math.abs(n.when - s.getPostTime()) < 24 * 3600_000L ? n.when : s.getPostTime();
            add(this, shop, p, at);
        } catch (Exception ignored) { }
    }
    private static String str(Bundle b, String k) { CharSequence v = b == null ? null : b.getCharSequence(k); return v == null ? null : v.toString(); }

    private static JSONArray list(Context c) { try { return new JSONArray(prefs(c).getString("list", "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static JSONObject conf(Context c) { try { return new JSONObject(prefs(c).getString("conf", "{}")); } catch (Exception e) { return new JSONObject(); } }

    private static synchronized void add(Context c, String shop, PayText p, long at) throws Exception {
        JSONObject conf = conf(c);
        if (conf.optInt("on") != 1) return;
        JSONArray old = list(c), l = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < old.length(); i++) {
            JSONObject o = old.getJSONObject(i);
            if (o.optString("shop").equals(shop) && o.optLong("c") == p.cents && Math.abs(o.optLong("at") - at) < SAME) return;      // Wallet wrote the same one again
            if (now - o.optLong("at") < KEEP) l.put(o);
        }
        String id = Long.toString(at, 36) + Long.toString(p.cents, 36);
        l.put(new JSONObject().put("id", id).put("at", at).put("shop", shop).put("c", p.cents).put("cur", p.cur));
        prefs(c).edit().putString("list", l.toString()).commit();

        // a shop we know goes in by itself: the page does it now, without being seen, and then says so in the same notification
        JSONObject k = conf.optJSONObject("known"); k = k == null ? null : k.optJSONObject(PayText.key(shop));
        boolean auto = k != null && !k.has("ask") && p.cur.equals("€");
        JSONArray acts = new JSONArray().put(new JSONObject().put("label", auto ? "Αλλαγή" : "Συμπλήρωσε").put("hash", "#/pay/edit/" + id));
        if (auto) acts.put(new JSONObject().put("label", "Αναίρεση").put("hash", "#/pay/undo/" + id + "~" + conf.optString("tok")));
        note(c, new JSONObject().put("id", id).put("at", at)
                .put("title", "💳 " + (k == null ? shop : k.optString("n")) + " " + PayText.eur(p.cents) + " " + p.cur)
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
