package io.github.eftouxis.splinefy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if ("widget".equals(i.getAction())) { TodayWidget.refresh(c); CalWidget.refresh(c); return; }
        Notifier.reschedule(c);
    }
}
