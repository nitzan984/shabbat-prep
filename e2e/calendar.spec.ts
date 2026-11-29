import { expect, test, type Page } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING } from './support'

const views = (page: Page) => page.getByRole('group', { name: 'תצוגה' })
const monthDays = (page: Page) => page.getByRole('group', { name: 'ימי החודש' })
const dayPanel = (page: Page) =>
  page.getByRole('region').filter({ has: page.getByRole('heading', { name: 'חוגים ואירועים' }) })

test.describe('יומן: שבוע, חודש ושנה', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/week')
  })

  test('הלשונית נקראת יומן ונפתחת בתצוגת שבוע', async ({ page }) => {
    await expect(page.getByRole('link', { name: /יומן/ })).toBeVisible()
    await expect(views(page).getByRole('button', { name: 'שבוע' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('group', { name: 'בחירת יום' })).toBeVisible()
  })

  test('תצוגת חודש: תאריך עברי, ספירת חוגים, ופרטי היום בלחיצה', async ({ page }) => {
    await views(page).getByRole('button', { name: 'חודש' }).click()
    await expect(page.getByRole('heading', { name: /נובמבר 2026.*חשוון–כסלו תשפ״ז/ })).toBeVisible()

    // היום (29.11) נבחר: י״ט בכסלו, עם שיעור המחוננים של שיר
    const today = monthDays(page).getByRole('button', { name: /^יום ראשון 29 בנובמבר/ })
    await expect(today).toHaveAttribute('aria-pressed', 'true')
    await expect(today).toHaveAccessibleName(/י״ט בכסלו, היום, 1 חוג או אירוע/)

    await page.getByRole('button', { name: 'החודש הבא' }).click()
    await expect(page.getByRole('heading', { name: /דצמבר 2026/ })).toBeVisible()

    const wednesday = monthDays(page).getByRole('button', { name: /^יום רביעי 2 בדצמבר/ })
    await expect(wednesday).toHaveAccessibleName(/2 חוגים ואירועים/)
    await wednesday.click()
    await expect(dayPanel(page).getByRole('heading', { name: /יום רביעי, 2 בדצמבר/ })).toBeVisible()
    await expect(dayPanel(page).getByRole('button', { name: /שיעור פסנתר/ })).toHaveCount(2)
  })

  test('הסינון "של מי" חל גם על תצוגת החודש', async ({ page }) => {
    await views(page).getByRole('button', { name: 'חודש' }).click()
    await page.getByRole('button', { name: 'החודש הבא' }).click()
    await page.getByRole('group', { name: 'של מי' }).getByRole('button', { name: 'אצ׳ם' }).click()

    await expect(monthDays(page).getByRole('button', { name: /^יום שלישי 1 בדצמבר/ })).toHaveAccessibleName(/1 חוג או אירוע/)
    await expect(monthDays(page).getByRole('button', { name: /^יום רביעי 2 בדצמבר/ })).not.toHaveAccessibleName(/חוג/)
  })

  test('תצוגת שנה: 12 חודשים, ולחיצה על חודש פותחת אותו', async ({ page }) => {
    await views(page).getByRole('button', { name: 'שנה' }).click()
    const months = page.getByRole('list').filter({ has: page.getByRole('button', { name: /^נובמבר 2026/ }) })
    await expect(months.getByRole('button')).toHaveCount(12)
    await expect(months.getByRole('button').last()).toHaveAccessibleName(/^אוקטובר 2027/)

    await page.getByRole('button', { name: /^מרץ 2027/ }).click()
    await expect(views(page).getByRole('button', { name: 'חודש' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: /מרץ 2027.*אדר ב׳/ })).toBeVisible()
  })

  test('התצוגה האחרונה נשמרת במכשיר', async ({ page }) => {
    await views(page).getByRole('button', { name: 'שנה' }).click()
    await page.reload()
    await expect(views(page).getByRole('button', { name: 'שנה' })).toHaveAttribute('aria-pressed', 'true')
  })
})
