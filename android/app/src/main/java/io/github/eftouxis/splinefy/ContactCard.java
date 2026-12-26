package io.github.eftouxis.splinefy;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import android.provider.ContactsContract.CommonDataKinds.*;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/** One contact as it is in the phone, for the student's form. The page decides what each part is (src/contacts.js), so a change there needs no new apk. */
class ContactCard {
    /** {uri, name, given, family, phones: [{n, t, l}], addr: [{street, city, all, l}], notes: [], rel: [{n, l}], ev: [{d, t, l}], org: [], nick: [], own: [{l, v}]} · {err: 'gone'} when it no longer exists */
    static JSONObject read(Context c, Uri u) throws JSONException {
        JSONObject o = new JSONObject();
        ContentResolver r = c.getContentResolver();
        Uri now = null; String id = null;
        if (u != null && u.toString().startsWith(ContactsContract.Contacts.CONTENT_URI.toString())) {
            try (Cursor q = r.query(u, new String[]{ContactsContract.Contacts._ID, ContactsContract.Contacts.LOOKUP_KEY, ContactsContract.Contacts.DISPLAY_NAME}, null, null, null)) {
                if (q != null && q.moveToFirst()) {
                    id = q.getString(0); now = ContactsContract.Contacts.getLookupUri(q.getLong(0), q.getString(1));
                    o.put("name", str(q, 2));
                }
            } catch (IllegalArgumentException ignored) { }
        }
        if (id == null || now == null) return o.put("err", "gone");
        o.put("uri", now.toString());
        for (String k : new String[]{"phones", "addr", "notes", "rel", "ev", "org", "nick", "own"}) o.put(k, new JSONArray());
        try (Cursor q = r.query(ContactsContract.Data.CONTENT_URI, new String[]{ContactsContract.Data.MIMETYPE, "data1", "data2", "data3", "data4", "data5", "data7"},
                ContactsContract.Data.CONTACT_ID + "=?", new String[]{id}, null)) {
            while (q != null && q.moveToNext()) {
                String m = str(q, 0), d1 = str(q, 1), d2 = str(q, 2), d3 = str(q, 3);
                int t = 0; try { t = Integer.parseInt(d2); } catch (NumberFormatException ignored) { }
                switch (m) {
                    case StructuredName.CONTENT_ITEM_TYPE: o.put("given", d2); o.put("family", d3); break;
                    case Phone.CONTENT_ITEM_TYPE: o.getJSONArray("phones").put(new JSONObject().put("n", d1).put("t", t).put("l", d3)); break;
                    case StructuredPostal.CONTENT_ITEM_TYPE: o.getJSONArray("addr").put(new JSONObject().put("all", d1).put("l", d3).put("street", str(q, 4)).put("city", str(q, 6))); break;
                    case Note.CONTENT_ITEM_TYPE: if (!d1.isEmpty()) o.getJSONArray("notes").put(d1); break;
                    case Relation.CONTENT_ITEM_TYPE: o.getJSONArray("rel").put(new JSONObject().put("n", d1).put("t", t).put("l", d3)); break;
                    case Event.CONTENT_ITEM_TYPE: o.getJSONArray("ev").put(new JSONObject().put("d", d1).put("t", t).put("l", d3)); break;
                    case Organization.CONTENT_ITEM_TYPE: o.getJSONArray("org").put((d1 + " " + str(q, 4)).trim()); break;
                    case Nickname.CONTENT_ITEM_TYPE: o.getJSONArray("nick").put(d1); break;
                    case "vnd.com.google.cursor.item/contact_user_defined_field": o.getJSONArray("own").put(new JSONObject().put("l", d1).put("v", d2)); break;
                    default: break;
                }
            }
        }
        return o;
    }

    /** [{k, ph: [numbers], name}] → {k: [{uri, name, by: 'ph' | 'name'}]}: the contacts that have a student's number or name */
    static JSONObject find(Context c, JSONArray who) throws JSONException {
        JSONObject out = new JSONObject();
        for (int i = 0; i < who.length(); i++) {
            JSONObject w = who.getJSONObject(i); JSONArray hits = new JSONArray(); Set<String> seen = new HashSet<>();
            JSONArray ph = w.optJSONArray("ph");
            for (int k = 0; ph != null && k < ph.length(); k++)
                look(c, Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(ph.getString(k))), "ph", hits, seen);
            String name = w.optString("name").trim();
            if (!name.isEmpty()) look(c, Uri.withAppendedPath(ContactsContract.Contacts.CONTENT_FILTER_URI, Uri.encode(name)), "name", hits, seen);
            out.put(w.getString("k"), hits);
        }
        return out;
    }

    private static void look(Context c, Uri u, String by, JSONArray hits, Set<String> seen) throws JSONException {
        try (Cursor q = c.getContentResolver().query(u, new String[]{"_id", "lookup", "display_name"}, null, null, null)) {
            while (q != null && q.moveToNext() && hits.length() < 8) {
                if (!seen.add(q.getString(0))) continue;
                hits.put(new JSONObject().put("uri", ContactsContract.Contacts.getLookupUri(q.getLong(0), q.getString(1)).toString()).put("name", str(q, 2)).put("by", by));
            }
        } catch (IllegalArgumentException ignored) { }
    }

    private static String str(Cursor q, int i) { String s = q.getString(i); return s == null ? "" : s; }
}
