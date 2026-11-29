package app.shabbatprep;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

/** AlarmManager מעיר אותנו כשהטיימר נגמר: מפעילים את השירות שמצלצל. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Intent ring = new Intent(context, AlarmService.class)
            .setAction(AlarmService.ACTION_RING)
            .putExtras(intent);
        ContextCompat.startForegroundService(context, ring);
    }
}
