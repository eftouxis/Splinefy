package io.github.eftouxis.splinefy;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What a payment notification of Google Wallet says: title = the shop, text = «3,40 € με την κάρτα … ••1234» («€3.40 with … ••1234»).
 *  Anything that does not look exactly like that (tickets, offers, a new card) is not a payment. No Android here, so it can be tried on a computer. */
final class PayText {
    /** the amount in cents, its currency («€» or as written) */
    final long cents; final String cur;
    private PayText(long cents, String cur) { this.cents = cents; this.cur = cur; }

    private static final String NUM = "(\\d[\\d.,\\u00a0\\u202f' ]*)", CUR = "([€$£]|[A-Z]{3}|[a-z]{2,3}|zł|Kč)";
    private static final Pattern AFTER = Pattern.compile("^" + NUM + "\\s*" + CUR + "(?=\\s|$)"), BEFORE = Pattern.compile("^" + CUR + "\\s*" + NUM);
    /** the last 4 digits of the card, after dots */
    private static final Pattern CARD = Pattern.compile("[•·∙*.…]{1,4}\\s*\\d{4}(?!\\d)");

    static PayText of(String text) {
        if (text == null) return null;
        String t = text.replaceAll("[\\u200e\\u200f\\u2066-\\u2069]", "").trim();
        if (!CARD.matcher(t).find()) return null;
        Matcher m = AFTER.matcher(t); String n, c;
        if (m.find()) { n = m.group(1); c = m.group(2); }
        else { m = BEFORE.matcher(t); if (!m.find()) return null; c = m.group(1); n = m.group(2); }
        long v = cents(n); if (v <= 0) return null;
        return new PayText(v, c.equals("EUR") ? "€" : c);
    }

    /** «1.234,50», «1,234.50», «12», «3,4»: the last separator is the decimal one, unless 3 digits follow it */
    static long cents(String s) {
        s = s.replaceAll("[^\\d.,]", "").replaceAll("[.,]+$", "");
        int i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
        String whole = s, dec = "";
        if (i >= 0 && s.length() - i - 1 <= 2) { whole = s.substring(0, i); dec = s.substring(i + 1); }
        whole = whole.replaceAll("\\D", "");
        if (whole.length() > 7) return 0;
        while (dec.length() < 2) dec += "0";
        return (whole.isEmpty() ? 0 : Long.parseLong(whole)) * 100 + Long.parseLong(dec);
    }

    static String shop(String title) { return title == null ? "" : title.replaceAll("[\\s\\u00a0]+", " ").trim(); }
    /** the same key as src/gwallet.js key() */
    static String key(String shop) { return shop(shop).toLowerCase(Locale.ROOT); }
    static String eur(long cents) { return String.format(new Locale("el", "GR"), "%,.2f", cents / 100.0); }
}
