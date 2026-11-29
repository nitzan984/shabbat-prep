import { firstOfMonth, formatWeekday, lastOfMonth, type IsoDate, type MonthKey } from './time'

/**
 * תאריך עברי, מחושב במכשיר (Intl עם לוח עברי), בלי בקשה לשרת.
 * לפי היום האזרחי: לא מתחלף בשקיעה.
 */

export interface HebrewDate {
  day: number
  /** "י״ט" */
  dayLabel: string
  /** "כסלו", "אדר ב׳" */
  month: string
  year: number
  /** "תשפ״ז" */
  yearLabel: string
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']

/** מספר באותיות עבריות: 15 → "ט״ו", 1 → "א׳", 787 → "תשפ״ז" (1–999) */
export function gematria(n: number): string {
  const hundreds = Math.floor(n / 100)
  const tens = Math.floor((n % 100) / 10)
  const ones = n % 10
  let letters = HUNDREDS[hundreds]
  // 15 ו־16 נכתבים ט״ו וט״ז, כדי לא לכתוב צירופים של שם ה'
  if (tens === 1 && (ones === 5 || ones === 6)) letters += ones === 5 ? 'טו' : 'טז'
  else letters += TENS[tens] + ONES[ones]
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`
}

const formatter = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const cache = new Map<IsoDate, HebrewDate>()

export function hebrewDate(iso: IsoDate): HebrewDate {
  const cached = cache.get(iso)
  if (cached) return cached
  const [y, m, d] = iso.split('-').map(Number)
  const parts = formatter.formatToParts(Date.UTC(y, m - 1, d, 12))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const day = Number(get('day'))
  const year = Number(get('year'))
  const result = {
    day,
    dayLabel: gematria(day),
    month: get('month'),
    year,
    yearLabel: gematria(year % 1000),
  }
  cache.set(iso, result)
  return result
}

/** החודשים העבריים שחופפים לחודש אזרחי: "כסלו–טבת תשפ״ז", או "אלול תשפ״ו–תשרי תשפ״ז" */
export function hebrewMonthsSpan(key: MonthKey): string {
  const start = hebrewDate(firstOfMonth(key))
  const end = hebrewDate(lastOfMonth(key))
  if (start.month === end.month && start.year === end.year) return `${start.month} ${start.yearLabel}`
  if (start.year === end.year) return `${start.month}–${end.month} ${end.yearLabel}`
  return `${start.month} ${start.yearLabel}–${end.month} ${end.yearLabel}`
}

/** "יום ראשון · י״ט בכסלו תשפ״ז" */
export function todayLabel(iso: IsoDate): string {
  const heb = hebrewDate(iso)
  return `${formatWeekday(iso)} · ${heb.dayLabel} ב${heb.month} ${heb.yearLabel}`
}
