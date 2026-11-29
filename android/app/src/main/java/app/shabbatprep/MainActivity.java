package app.shabbatprep;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TimerAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        showOverLockScreenIfAlarm(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        showOverLockScreenIfAlarm(intent);
    }

    /** כשנפתחים מהצלצול: מעל מסך הנעילה ועם מסך דולק, כדי ללחוץ "עצירה" מיד. */
    private void showOverLockScreenIfAlarm(Intent intent) {
        if (intent == null || !intent.getBooleanExtra(AlarmService.EXTRA_FROM_ALARM, false)) return;
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
    }
}
