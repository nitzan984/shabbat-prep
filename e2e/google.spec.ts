import { expect, test, type Page } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING } from './support'

const openSettings = (page: Page) => page.getByRole('button', { name: 'הגדרות ושיתוף' }).click()
const section = (page: Page) => page.getByRole('region', { name: 'יומן גוגל' })

test.describe('יומן גוגל בהגדרות', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
  })

  test('לא מחובר: כפתור חיבור שמעביר לגוגל עם קוד חד־פעמי', async ({ page }) => {
    const calls = await mockBackend(page)
    // במקום הפונקציה האמיתית: רק בודקים לאן עברנו
    let target = ''
    await page.route('**/functions/v1/google-auth**', (route) => {
      target = route.request().url()
      return route.fulfill({ body: 'google' })
    })
    await page.goto('/#/week')
    await openSettings(page)

    await expect(section(page).getByText(/יופיעו ביומן "הבית שלנו" בגוגל/)).toBeVisible()
    await section(page).getByRole('button', { name: 'חיבור לגוגל' }).click()
    await expect.poll(() => target).toContain('/functions/v1/google-auth?state=test-state')
    expect(calls.some((c) => c.path === 'rpc/google_connect_start')).toBe(true)
  })

  test('מחובר: חשבון, זמן הסנכרון, מה שנשאר רק בגוגל, וניתוק', async ({ page }) => {
    const calls = await mockBackend(page, {
      google: {
        email: 'family@example.com',
        status: 'active',
        last_synced_at: new Date(SUNDAY_MORNING.getTime() - 2 * 60_000).toISOString(),
        last_error: null,
        skipped: 2,
      },
    })
    await page.goto('/#/week')
    await openSettings(page)

    await expect(section(page).getByText('family@example.com')).toBeVisible()
    await expect(section(page).getByText(/סונכרן לפני 2 דק׳/)).toBeVisible()
    await expect(section(page).getByText(/2 פריטים בגוגל נשארו רק שם/)).toBeVisible()

    await section(page).getByRole('button', { name: 'סנכרון עכשיו' }).click()
    await expect(page.getByText('מסנכרנים עם גוגל…')).toBeVisible()
    expect(calls.some((c) => c.path === 'rpc/google_sync_now')).toBe(true)

    page.once('dialog', (dialog) => dialog.accept())
    await section(page).getByRole('button', { name: 'ניתוק' }).click()
    await expect(page.getByText('היומן נותק מגוגל')).toBeVisible()
    expect(calls.some((c) => c.path === 'rpc/google_disconnect')).toBe(true)
  })

  test('גוגל ביטל את הגישה: הודעה וכפתור התחברות מחדש', async ({ page }) => {
    await mockBackend(page, {
      google: { email: 'family@example.com', status: 'reconnect', last_synced_at: null, last_error: null, skipped: 0 },
    })
    await page.goto('/#/week')
    await openSettings(page)
    await expect(section(page).getByText(/הגישה לגוגל בוטלה/)).toBeVisible()
    await expect(section(page).getByRole('button', { name: 'התחברות מחדש' })).toBeVisible()
  })

  test('חזרה מגוגל: הודעה, והכתובת מתנקה', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/week?google=connected')
    await expect(page.getByText(/היומן מחובר לגוגל/)).toBeVisible()
    await expect(page).toHaveURL(/#\/week$/)
  })
})
