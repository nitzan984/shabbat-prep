import { expect, test, type Page } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING } from './support'

/** האזור של היום שנבחר (יש גם רשימת "חודש קדימה" שמראה את אותם חוגים). */
const selectedDay = (page: Page) =>
  page.getByRole('region').filter({ has: page.getByRole('heading', { name: 'חוגים ואירועים' }) })

const pickDay = (page: Page, name: RegExp) => page.getByRole('group', { name: 'בחירת יום' }).getByRole('button', { name }).click()

test.describe('מסך השבוע', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/week')
    // היומן נפתח בתצוגת יום; הבדיקות האלה על תצוגת השבוע
    await page.getByRole('group', { name: 'תצוגה' }).getByRole('button', { name: 'שבוע' }).click()
  })

  test('כל בני המשפחה בשורת הסינון, כולל ניסן ותמר', async ({ page }) => {
    const filter = page.getByRole('group', { name: 'של מי' })
    await expect(filter.getByRole('button')).toHaveText(['כולם', 'שיר', 'מיכל', 'איתן', 'עמית', 'אצ׳ם', 'ניסן', 'תמר'])
  })

  test('החוגים מופיעים ביום שלהם', async ({ page }) => {
    // היום ראשון: שיעור המחוננים של שיר
    await expect(selectedDay(page).getByRole('button', { name: /18:45 שיעור מחוננים שיר/ })).toBeVisible()

    await pickDay(page, /^יום שני 30 בנובמבר/)
    await expect(selectedDay(page).getByRole('button', { name: /17:15 חוג אלקטרוניקה עמית/ })).toBeVisible()

    await pickDay(page, /^יום שלישי 1 בדצמבר/)
    await expect(selectedDay(page).getByRole('button', { name: /16:00 שיעור גיטרה איתן/ })).toBeVisible()
    await expect(selectedDay(page).getByRole('button', { name: /20:00 שיעור תורה אצ׳ם/ })).toBeVisible()

    await pickDay(page, /^יום רביעי 2 בדצמבר/)
    await expect(selectedDay(page).getByRole('button', { name: /שיעור פסנתר/ })).toHaveCount(2)
  })

  test('סינון לפי אדם מראה רק את החוגים שלו', async ({ page }) => {
    await pickDay(page, /^יום שלישי 1 בדצמבר/)
    await page.getByRole('group', { name: 'של מי' }).getByRole('button', { name: 'אצ׳ם' }).click()

    await expect(selectedDay(page).getByRole('button', { name: /שיעור תורה/ })).toBeVisible()
    await expect(selectedDay(page).getByRole('button', { name: /שיעור גיטרה/ })).toHaveCount(0)
  })
})
