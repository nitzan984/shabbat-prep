import { Capacitor, registerPlugin } from '@capacitor/core'

/**
 * באפליקציית האנדרואיד (Capacitor) הטיימר מצלצל דרך שעון מעורר אמיתי של הטלפון:
 * מצלצל בזמן גם כשהאפליקציה סגורה, ובעוצמת השעון המעורר, שלא מושתקת במצב שקט.
 * הקוד הנייטיב: android/app/src/main/java/app/shabbatprep/TimerAlarmPlugin.java.
 * בדפדפן אין את זה, והטיימר משתמש בצליל של האתר (lib/alarm.ts).
 */

interface TimerAlarmPlugin {
  schedule(options: { at: number; title: string; body: string }): Promise<{ exact: boolean }>
  cancel(): Promise<void>
  stop(): Promise<void>
}

const TimerAlarm = registerPlugin<TimerAlarmPlugin>('TimerAlarm')

/** האתר רץ בתוך אפליקציית האנדרואיד, שיש בה את השעון המעורר. */
export const hasNativeAlarm = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TimerAlarm')

export function scheduleNativeAlarm(endAt: number, label: string | null) {
  void TimerAlarm.schedule({
    at: endAt,
    title: 'הזמן נגמר! ⏰',
    body: label ? `הטיימר של ${label} הסתיים.` : 'הטיימר הסתיים.',
  }).catch(() => {})
}

/** ביטול צלצול מתוזמן, ועצירה אם הוא כבר מצלצל. */
export function cancelNativeAlarm() {
  void TimerAlarm.cancel().catch(() => {})
  void TimerAlarm.stop().catch(() => {})
}
