import { expect, test } from '@playwright/test'
import { mockBackend, SUNDAY_MORNING } from './support'

test.describe('טיימר בטלפון', () => {
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [412, 915],
  ]) {
    test(`נכנס כולו במסך ${width}×${height}, בלי גלילה`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await mockBackend(page)
      await page.goto('/#/timer')

      await expect(page.getByRole('timer')).toBeVisible()
      // הסרגל העליון משנה גובה כשהנתונים נטענים, ומסך הטיימר מתיישר אחריו
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight))
        .toBeLessThanOrEqual(0)
      const layout = await page.evaluate(() => ({
        verticalScroll: document.documentElement.scrollHeight - innerHeight,
        horizontalScroll: document.documentElement.scrollWidth - innerWidth,
        formBottom: document.querySelector('.inline-form')!.getBoundingClientRect().bottom,
        navTop: document.querySelector('.app-nav')!.getBoundingClientRect().top,
        ring: document.querySelector('.timer__ring')!.getBoundingClientRect().width,
      }))
      expect(layout.verticalScroll).toBeLessThanOrEqual(0)
      expect(layout.horizontalScroll).toBeLessThanOrEqual(0)
      expect(layout.formBottom).toBeLessThanOrEqual(layout.navTop)
      expect(layout.ring).toBeGreaterThanOrEqual(110)
    })
  }

  test('הספרות לא יוצאות מהעיגול בטלפון קטן', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await mockBackend(page)
    await page.goto('/#/timer')
    const fits = await page.evaluate(() => {
      const ring = document.querySelector('.timer__ring')!.getBoundingClientRect()
      const time = document.querySelector('.timer__time')!.getBoundingClientRect()
      return time.left >= ring.left && time.right <= ring.right
    })
    expect(fits).toBe(true)
  })

  test('רץ עד הסוף, מצלצל ונעצר', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/timer')

    await page.getByRole('button', { name: '5 דק׳', exact: true }).click()
    await expect(page.getByRole('timer')).toHaveText('05:00')
    await page.clock.runFor(61_000)
    await expect(page.getByRole('timer')).toHaveText('03:59')

    // בזמן ריצה האפליקציה מופיעה בפקדי המדיה של הטלפון (כך היא נשארת ערה ברקע)
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing')

    await page.clock.fastForward('04:01')
    const alarm = page.getByRole('alertdialog')
    await expect(alarm).toContainText('הזמן נגמר!')

    await alarm.getByRole('button', { name: 'עצירה' }).click()
    await expect(alarm).toBeHidden()
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('none')
  })

  test('השהיה והמשך שומרים על הזמן שנשאר', async ({ page }) => {
    await page.clock.install({ time: SUNDAY_MORNING })
    await mockBackend(page)
    await page.goto('/#/timer')

    await page.getByRole('button', { name: '10 דק׳', exact: true }).click()
    await page.clock.runFor(30_000)
    await page.getByRole('button', { name: 'השהיה' }).click()
    await page.clock.runFor(5 * 60_000)
    await expect(page.getByRole('timer')).toHaveText('09:30')
    await page.getByRole('button', { name: 'המשך' }).click()
    await page.clock.runFor(30_000)
    await expect(page.getByRole('timer')).toHaveText('09:00')
  })
})
