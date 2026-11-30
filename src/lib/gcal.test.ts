import { describe, expect, it } from 'vitest'
import {
  fromGoogle,
  fromLocal,
  mergeFromGoogle,
  parseRecurrence,
  parseTitle,
  toGoogle,
  toLocal,
  type EventFields,
} from '../../supabase/functions/_shared/gcal.ts'

const base: EventFields = {
  title: 'חוג פסנתר',
  person: 'shir',
  kind: 'event',
  date: '2026-12-01',
  start_time: '16:00:00',
  end_time: '17:30:00',
  repeat: 'none',
  repeat_until: null,
  skip_dates: [],
  notes: null,
}

describe('Israel time', () => {
  it('converts both ways, including daylight saving', () => {
    // חורף: UTC+2
    expect(new Date(fromLocal('2026-12-01', '16:00')).toISOString()).toBe('2026-12-01T14:00:00.000Z')
    // קיץ: UTC+3
    expect(new Date(fromLocal('2027-06-01', '16:00')).toISOString()).toBe('2027-06-01T13:00:00.000Z')
    expect(toLocal(Date.parse('2027-06-01T13:00:00Z'))).toEqual({ date: '2027-06-01', time: '16:00' })
    // אחרי חצות בישראל, עוד היום הקודם ב־UTC
    expect(toLocal(Date.parse('2026-12-01T23:30:00Z'))).toEqual({ date: '2026-12-02', time: '01:30' })
  })
})

describe('titles', () => {
  it('reads a name at the start, in several spellings', () => {
    expect(parseTitle('שיר: חוג פסנתר')).toEqual({ title: 'חוג פסנתר', person: 'shir' })
    expect(parseTitle('  מיכל :  רופא שיניים ')).toEqual({ title: 'רופא שיניים', person: 'michal' })
    expect(parseTitle('איתן - כדורגל')).toEqual({ title: 'כדורגל', person: 'eitan' })
    expect(parseTitle("אצ'ם: שיעור תורה")).toEqual({ title: 'שיעור תורה', person: 'achem' })
    expect(parseTitle('אצם: שיעור תורה')).toEqual({ title: 'שיעור תורה', person: 'achem' })
  })

  it('treats anything else as the whole family', () => {
    expect(parseTitle('ארוחה אצל סבתא')).toEqual({ title: 'ארוחה אצל סבתא', person: null })
    expect(parseTitle('שירה בציבור: ערב שירים')).toEqual({ title: 'שירה בציבור: ערב שירים', person: null })
    expect(parseTitle('')).toEqual({ title: 'ללא כותרת', person: null })
  })
})

describe('toGoogle', () => {
  it('sends a timed event with the person in the title', () => {
    expect(toGoogle(base)).toEqual({
      summary: 'שיר: חוג פסנתר',
      description: '',
      start: { dateTime: '2026-12-01T16:00:00', timeZone: 'Asia/Jerusalem' },
      end: { dateTime: '2026-12-01T17:30:00', timeZone: 'Asia/Jerusalem' },
      recurrence: [],
    })
  })

  it('gives an event without an end time one hour, and an all-day event a date range', () => {
    expect(toGoogle({ ...base, end_time: null }).end).toEqual({ dateTime: '2026-12-01T17:00:00', timeZone: 'Asia/Jerusalem' })
    expect(toGoogle({ ...base, start_time: '23:30', end_time: null }).end).toEqual({
      dateTime: '2026-12-02T00:30:00',
      timeZone: 'Asia/Jerusalem',
    })
    const allDay = toGoogle({ ...base, person: null, start_time: null, end_time: null })
    expect(allDay.summary).toBe('חוג פסנתר')
    expect(allDay.start).toEqual({ date: '2026-12-01' })
    expect(allDay.end).toEqual({ date: '2026-12-02' })
  })

  it('turns a weekly class into a recurrence with an end date and cancelled meetings', () => {
    const weekly = toGoogle({
      ...base,
      kind: 'class',
      repeat: 'weekly',
      repeat_until: '2027-06-29',
      skip_dates: ['2026-12-15', '2026-12-08'],
    })
    // 29.6.2027 23:59:59 בישראל (קיץ) = 20:59:59 UTC
    expect(weekly.recurrence).toEqual([
      'RRULE:FREQ=WEEKLY;UNTIL=20270629T205959Z',
      'EXDATE;TZID=Asia/Jerusalem:20261208T160000,20261215T160000',
    ])
    const allDay = toGoogle({ ...base, start_time: null, end_time: null, repeat: 'weekly', repeat_until: '2027-01-26', skip_dates: ['2026-12-08'] })
    expect(allDay.recurrence).toEqual(['RRULE:FREQ=WEEKLY;UNTIL=20270126', 'EXDATE;VALUE=DATE:20261208'])
  })
})

