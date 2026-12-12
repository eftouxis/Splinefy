package io.github.eftouxis.splinefy;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;

/** «Splinefy · Όλα»: the calendar, then «Προσεχώς» (medicines, Εργασίες, vehicles), and at the bottom Έξοδο + the QR cards. */
public class AllWidget extends CalWidget {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { super.onUpdate(c, m, ids); }
    @Override public void onReceive(Context c, Intent i) { super.onReceive(c, i); }
}
