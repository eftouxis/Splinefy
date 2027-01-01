package io.github.eftouxis.splinefy.pay;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/** Android gives every notification of the phone; the first line of take() lets go of all except those of Google Wallet, and of these only the
 *  payments are used: shop, amount, time. They go to Splinefy (Pays.java) and nothing is kept here but when the last one was seen. */
public class PayListener extends NotificationListenerService {
    private static final String WALLET = "com.google.android.apps.walletnfcrel", APP = "io.github.eftouxis.splinefy";
    private static volatile PayListener live;

    static ComponentName me(Context c) { return new ComponentName(c, PayListener.class); }

    @Override public void onNotificationPosted(StatusBarNotification s) { take(s); }
    /** just allowed, or the phone restarted: also what is still on the screen. Splinefy knows those it has already had */
    @Override public void onListenerConnected() { live = this; scan(); }
    @Override public void onListenerDisconnected() { live = null; try { requestRebind(me(this)); } catch (Exception ignored) { } }

    /** everything that is on the screen now, once more. false = Android has not connected us */
    static boolean scan() {
        PayListener l = live; if (l == null) return false;
        try { for (StatusBarNotification s : l.getActiveNotifications()) l.take(s); return true; } catch (Exception e) { return false; }
    }

    private void take(StatusBarNotification s) {
        if (s == null || !WALLET.equals(s.getPackageName())) return;
        try {
            Notification n = s.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            String shop = PayText.shop(str(n.extras, Notification.EXTRA_TITLE));
            PayText p = PayText.of(str(n.extras, Notification.EXTRA_TEXT));
            if (p == null) p = PayText.of(str(n.extras, Notification.EXTRA_BIG_TEXT));
            if (p == null || shop.isEmpty()) return;
            long at = n.when > 0 && Math.abs(n.when - s.getPostTime()) < 24 * 3600_000L ? n.when : s.getPostTime();
            sendBroadcast(new Intent().setComponent(new ComponentName(APP, APP + ".Pays")).addFlags(Intent.FLAG_INCLUDE_STOPPED_PACKAGES | Intent.FLAG_RECEIVER_FOREGROUND)
                    .putExtra("shop", shop).putExtra("c", p.cents).putExtra("cur", p.cur).putExtra("at", at));
            getSharedPreferences("seen", MODE_PRIVATE).edit().putLong("at", at).apply();
        } catch (Exception ignored) { }
    }
    private static String str(Bundle b, String k) { CharSequence v = b == null ? null : b.getCharSequence(k); return v == null ? null : v.toString(); }
}