describe('fromGoogle', () => {
  it('reads a timed event back, with offset and person', () => {
    const result = fromGoogle({
      id: 'g1',
      status: 'confirmed',
      summary: 'שיר: חוג פסנתר',
      description: 'להביא תווים<br>ומים',
      start: { dateTime: '2026-12-01T16:00:00+02:00' },
      end: { dateTime: '2026-12-01T17:30:00+02:00' },
    })
    expect(result).toEqual({
      type: 'event',
      durationMinutes: 90,
      fields: { ...base, start_time: '16:00', end_time: '17:30', notes: 'להביא תווים\nומים' },
    })
  })

  it('reads a weekly series with UNTIL, EXDATE and BYDAY', () => {
    const result = fromGoogle({
      id: 'g2',
      summary: 'חוג אלקטרוניקה',
      start: { dateTime: '2026-11-30T17:15:00+02:00', timeZone: 'Asia/Jerusalem' },
      end: { dateTime: '2026-11-30T18:15:00+02:00', timeZone: 'Asia/Jerusalem' },
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270628T205959Z', 'EXDATE;TZID=Asia/Jerusalem:20261207T171500'],
    })
    expect(result.type === 'event' && result.fields).toMatchObject({
      kind: 'class',
      repeat: 'weekly',
      date: '2026-11-30',
      repeat_until: '2027-06-28',
      skip_dates: ['2026-12-07'],
      person: null,
    })
  })

  it('round-trips what the app sends', () => {
    const weekly: EventFields = {
      ...base,
      kind: 'class',
      start_time: '16:00',
      end_time: '17:30',
      repeat: 'weekly',
      repeat_until: '2027-06-29',
      skip_dates: ['2026-12-08'],
      notes: 'בקומה 2',
    }
    const sent = toGoogle(weekly)
    // גוגל מחזיר זמנים עם היסט
    const back = fromGoogle({
      ...sent,
      start: { dateTime: '2026-12-01T16:00:00+02:00' },
      end: { dateTime: '2026-12-01T17:30:00+02:00' },
    })
    expect(back.type === 'event' && back.fields).toEqual(weekly)
  })

  it('keeps "no end time" when Google returns the default hour', () => {
    const incoming = fromGoogle({
      summary: 'מיכל: רופא',
      start: { dateTime: '2026-12-03T09:00:00+02:00' },
      end: { dateTime: '2026-12-03T10:00:00+02:00' },
    })
    if (incoming.type !== 'event') throw new Error('expected event')
    expect(mergeFromGoogle({ ...base, end_time: null }, incoming).end_time).toBeNull()
    expect(mergeFromGoogle({ ...base, end_time: '10:00' }, incoming).end_time).toBe('10:00')
    expect(mergeFromGoogle(null, incoming).end_time).toBe('10:00')
  })

  it('turns an all-day range into the first day with a note', () => {
    const result = fromGoogle({ summary: 'טיול', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } })
    expect(result.type === 'event' && result.fields).toMatchObject({
      date: '2026-12-24',
      start_time: null,
      end_time: null,
      notes: 'עד 26.12',
    })
  })

  it('recognizes deletions, cancelled meetings, and what the app cannot show', () => {
    expect(fromGoogle({ id: 'g3', status: 'cancelled' })).toEqual({ type: 'deleted' })
    expect(
      fromGoogle({
        id: 'g2_20261214',
        status: 'cancelled',
        recurringEventId: 'g2',
        originalStartTime: { dateTime: '2026-12-14T17:15:00+02:00' },
      }),
    ).toEqual({ type: 'cancelled-occurrence', seriesId: 'g2', date: '2026-12-14' })
    expect(
      fromGoogle({ id: 'g2_x', status: 'confirmed', recurringEventId: 'g2', start: { dateTime: '2026-12-21T18:00:00+02:00' } }).type,
    ).toBe('unsupported')
    const daily = fromGoogle({
      summary: 'תרופה',
      start: { dateTime: '2026-12-01T08:00:00+02:00' },
      end: { dateTime: '2026-12-01T08:15:00+02:00' },
      recurrence: ['RRULE:FREQ=DAILY'],
    })
    expect(daily).toEqual({ type: 'unsupported', reason: 'recurrence' })
  })
})

describe('parseRecurrence', () => {
  it('accepts only a plain weekly rule', () => {
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY'], '2026-12-01')).toEqual({ until: null, skips: [] })
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY;COUNT=3'], '2026-12-01')).toEqual({ until: '2026-12-15', skips: [] })
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY;INTERVAL=2'], '2026-12-01')).toBeNull()
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'], '2026-11-30')).toBeNull()
    expect(parseRecurrence(['RRULE:FREQ=MONTHLY'], '2026-12-01')).toBeNull()
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY', 'RDATE:20261210'], '2026-12-01')).toBeNull()
    expect(parseRecurrence(['RRULE:FREQ=WEEKLY;UNTIL=20270126', 'EXDATE;VALUE=DATE:20261208,20261215'], '2026-12-01')).toEqual({
      until: '2027-01-26',
      skips: ['2026-12-08', '2026-12-15'],
    })
  })
})
