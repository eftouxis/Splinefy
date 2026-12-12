package io.github.eftouxis.splinefy;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Taps on the rows of the «Ημερολόγιο» widget: 🗺️ → navigation (Waze / Google Maps, the phone asks or uses the default), otherwise the app at that day. */
public class OpenActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent in = getIntent(); String geo = in.getStringExtra("geo");
        try {
            if (geo != null && !geo.isEmpty()) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(geo))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (Exception e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/search/?api=1&query=" + Uri.encode(geo))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            } else {
                String h = in.getStringExtra("hash");
                startActivity(new Intent(this, MainActivity.class).putExtra("hash", h == null ? "#/cal" : h).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
        } catch (Exception ignored) { }
        finish();
    }
}
