package io.github.eftouxis.splinefy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** after a restart, an app update or a clock change: plan the alarms again */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Notifier.reschedule(c);
        TodayWidget.refresh(c);
        SitterWidget.refresh(c);
        BgSync.plan(c);
    }
}
