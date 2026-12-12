package io.github.eftouxis.splinefy;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Once a day: is there a newer apk in the GitHub releases (tag apk-vN)? Then a notification that downloads it. */
public class Updater {
    static final String LATEST = "https://api.github.com/repos/eftouxis/Splinefy/releases/latest";
    static final String APK = "https://github.com/eftouxis/Splinefy/releases/latest/download/Splinefy.apk";

    static void check(Context c) {
        SharedPreferences p = c.getSharedPreferences("upd", Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (now - p.getLong("checked", 0) < 12 * 3600_000L) return;
        p.edit().putLong("checked", now).apply();
        new Thread(() -> {
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(LATEST).openConnection();
                h.setRequestProperty("Accept", "application/vnd.github+json");
                h.setConnectTimeout(10000); h.setReadTimeout(10000);
                if (h.getResponseCode() != 200) return;
                String body;
                try (InputStream in = h.getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) { body = s.hasNext() ? s.next() : ""; }
                Matcher m = Pattern.compile("apk-v(\\d+)").matcher(new JSONObject(body).optString("tag_name"));
                if (!m.find()) return;
                int v = Integer.parseInt(m.group(1));
                if (v <= BuildConfig.VERSION_CODE || p.getInt("told", 0) >= v) return;
                p.edit().putInt("told", v).apply();
                Notifier.channel(c);
                PendingIntent pi = PendingIntent.getActivity(c, 99, new Intent(Intent.ACTION_VIEW, Uri.parse(APK)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
                Notification n = new Notification.Builder(c, Notifier.CH)
                        .setSmallIcon(R.drawable.ic_notif).setColor(0xFF1F3A4D)
                        .setContentTitle("Νέα έκδοση της εφαρμογής Splinefy")
                        .setContentText("Πάτα για λήψη και εγκατάσταση (έκδοση " + v + ")")
                        .setAutoCancel(true).setContentIntent(pi).build();
                c.getSystemService(android.app.NotificationManager.class).notify(99, n);
            } catch (Exception ignored) { }
        }).start();
    }
}
