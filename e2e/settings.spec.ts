import { expect, test } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING } from './support'

const openSettings = async (page: import('@playwright/test').Page) => {
  await page.getByRole('button', { name: 'הגדרות ושיתוף' }).click()
  return page.getByRole('dialog', { name: 'הגדרות' })
}

test.describe('גרסה ועדכונים', () => {
  test('בגרסה העדכנית אין פס עדכון, והגרסה מופיעה בהגדרות', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/timer')
    await page.clock.runFor(6_000)

    await expect(page.getByText('יש גרסה חדשה')).toBeHidden()
    const settings = await openSettings(page)
    await expect(settings.getByText(/^גרסה [0-9a-f]{7}/)).toBeVisible()
  })

  test('כשיוצאת גרסה חדשה מופיע פס עם רענון', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.route('**/version.json*', (route) => route.fulfill({ json: { id: 'a-newer-build' } }))
    await page.goto('/#/timer')
    await page.clock.runFor(6_000)

    const banner = page.locator('.update-banner')
    await expect(banner).toContainText('יש גרסה חדשה')
    await expect(banner.getByRole('button', { name: 'רענון' })).toBeVisible()

    await banner.getByRole('button', { name: 'אחר כך' }).click()
    await expect(banner).toBeHidden()
  })
})

test.describe('תזכורות לחוגים ואירועים', () => {
  test('בלי חיבור למשפחה אין הגדרת תזכורות', async ({ page }) => {
    await mockBackend(page, { family: false })
    await page.goto('/#/timer')
    const settings = await openSettings(page)
    await expect(settings.getByText('תזכורות לחוגים ואירועים')).toBeHidden()
  })

  test('כבויות: מוצג כפתור הפעלה', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/timer')
    const settings = await openSettings(page)
    await expect(settings.getByText('תזכורות לחוגים ואירועים')).toBeVisible()
    await expect(settings.getByRole('button', { name: 'הפעלת תזכורות' })).toBeVisible()
  })

  test('פועלות: בוחרים כמה זמן לפני ועל מי', async ({ page }) => {
    await mockBackend(page, { reminders: { enabled: true, people: ['shir'], leadMinutes: 15 } })
    await page.goto('/#/timer')
    const settings = await openSettings(page)

    const lead = settings.getByRole('group', { name: 'כמה זמן לפני' })
    await expect(lead.getByRole('button', { name: '15 דק׳' })).toHaveAttribute('aria-pressed', 'true')
    await lead.getByRole('button', { name: 'שעה' }).click()
    await expect(lead.getByRole('button', { name: 'שעה' })).toHaveAttribute('aria-pressed', 'true')

    const people = settings.getByRole('group', { name: 'על מי' })
    await expect(people.getByRole('button')).toHaveText(['כולם', 'שיר', 'מיכל', 'איתן', 'עמית', 'אצ׳ם', 'ניסן', 'תמר'])
    await expect(people.getByRole('button', { name: 'שיר' })).toHaveAttribute('aria-pressed', 'true')
    await people.getByRole('button', { name: 'אצ׳ם' }).click()
    await expect(people.getByRole('button', { name: 'אצ׳ם' })).toHaveAttribute('aria-pressed', 'true')

    // ההעדפות נשמרות במכשיר
    await page.reload()
    const again = await openSettings(page)
    await expect(again.getByRole('group', { name: 'כמה זמן לפני' }).getByRole('button', { name: 'שעה' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

test.describe('אפליקציית אנדרואיד', () => {
  test('בטלפון אנדרואיד יש קישור להורדת ה־APK האחרון', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/timer')
    const settings = await openSettings(page)
    const link = settings.getByRole('link', { name: 'הורדת האפליקציה (APK)' })
    await expect(link).toHaveAttribute(
      'href',
      'https://github.com/nitzan984/shabbat-prep/releases/latest/download/shabbat-prep.apk',
    )
  })
})
