package io.github.eftouxis.splinefy;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

/** Small home-screen widget «Γρήγορα»: 🏠, ＋ Έξοδο and the cards picked in Κάρτες → 📲 Widget, one tap opens the form / the QR. */
public class CardsWidget extends AppWidgetProvider {
    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, CardsWidget.class))) m.updateAppWidget(id, render(c));
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, render(c));
    }

    private static RemoteViews render(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cards);
        int n = TodayWidget.cardButtons(c, v, TodayWidget.data(c));
        v.setViewVisibility(R.id.empty, n == 0 ? View.VISIBLE : View.GONE);
        Intent open = new Intent(c, MainActivity.class).putExtra("hash", "#/cards").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 8, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
