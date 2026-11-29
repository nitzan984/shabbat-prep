import { defineQuery, useQuery } from '../lib/query'
import type { IsoDate, MonthKey } from '../lib/time'
import { fetchJewishCalendar, type DayNote } from '../services/hebcal'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** הלוח העברי לפי חודש ההתחלה. משתנה רק כשהחודש מתחלף, ומתרענן פעם בשבוע. */
const jewishCalendarQuery = defineQuery<MonthKey, DayNote[]>({
  name: 'hebcal-calendar',
  fetch: fetchJewishCalendar,
  staleTime: WEEK_MS,
  persist: { keep: 1 },
})

/** חגים, צומות, ראשי חודשים ופרשות. אם Hebcal לא זמין: ריק, והלוח ממשיך לעבוד בלעדיו. */
export function useJewishCalendar(start: MonthKey) {
  return useQuery(jewishCalendarQuery, start).data ?? EMPTY
}

const EMPTY: DayNote[] = []

const byDateCache = new WeakMap<DayNote[], Map<IsoDate, DayNote[]>>()

/** הלוח לפי תאריך (מחושב פעם אחת לכל תשובה). */
export function notesByDate(notes: DayNote[]): Map<IsoDate, DayNote[]> {
  let map = byDateCache.get(notes)
  if (!map) {
    map = new Map()
    for (const note of notes) map.set(note.date, [...(map.get(note.date) ?? []), note])
    byDateCache.set(notes, map)
  }
  return map
}

export type DayTone = 'yomtov' | 'holiday' | 'fast' | 'national' | 'roshchodesh'

/** הצבע של סימון ביום: יום טוב חזק יותר מחג, וכן הלאה */
export function toneOf(note: DayNote): DayTone | 'parasha' {
  if (note.kind === 'holiday') return note.yomtov ? 'yomtov' : 'holiday'
  return note.kind
}

const TONE_ORDER: DayTone[] = ['yomtov', 'fast', 'national', 'holiday', 'roshchodesh']

/** הסימון החזק ביותר ביום (פרשה לא צובעת את היום) */
export function dayTone(notes: DayNote[]): DayTone | null {
  const tones = new Set(notes.map(toneOf))
  return TONE_ORDER.find((t) => tones.has(t)) ?? null
}

/**
 * שמות החגים, הצומות והימים הלאומיים בחודש, בלי כפילויות:
 * "חנוכה: א׳ נר" … "חנוכה: יום ח׳" הופכים ל"חנוכה", "פסח א׳" ו"פסח ז׳" ל"פסח". בלי ערבי חג.
 */
export function notableNames(notes: DayNote[]): string[] {
  const names = notes
    .filter((n) => n.kind === 'holiday' || n.kind === 'fast' || n.kind === 'national')
    .map((n) => n.title.split(':')[0].replace(/\s+(\([^)]*\)|[א-ת]׳|\d+)(?=\s|$)/g, '').trim())
    .filter((name) => !name.startsWith('ערב '))
  return [...new Set(names)]
}
