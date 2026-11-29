package app.shabbatprep;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * שעון מעורר לטיימר: האתר קורא ל־schedule עם זמן הסיום, ו־AlarmManager מעיר את האפליקציה
 * בזמן הזה גם כשהיא סגורה. AlarmService מצלצל בעוצמת השעון המעורר, ולכן נשמע גם במצב שקט.
 */
@CapacitorPlugin(
    name = "TimerAlarm",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class TimerAlarmPlugin extends Plugin {

    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";
    private static final int REQUEST_CODE = 4210;

    @PluginMethod
    public void schedule(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            // בלי רשות להתראות עדיין מצלצלים, אבל בלי כפתור עצירה על מסך הנעילה. מבקשים פעם אחת.
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        doSchedule(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        doSchedule(call);
    }

    private void doSchedule(PluginCall call) {
        Double at = call.getDouble("at");
        if (at == null) {
            call.reject("missing at");
            return;
        }
        Context context = getContext();
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent fire = fireIntent(context, call.getString("title", "הזמן נגמר!"), call.getString("body", ""));
        long when = at.longValue();

        boolean exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms();
        if (exact) {
            // setAlarmClock: מדויק גם במצב חיסכון בסוללה, ומוצג בטלפון כשעון מעורר פעיל
            PendingIntent show = PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(when, show), fire);
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, fire);
        }
        JSObject result = new JSObject();
        result.put("exact", exact);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Context context = getContext();
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        alarms.cancel(fireIntent(context, "", ""));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        context.startService(new Intent(context, AlarmService.class).setAction(AlarmService.ACTION_STOP));
        call.resolve();
    }

    @PluginMethod
    public void isRinging(PluginCall call) {
        JSObject result = new JSObject();
        result.put("ringing", AlarmService.ringing);
        call.resolve(result);
    }

    private static PendingIntent fireIntent(Context context, String title, String body) {
        Intent intent = new Intent(context, AlarmReceiver.class)
            .putExtra(EXTRA_TITLE, title)
            .putExtra(EXTRA_BODY, body);
        return PendingIntent.getBroadcast(
            context, REQUEST_CODE, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
