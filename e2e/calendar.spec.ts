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

  test('הלשונית נקראת יומן ונפתחת בתצוגת יום, על היום', async ({ page }) => {
    await expect(page.getByRole('link', { name: /יומן/ })).toBeVisible()
    await expect(views(page).getByRole('button', { name: 'יום' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: /^היום.*29 בנובמבר.*י״ט בכסלו/ })).toBeVisible()
    await expect(dayPanel(page).getByRole('button', { name: /18:45 שיעור מחוננים שיר/ })).toBeVisible()
  })

  test('תצוגת יום: חצים ליום הבא והקודם, וחזרה להיום', async ({ page }) => {
    await page.getByRole('button', { name: 'היום הבא' }).click()
    await expect(page.getByRole('heading', { name: /^מחר.*30 בנובמבר/ })).toBeVisible()
    await expect(dayPanel(page).getByRole('button', { name: /17:15 חוג אלקטרוניקה עמית/ })).toBeVisible()

    await page.getByRole('button', { name: 'היום הבא' }).click()
    await expect(page.getByRole('heading', { name: /^יום שלישי.*1 בדצמבר/ })).toBeVisible()
    await expect(dayPanel(page).getByRole('button', { name: /שיעור (גיטרה|תורה)/ })).toHaveCount(2)

    await page.getByRole('button', { name: 'חזרה להיום' }).click()
    await expect(page.getByRole('heading', { name: /^היום/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'חזרה להיום' })).toHaveCount(0)

    await page.getByRole('button', { name: 'היום הקודם' }).click()
    await expect(page.getByRole('heading', { name: /^אתמול.*28 בנובמבר/ })).toBeVisible()
  })

  test('תצוגת יום: החלקה ימינה עוברת ליום הבא, שמאלה ליום הקודם', async ({ page }) => {
    const swipe = (dx: number) =>
      dayPanel(page).evaluate((el, dx) => {
        const rect = el.getBoundingClientRect()
        const at = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: rect.top + 40 })
        const x0 = rect.left + rect.width / 2
        el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [at(x0)], changedTouches: [at(x0)] }))
        el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [at(x0 + dx)] }))
      }, dx)

    await swipe(120)
    await expect(page.getByRole('heading', { name: /^מחר/ })).toBeVisible()
    await swipe(-120)
    await swipe(-120)
    await expect(page.getByRole('heading', { name: /^אתמול/ })).toBeVisible()
    // תנועה קטנה לא מזיזה
    await swipe(20)
    await expect(page.getByRole('heading', { name: /^אתמול/ })).toBeVisible()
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

  test('כל פתיחה של האפליקציה מתחילה שוב ביום של היום', async ({ page }) => {
    await views(page).getByRole('button', { name: 'שנה' }).click()
    // בתוך אותה פתיחה התצוגה נשמרת במעבר בין לשוניות
    await page.getByRole('link', { name: /טיימר/ }).click()
    await page.getByRole('link', { name: /יומן/ }).click()
    await expect(views(page).getByRole('button', { name: 'שנה' })).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(views(page).getByRole('button', { name: 'יום' })).toHaveAttribute('aria-pressed', 'true')
  })
})
