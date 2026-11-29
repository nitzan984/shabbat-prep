import { describe, expect, it } from 'vitest'
import { parseReadings, stripNiqqud } from './hebrew'
import { DEFAULT_MODES, isShown, routeShown } from '../hooks/useSections'
import { familySurname, familyTitle } from './family'
import { gematria, hebrewDate, hebrewMonthsSpan } from './hebrewDate'
import { addDays, addMonths, formatCountdown, israelDay, lastOfMonth, monthGrid, monthsBetween } from './time'
import { resolveFriday, shabbatPhase } from './week'

const at = (iso: string) => Date.parse(iso)

describe('israelDay', () => {
  it('uses Israel time, not UTC', () => {
    // 23:30 UTC on Friday is already Saturday 01:30 in Israel
    expect(israelDay(at('2026-11-27T23:30:00Z'))).toEqual({ iso: '2026-11-28', weekday: 6 })
    expect(israelDay(at('2026-11-27T10:00:00+02:00'))).toEqual({ iso: '2026-11-27', weekday: 5 })
  })
})

describe('resolveFriday', () => {
  const havdalah = '2026-11-28T17:16:00+02:00'
  const friday = (now: string) => resolveFriday(at(now), israelDay(at(now)), havdalah)

  it('Sunday to Friday → the coming Friday', () => {
    expect(friday('2026-11-22T09:00:00+02:00').friday).toBe('2026-11-27')
    expect(friday('2026-11-26T09:00:00+02:00').friday).toBe('2026-11-27')
    expect(friday('2026-11-27T20:00:00+02:00').friday).toBe('2026-11-27')
  })
  it('Saturday before havdalah → yesterday', () => {
    expect(friday('2026-11-28T17:15:00+02:00')).toEqual({ friday: '2026-11-27', isMotzaeiShabbat: false })
  })
  it('Saturday after havdalah → next Friday', () => {
    expect(friday('2026-11-28T17:16:00+02:00')).toEqual({ friday: '2026-12-04', isMotzaeiShabbat: true })
  })
  it('Saturday with no data yet stays on yesterday', () => {
    const now = at('2026-11-28T20:00:00+02:00')
    expect(resolveFriday(now, israelDay(now), undefined).friday).toBe('2026-11-27')
  })
})

describe('shabbatPhase', () => {
  const candles = '2026-11-27T16:16:00+02:00'
  const havdalah = '2026-11-28T17:16:00+02:00'
  it('moves before → shabbat → after', () => {
    expect(shabbatPhase(at('2026-11-27T16:15:00+02:00'), candles, havdalah, false)).toBe('before')
    expect(shabbatPhase(at('2026-11-27T16:16:00+02:00'), candles, havdalah, false)).toBe('shabbat')
    expect(shabbatPhase(at('2026-11-28T18:00:00+02:00'), candles, havdalah, false)).toBe('after')
    expect(shabbatPhase(at('2026-11-28T18:00:00+02:00'), candles, havdalah, true)).toBe('after')
  })
})

describe('formatCountdown', () => {
  const MIN = 60_000
  it('formats each range', () => {
    expect(formatCountdown(3 * 60 * MIN + 12 * MIN)).toBe('עוד 3:12 שעות')
    expect(formatCountdown(8 * MIN + 41_000)).toBe('עוד 08:41 דקות')
    expect(formatCountdown(26 * 60 * MIN)).toBe('עוד יום ו־2 שעות')
    expect(formatCountdown(49 * 60 * MIN)).toBe('עוד יומיים ו־שעה')
    expect(formatCountdown(4 * 24 * 60 * MIN + 5 * 60 * MIN)).toBe('עוד 4 ימים ו־5 שעות')
  })
})

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-11-27', 7)).toBe('2026-12-04')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-11-27', -6)).toBe('2026-11-21')
  })
})

describe('hebrew', () => {
  it('strips niqqud but keeps geresh and gershayim', () => {
    expect(stripNiqqud('י״ח בְּכִסְלֵו תשפ״ז')).toBe('י״ח בכסלו תשפ״ז')
    expect(stripNiqqud('א׳')).toBe('א׳')
  })
  it('translates book names and drops English notes', () => {
    expect(parseReadings('Genesis 37:1-40:23; Numbers 7:1-17')).toEqual([
      { book: 'בראשית', ref: '37:1-40:23' },
      { book: 'במדבר', ref: '7:1-17' },
    ])
    expect(parseReadings('II Kings 11:17-12:17 | Shabbat Shekalim')).toEqual([
      { book: 'מלכים ב׳', ref: '11:17-12:17' },
    ])
    expect(parseReadings('Song of Songs 1:1-8:14')).toEqual([{ book: 'שיר השירים', ref: '1:1-8:14' }])
  })
})

