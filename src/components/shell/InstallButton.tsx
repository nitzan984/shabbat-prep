import { hasNativeAlarm } from '../../lib/nativeAlarm'
import { promptInstall, useInstallState } from '../../lib/pwa'
import { Icon } from '../ui/Icon'

/** ה־APK האחרון מ־GitHub Releases (נבנה ב־.github/workflows/android.yml) */
export const APK_URL = 'https://github.com/nitzan984/shabbat-prep/releases/latest/download/shabbat-prep.apk'

const isAndroid = () => /android/i.test(navigator.userAgent)

/** אפליקציית אנדרואיד מלאה: הטיימר מצלצל גם כשהיא סגורה ובמצב שקט. */
function AndroidApp() {
  return (
    <div className="android-app">
      <p>
        <strong>אפליקציית אנדרואיד מלאה:</strong> הטיימר מצלצל כמו שעון מעורר, גם כשהאפליקציה סגורה וגם כשהטלפון על שקט.
      </p>
      <a className="btn btn--soft btn--wide" href={APK_URL}>
        <Icon name="download" size={22} />
        הורדת האפליקציה (APK)
      </a>
      <p className="sheet__hint">אחרי ההורדה פותחים את הקובץ ומאשרים התקנה ממקור לא מוכר. מתקינים פעם אחת, והעדכונים מגיעים לבד.</p>
    </div>
  )
}

/** כפתור התקנה (אנדרואיד), הוראות (אייפון), או "כבר מותקן". */
export function InstallButton() {
  const state = useInstallState()

  if (hasNativeAlarm()) {
    return <p>זו אפליקציית האנדרואיד. הטיימר מצלצל כאן גם כשהאפליקציה סגורה וגם במצב שקט.</p>
  }

  if (state === 'installed') {
    return (
      <>
        <p>האפליקציה מותקנת במכשיר הזה.</p>
        {isAndroid() && <AndroidApp />}
      </>
    )
  }
  if (state === 'available') {
    return (
      <>
        <p>מתקינים פעם אחת, והאפליקציה נפתחת מהמסך הראשי במסך מלא, גם בלי קליטה.</p>
        <button type="button" className="btn btn--accent btn--wide" onClick={() => void promptInstall()}>
          <Icon name="download" size={22} />
          התקנת האפליקציה
        </button>
        {isAndroid() && <AndroidApp />}
      </>
    )
  }
  if (state === 'ios') {
    return <p>באייפון: לוחצים על כפתור השיתוף בספארי, ואז "הוספה למסך הבית".</p>
  }
  return (
    <>
      <p>בטלפון אנדרואיד: פותחים את האתר ב־Chrome, ובתפריט (שלוש הנקודות) בוחרים "התקנת אפליקציה".</p>
      <AndroidApp />
    </>
  )
}
