import { defineConfig, devices } from '@playwright/test'

/**
 * בדיקות קצה לקצה על ה־build האמיתי (vite preview), בגודל טלפון.
 * השרת (Supabase), Hebcal ו־Open-Meteo מוחלפים בנתונים קבועים (e2e/support.ts),
 * כך שהבדיקות לא נוגעות בנתונים של המשפחה ולא תלויות ברשת.
 *
 * מקומית: pnpm build && pnpm test:e2e
 * אם הדפדפן של Playwright לא מותקן, PW_CHROMIUM_PATH מצביע על Chromium קיים.
 */
const PORT = 4173

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Pixel 7'],
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    // בלי service worker: אחרת המטמון שלו משפיע על הבדיקות
    serviceWorkers: 'block',
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
})
