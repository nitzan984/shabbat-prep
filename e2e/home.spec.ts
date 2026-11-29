import { expect, test, type Page } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING, THURSDAY_MORNING } from './support'

const nav = (page: Page) => page.getByRole('navigation', { name: 'ניווט ראשי' })
const openSettings = (page: Page) => page.getByRole('button', { name: 'הגדרות ושיתוף' }).click()
const settings = (page: Page) => page.getByRole('dialog', { name: 'הגדרות' })

test.describe('הבית שלנו: לשוניות לפי ימים', () => {
  test('ביום ראשון: בלי שבת ומתכונים, בלי ספירה, ובכותרת התאריך של היום', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/')

    await expect(nav(page).getByRole('link')).toHaveText(['משימות', 'יומן', 'טיימר'])
    await expect(nav(page).getByRole('link', { name: 'יומן' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText(/להדלקת נרות/)).toHaveCount(0)
    await expect(page.getByText('יום ראשון · י״ט בכסלו תשפ״ז')).toBeVisible()
  })

  test('ביום חמישי: כל הלשוניות, והאפליקציה נפתחת על השבת', async ({ page }) => {
    await page.clock.install({ time: THURSDAY_MORNING })
    await mockBackend(page)
    await page.goto('/')

    await expect(nav(page).getByRole('link')).toHaveText(['שבת', 'משימות', 'יומן', 'מתכונים', 'טיימר'])
    await expect(nav(page).getByRole('link', { name: 'שבת' })).toHaveAttribute('aria-current', 'page')
  })

  test('קישור ללשונית מוסתרת פותח את היומן', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/recipes')

    await expect(nav(page).getByRole('link', { name: 'יומן' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('group', { name: 'תצוגה' })).toBeVisible()
  })

  test('בהגדרות: מתכונים "תמיד" מוסיף את הלשונית מיד, וטיימר "מוסתר" מוריד אותה', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/week')

    await openSettings(page)
    await settings(page).getByRole('group', { name: 'מתכונים' }).getByRole('button', { name: 'תמיד' }).click()
    await settings(page).getByRole('group', { name: 'טיימר' }).getByRole('button', { name: 'מוסתר' }).click()
    await expect(settings(page).getByRole('group', { name: 'טיימר' }).getByRole('button', { name: 'מוסתר' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.keyboard.press('Escape')

    await expect(nav(page).getByRole('link')).toHaveText(['משימות', 'יומן', 'מתכונים'])
    // נשמר במכשיר
    await page.reload()
    await expect(nav(page).getByRole('link')).toHaveText(['משימות', 'יומן', 'מתכונים'])
  })
})

test.describe('הבית שלנו: שם המשפחה', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
  })

  test('הכותרת היא שם המשפחה, ואפשר לשנות אותו בהגדרות', async ({ page }) => {
    const calls = await mockBackend(page)
    await page.goto('/#/week')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('משפחת בדיקה')

    await openSettings(page)
    const field = settings(page).getByRole('textbox', { name: 'שם המשפחה' })
    await expect(field).toHaveValue('בדיקה')
    await field.fill('כהן')
    await settings(page).getByRole('button', { name: 'שמירה' }).click()
    await expect(page.getByText('שם המשפחה נשמר')).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('משפחת כהן')
    expect(calls.find((c) => c.path === 'rpc/set_family_name')?.body).toEqual({ p_name: 'כהן' })
  })

  test('בלי חיבור למשפחה הכותרת היא "הבית שלנו"', async ({ page }) => {
    await mockBackend(page, { family: false })
    await page.goto('/#/week')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('הבית שלנו')
  })
})
