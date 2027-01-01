package io.github.eftouxis.splinefy.pay;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** One screen: does it work, and the two Android pages where it is allowed. Needed only once */
public class MainActivity extends Activity {
    private static final String APP = "io.github.eftouxis.splinefy";
    private static final int NEEDS = 33;                    // the first Splinefy that takes payments
    private LinearLayout box;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(22); box.setPadding(p, p, p, p);
        ScrollView s = new ScrollView(this); s.setFitsSystemWindows(true); s.addView(box); setContentView(s);
    }

    @Override protected void onResume() {
        super.onResume();
        boolean ok = getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(PayListener.me(this));
        if (ok && !PayListener.scan()) try { PayListener.requestRebind(PayListener.me(this)); } catch (Exception ignored) { }
        draw(ok);
    }

    private void draw(boolean ok) {
        box.removeAllViews();
        long v = 0; try { v = getPackageManager().getPackageInfo(APP, 0).getLongVersionCode(); } catch (Exception ignored) { }
        if (v < NEEDS) text("⚠ Χρειάζεται πρώτα το Splinefy, έκδοση " + NEEDS + " ή νεότερη" + (v > 0 ? " (έχεις " + v + ")" : "") + ".", 17);
        if (!ok) {
            text("Λείπει η άδεια", 22);
            text("1. Πάτα «Άδεια» και άναψε τον διακόπτη.\n\n2. Αν είναι γκρι ή γράφει «Περιορισμένη ρύθμιση»: πάτα «Στοιχεία εφαρμογής», μετά ⋮ πάνω δεξιά, επίτρεψε τις περιορισμένες ρυθμίσεις, και ξανά το 1.", 16);
            button("Άδεια", this::allow);
            button("Στοιχεία εφαρμογής", () -> go(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
        } else {
            text("✓ Έτοιμο", 22);
            long at = getSharedPreferences("seen", MODE_PRIVATE).getLong("at", 0);
            text(at == 0 ? "Δεν έχει δει πληρωμή ακόμα." : "Τελευταία πληρωμή που είδε: " + new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(at)), 16);
            if (v >= NEEDS) button("Άνοιγμα Splinefy", () -> go(getPackageManager().getLaunchIntentForPackage(APP)));
        }
        text("Διαβάζει μόνο τις πληρωμές του Πορτοφολιού Google (κατάστημα, ποσό, ώρα) και τις δίνει στο Splinefy. Δεν έχει πρόσβαση στο ίντερνετ.", 14);
    }

    private void allow() {
        if (Build.VERSION.SDK_INT >= 30 && go(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, PayListener.me(this).flattenToString()))) return;
        go(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }
    private boolean go(Intent i) { try { startActivity(i); return true; } catch (Exception e) { return false; } }
    private int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }
    private void text(String s, int size) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setPadding(0, dp(10), 0, dp(10)); box.addView(t); }
    private void button(String s, Runnable r) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setGravity(Gravity.CENTER); b.setOnClickListener(x -> r.run()); box.addView(b); }
}
