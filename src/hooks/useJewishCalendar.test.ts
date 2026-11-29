import { describe, expect, it } from 'vitest'
import type { DayNote } from '../services/hebcal'
import { dayTone, notableNames } from './useJewishCalendar'

const note = (title: string, kind: DayNote['kind'] = 'holiday', yomtov = false): DayNote => ({
  date: '2027-04-22',
  kind,
  title,
  yomtov,
})

describe('notableNames', () => {
  it('collapses multi-day holidays and drops eves, Rosh Chodesh and parashot', () => {
    const names = notableNames([
      note('ערב פסח'),
      note('פסח א׳', 'holiday', true),
      note('פסח ב׳ (חול המועד)'),
      note('פסח ז׳', 'holiday', true),
      note('חנוכה: א׳ נר'),
      note('חנוכה: ח׳ נרות'),
      note('ראש השנה 5788', 'holiday', true),
      note('ט״ו בשבט'),
      note('עשרה בטבת', 'fast'),
      note('יום העצמאות', 'national'),
      note('ראש חודש טבת', 'roshchodesh'),
      note('פרשת וישב', 'parasha'),
    ])
    expect(names).toEqual(['פסח', 'חנוכה', 'ראש השנה', 'ט״ו בשבט', 'עשרה בטבת', 'יום העצמאות'])
  })
})

describe('dayTone', () => {
  it('picks the strongest mark of the day; a parasha alone does not color it', () => {
    expect(dayTone([note('ראש חודש טבת', 'roshchodesh'), note('חנוכה: ז׳ נרות')])).toBe('holiday')
    expect(dayTone([note('פסח א׳', 'holiday', true), note('פרשת צו', 'parasha')])).toBe('yomtov')
    expect(dayTone([note('פרשת וישב', 'parasha')])).toBeNull()
  })
})