describe('month helpers', () => {
  it('moves between months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2026-11', 11)).toBe('2027-10')
    expect(monthsBetween('2026-11', '2027-10')).toBe(11)
    expect(monthsBetween('2026-11', '2026-10')).toBe(-1)
  })

  it('knows the last day, including leap February', () => {
    expect(lastOfMonth('2026-11')).toBe('2026-11-30')
    expect(lastOfMonth('2027-02')).toBe('2027-02-28')
    expect(lastOfMonth('2028-02')).toBe('2028-02-29')
  })

  it('lays out a month from Sunday to Saturday', () => {
    // נובמבר 2026 מתחיל בראשון: 5 שבועות, בלי ריפוד בהתחלה
    const november = monthGrid('2026-11')
    expect(november).toHaveLength(5)
    expect(november[0][0]).toBe('2026-11-01')
    expect(november[4]).toEqual(['2026-11-29', '2026-11-30', null, null, null, null, null])

    // אוגוסט 2026 מתחיל בשבת: 6 שבועות, היום הראשון בעמודה האחרונה
    const august = monthGrid('2026-08')
    expect(august).toHaveLength(6)
    expect(august[0]).toEqual([null, null, null, null, null, null, '2026-08-01'])
    expect(august.flat().filter(Boolean)).toHaveLength(31)
  })
})

describe('hebrewDate', () => {
  it('writes numbers in Hebrew letters', () => {
    expect(gematria(1)).toBe('א׳')
    expect(gematria(15)).toBe('ט״ו')
    expect(gematria(16)).toBe('ט״ז')
    expect(gematria(19)).toBe('י״ט')
    expect(gematria(30)).toBe('ל׳')
    expect(gematria(787)).toBe('תשפ״ז')
    expect(gematria(786)).toBe('תשפ״ו')
  })

  it('converts a civil date', () => {
    expect(hebrewDate('2026-11-29')).toEqual({ day: 19, dayLabel: 'י״ט', month: 'כסלו', year: 5787, yearLabel: 'תשפ״ז' })
    // תשפ״ז מעוברת: שני חודשי אדר
    expect(hebrewDate('2027-02-15').month).toBe('אדר א׳')
    expect(hebrewDate('2027-03-15').month).toBe('אדר ב׳')
  })

  it('names the Hebrew months a civil month covers', () => {
    expect(hebrewMonthsSpan('2026-12')).toBe('כסלו–טבת תשפ״ז')
    // ראש השנה תשפ״ז: 12.9.2026
    expect(hebrewMonthsSpan('2026-09')).toBe('אלול תשפ״ו–תשרי תשפ״ז')
  })
})

describe('familyTitle', () => {
  it('adds "משפחת" to a surname, keeps full names, and hides the placeholder', () => {
    expect(familyTitle('כהן')).toBe('משפחת כהן')
    expect(familyTitle('  בן   דוד ')).toBe('משפחת בן דוד')
    expect(familyTitle('משפחת לוי')).toBe('משפחת לוי')
    expect(familyTitle('בית אבא')).toBe('בית אבא')
    expect(familyTitle('המשפחה')).toBeNull()
    expect(familyTitle('')).toBeNull()
    expect(familyTitle(null)).toBeNull()
  })

  it('shows only the surname in the edit field', () => {
    expect(familySurname('משפחת לוי')).toBe('לוי')
    expect(familySurname('כהן')).toBe('כהן')
    expect(familySurname('המשפחה')).toBe('')
  })
})

describe('sections by weekday', () => {
  const modes = { ...DEFAULT_MODES }

  it('shows Shabbat and recipes only on Thursday and Friday by default', () => {
    const shownOn = (weekday: number) =>
      (['shabbat', 'tasks', 'week', 'recipes', 'timer'] as const).filter((r) => routeShown(r, modes, weekday))
    expect(shownOn(0)).toEqual(['tasks', 'week', 'timer'])
    expect(shownOn(4)).toEqual(['shabbat', 'tasks', 'week', 'recipes', 'timer'])
    expect(shownOn(5)).toEqual(['shabbat', 'tasks', 'week', 'recipes', 'timer'])
    expect(shownOn(6)).toEqual(['tasks', 'week', 'timer'])
  })

  it('always shows the calendar, even if everything else is hidden', () => {
    const none = { shabbat: 'hidden', tasks: 'hidden', recipes: 'hidden', timer: 'hidden' } as const
    expect(routeShown('week', none, 3)).toBe(true)
    expect(routeShown('timer', none, 3)).toBe(false)
    expect(isShown('always', 2)).toBe(true)
  })
})
