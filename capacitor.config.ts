import type { CapacitorConfig } from '@capacitor/cli'

/**
 * אפליקציית האנדרואיד: מעטפת שפותחת את האתר החי, כך שכל עדכון לאתר מגיע גם לאפליקציה
 * בלי APK חדש. מה שהאתר לא יכול לעשות (שעון מעורר שמצלצל גם כשהאפליקציה סגורה ובמצב שקט)
 * נמצא בקוד הנייטיב ב־android/app/src/main/java/app/shabbatprep/.
 */
const config: CapacitorConfig = {
  appId: 'app.shabbatprep',
  appName: 'מכינים שבת',
  webDir: 'dist',
  server: {
    url: 'https://shabbat-prep-two.vercel.app',
    androidScheme: 'https',
    allowNavigation: ['shabbat-prep-two.vercel.app'],
  },
  android: {
    backgroundColor: '#1e1b4b',
  },
}

export default config
