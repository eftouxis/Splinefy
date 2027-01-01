package io.github.eftouxis.splinefy;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import java.io.OutputStream;

/** window.SplinefyApp — what the web app (src/native.js) may ask of the phone. */
public class Bridge {
    private final MainActivity a;
    Bridge(MainActivity a) { this.a = a; }

    @JavascriptInterface public int version() { return BuildConfig.VERSION_CODE; }

    /** [{id, at (ms), title, text, hash}] — replaces the whole list of planned notifications */
    @JavascriptInterface public void schedule(String json) { Notifier.save(a, json); }

    /** {lessons, days: {date: [rows]}, items: [{d, at?, keep?, t}]} */
    @JavascriptInterface public void widget(String json) { TodayWidget.save(a, json); }

    /** 🌡️ widget «Πυρετός»: {kids: [{name, hash, head, last, drugs: [{n, at}]}]} */
    @JavascriptInterface public void fever(String json) { FeverWidget.save(a, json); }

    /** 🧸 widget «Ήρθε / Έφυγε»: {name, in, out, hin | open: {at (ms), from, hout}} */
    @JavascriptInterface public void sitter(String json) { SitterWidget.save(a, json); }

    /** 💳 expenses from Google Wallet (PayListener): may we read notifications, and Android's page where that is allowed */
    @JavascriptInterface public boolean payAllowed() { return PayListener.allowed(a); }
    @JavascriptInterface public void payAllow() { a.runOnUiThread(a::payAllow); }
    /** Android's page of this app: there «⋮ → allow restricted settings», which an app from outside the Play Store needs first */
    @JavascriptInterface public void appInfo() {
        a.runOnUiThread(() -> { try { a.startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName()))); } catch (Exception ignored) { } });
    }
    /** {on, tok, known}, the payments not answered yet, and «this one is answered» (false = undo) */
    @JavascriptInterface public void payConf(String json) { PayListener.conf(a, json); }
    @JavascriptInterface public String pays() { return PayListener.waiting(a); }
    @JavascriptInterface public void payMark(String id, boolean done) { PayListener.mark(a, id, done); }

    /** the page a widget / notification asked for (once), "" if none */
    @JavascriptInterface public String takeHash() { return a.takeHash(); }

    /** 📅 widget «Ημερολόγιο»: {url, key, cals, ev} */
    @JavascriptInterface public void calWidget(String json) { CalWidget.save(a, json); }

    /** «#rrggbb», dark = light icons */
    @JavascriptInterface public void bars(String hex, boolean dark) {
        try { a.bars(0xFF000000 | Integer.parseInt(hex.replace("#", ""), 16), dark); } catch (Exception ignored) { }
    }

    @JavascriptInterface public void keepAwake(boolean on) { a.keepAwake(on); }

    /** ⌨️ the page has put the cursor in a field: show the keyboard (from a widget there was no tap in the page, so the WebView does not) */
    @JavascriptInterface public void keyboard() { a.runOnUiThread(a::showKeyboard); }

    @JavascriptInterface public void shareText(String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        a.runOnUiThread(() -> a.startActivity(Intent.createChooser(i, null)));
    }

    /** 👤 a student's contact (needs the permission for the contacts, asked the first time unless quiet):
     *  {id, op: 'pick' | 'read' | 'find', uri?, who?, quiet?} → window.__card(id, result), see ContactCard. {err}: 'denied', 'none' (nothing picked), 'gone' */
    @JavascriptInterface public void contact(String json) { a.runOnUiThread(() -> a.contact(json)); }

    /** 👤 the phone's own contact list: only the number that is tapped and its name go back to the page (window.__contact), "" if none */
    @JavascriptInterface public void pickPhone() { a.runOnUiThread(a::pickPhone); }

    @JavascriptInterface public void openUrl(String url) { a.runOnUiThread(() -> a.openExternal(Uri.parse(url))); }

    /** a file from the page (export, backup, document): into «Λήψεις», then share it or open it */
    @JavascriptInterface public void saveFile(String name, String mime, String b64, boolean share) {
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri u = a.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (u == null) throw new Exception("no uri");
            try (OutputStream os = a.getContentResolver().openOutputStream(u)) { os.write(bytes); }
            a.runOnUiThread(() -> {
                try {
                    if (share) {
                        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        a.startActivity(Intent.createChooser(i, name));
                    } else {
                        Toast.makeText(a, "Αποθηκεύτηκε στις Λήψεις: " + name, Toast.LENGTH_LONG).show();
                    }
                } catch (Exception ignored) { }
            });
        } catch (Exception e) {
            a.runOnUiThread(() -> Toast.makeText(a, "Δεν αποθηκεύτηκε το αρχείο", Toast.LENGTH_LONG).show());
        }
    }
}
