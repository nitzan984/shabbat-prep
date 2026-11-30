/**
 * המרה בין חוג/אירוע באפליקציה (שורה בטבלת events) לאירוע ביומן גוגל.
 * לוגיקה טהורה, בלי Deno ובלי רשת: נבדקת ב־Vitest (src/lib/gcal.test.ts) ורצה בפונקציית google-sync.
 */

export const TZ = 'Asia/Jerusalem'

/** השמות בתחילת הכותרת בגוגל ("שיר: חוג פסנתר") */
export const PEOPLE: Record<string, string> = {
  shir: 'שיר',
  michal: 'מיכל',
  eitan: 'איתן',
  amit: 'עמית',
  achem: 'אצ׳ם',
}

/** שורה בטבלת events, כפי שהיא במסד */
export interface EventFields {
  title: string
  person: string | null
  kind: 'class' | 'event'
  date: string
  /** "16:00" או "16:00:00" */
  start_time: string | null
  end_time: string | null
  repeat: 'none' | 'weekly'
  repeat_until: string | null
  skip_dates: string[]
  notes: string | null
}

interface GoogleTime {
  date?: string
  dateTime?: string
  timeZone?: string
}

/** החלק שאנחנו קוראים וכותבים מאירוע של Google Calendar API */
export interface GoogleEvent {
  id?: string
  status?: string
  summary?: string
  description?: string
  start?: GoogleTime
  end?: GoogleTime
  recurrence?: string[]
  recurringEventId?: string
  originalStartTime?: GoogleTime
  updated?: string
}

export type FromGoogle =
  | { type: 'event'; fields: EventFields; durationMinutes: number | null }
  /** אירוע שנמחק בגוגל */
  | { type: 'deleted' }
  /** מפגש אחד של חוג שבוטל בגוגל */
  | { type: 'cancelled-occurrence'; seriesId: string; date: string }
  /** משהו שהאפליקציה לא יודעת להציג: נשאר רק בגוגל */
  | { type: 'unsupported'; reason: string }

// ---------- תאריכים ושעות בשעון ישראל ----------

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

/** רגע בזמן (ms) → תאריך ושעה בישראל */
export function toLocal(ms: number): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

/** תאריך ושעה בישראל → רגע בזמן (ms), כולל שעון קיץ */
export function fromLocal(date: string, time = '00:00', seconds = 0): number {
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const wall = Date.UTC(y, m - 1, d, h, mi, seconds)
  // ההפרש בין "השעה בישראל" לשעה ב־UTC, נבדק פעמיים בגלל מעבר שעון
  const offsetAt = (ms: number) => {
    const local = toLocal(ms)
    const [ly, lm, ld] = local.date.split('-').map(Number)
    const [lh, lmi] = local.time.split(':').map(Number)
    return Date.UTC(ly, lm - 1, ld, lh, lmi, new Date(ms).getUTCSeconds()) - ms
  }
  const first = wall - offsetAt(wall)
  return wall - offsetAt(first)
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null)
const compact = (date: string) => date.replaceAll('-', '')
const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

// ---------- כותרת ושם ----------

export function formatTitle(title: string, person: string | null): string {
  return person && PEOPLE[person] ? `${PEOPLE[person]}: ${title}` : title
}

const NAME_PATTERN = new RegExp(
  `^\\s*(${Object.values(PEOPLE)
    .map((n) => n.replace('׳', `[׳'’]?`))
    .join('|')})\\s*[:：\\-–]\\s*(.+)$`,
)

/** "שיר: חוג פסנתר" → שיר + "חוג פסנתר". בלי שם מוכר: של כל המשפחה */
export function parseTitle(summary: string | undefined): { title: string; person: string | null } {
  const clean = (summary ?? '').trim()
  const match = NAME_PATTERN.exec(clean)
  if (match) {
    const name = match[1].replace(/['’]/, '׳')
    const person = Object.entries(PEOPLE).find(([, n]) => n === name || n.replace('׳', '') === name)?.[0] ?? null
    if (person) return { title: limit(match[2].trim(), 120) || 'ללא כותרת', person }
  }
  return { title: limit(clean, 120) || 'ללא כותרת', person: null }
}

const limit = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text)

/** תיאור מגוגל יכול להכיל HTML פשוט */
function plainText(html: string | undefined): string | null {
  if (!html) return null
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text ? limit(text, 500) : null
}

// ---------- מהאפליקציה לגוגל ----------

/** אירוע בלי שעת סיום נשלח לגוגל לשעה אחת */
export const DEFAULT_DURATION = 60

export function toGoogle(e: EventFields): GoogleEvent {
  const start = hhmm(e.start_time)
  const event: GoogleEvent = {
    summary: formatTitle(e.title, e.person),
    description: e.notes ?? '',
  }

  if (start) {
    const end = hhmm(e.end_time)
    const endMinutes = end ? minutes(end) : minutes(start) + DEFAULT_DURATION
    // סיום אחרי חצות עובר ליום הבא
    const endDate = endMinutes >= 24 * 60 ? addDays(e.date, 1) : e.date
    event.start = { dateTime: `${e.date}T${start}:00`, timeZone: TZ }
    event.end = { dateTime: `${endDate}T${clock(endMinutes % (24 * 60))}:00`, timeZone: TZ }
  } else {
    event.start = { date: e.date }
    event.end = { date: addDays(e.date, 1) }
  }

  if (e.repeat === 'weekly') {
    let rule = 'RRULE:FREQ=WEEKLY'
    if (e.repeat_until) {
      // עד סוף היום האחרון בישראל, ב־UTC (או תאריך, באירוע של יום שלם)
      rule += start
        ? `;UNTIL=${new Date(fromLocal(e.repeat_until, '23:59', 59)).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`
        : `;UNTIL=${compact(e.repeat_until)}`
    }
    event.recurrence = [rule]
    const skips = [...e.skip_dates].sort()
    if (skips.length > 0) {
      event.recurrence.push(
        start
          ? `EXDATE;TZID=${TZ}:${skips.map((d) => `${compact(d)}T${start.replace(':', '')}00`).join(',')}`
          : `EXDATE;VALUE=DATE:${skips.map(compact).join(',')}`,
      )
    }
  } else {
    event.recurrence = []
  }
  return event
}

// ---------- מגוגל לאפליקציה ----------

/** "20261231T215959Z" / "20261231T160000" (בשעון ישראל) / "20261231" → תאריך בישראל */
function icsDate(value: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value)
  if (!m) throw new Error(`bad date ${value}`)
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (!m[4] || !m[7]) return date
  return toLocal(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])).date
}

/** תאריך ושעה בישראל של זמן מגוגל */
function local(t: GoogleTime | undefined): { date: string; time: string | null } | null {
  if (!t) return null
  if (t.date) return { date: t.date, time: null }
  if (t.dateTime) return toLocal(Date.parse(t.dateTime))
  return null
}

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()

/** חזרה שבועית פשוטה (עם עד־תאריך ודילוגים), או null אם יש משהו אחר */
export function parseRecurrence(
  lines: string[],
  startDate: string,
): { until: string | null; skips: string[] } | null {
  let until: string | null = null
  const skips: string[] = []
  let sawRule = false
  for (const line of lines) {
    const [head, value = ''] = line.split(/:(.*)/s)
    const name = head.split(';')[0].toUpperCase()
    if (name === 'RRULE') {
      if (sawRule) return null
      sawRule = true
      const rule = Object.fromEntries(value.split(';').map((kv) => kv.split('=')))
      for (const key of Object.keys(rule)) {
        if (!['FREQ', 'UNTIL', 'COUNT', 'BYDAY', 'INTERVAL', 'WKST'].includes(key)) return null
      }
      if (rule.FREQ !== 'WEEKLY') return null
      if (rule.INTERVAL && rule.INTERVAL !== '1') return null
      if (rule.BYDAY && rule.BYDAY !== WEEKDAY_CODES[weekdayOf(startDate)]) return null
      if (rule.UNTIL) until = icsDate(rule.UNTIL)
      if (rule.COUNT) until = addDays(startDate, 7 * (Number(rule.COUNT) - 1))
    } else if (name === 'EXDATE') {
      for (const v of value.split(',')) if (v) skips.push(icsDate(v.trim()))
    } else {
      // RDATE ושאר הדברים: לא נתמך
      return null
    }
  }
  return sawRule ? { until, skips: [...new Set(skips)].sort() } : null
}

export function fromGoogle(item: GoogleEvent): FromGoogle {
  if (item.recurringEventId) {
    if (item.status === 'cancelled') {
      const original = local(item.originalStartTime)
      return original
        ? { type: 'cancelled-occurrence', seriesId: item.recurringEventId, date: original.date }
        : { type: 'unsupported', reason: 'cancelled occurrence without date' }
    }
    // מפגש אחד שהשתנה (שעה אחרת וכו׳): האפליקציה ממשיכה להציג את הקבוע
    return { type: 'unsupported', reason: 'modified occurrence' }
  }
  if (item.status === 'cancelled') return { type: 'deleted' }

  const start = local(item.start)
  const end = local(item.end)
  if (!start || !end) return { type: 'unsupported', reason: 'no start' }

  const { title, person } = parseTitle(item.summary)
  let notes = plainText(item.description)
  let endTime: string | null = null
  let durationMinutes: number | null = null

  if (start.time === null) {
    // יום שלם: הסיום של גוגל הוא היום שאחרי
    const lastDay = addDays(end.date, -1)
    if (lastDay > start.date) notes = joinNotes(notes, `עד ${lastDay.split('-').reverse().slice(0, 2).join('.')}`)
  } else if (end.date === start.date && end.time) {
    endTime = end.time
    durationMinutes = minutes(end.time) - minutes(start.time)
  } else if (end.time) {
    // נמשך אחרי חצות או כמה ימים
    durationMinutes = Math.round((Date.parse(item.end!.dateTime!) - Date.parse(item.start!.dateTime!)) / 60_000)
    if (durationMinutes > 24 * 60 || end.time !== '00:00') {
      notes = joinNotes(notes, `עד ${end.date.split('-').reverse().slice(0, 2).join('.')} ${end.time}`)
    }
  }

  let repeat: EventFields['repeat'] = 'none'
  let repeatUntil: string | null = null
  let skipDates: string[] = []
  if (item.recurrence && item.recurrence.length > 0) {
    const rule = parseRecurrence(item.recurrence, start.date)
    if (!rule) return { type: 'unsupported', reason: 'recurrence' }
    repeat = 'weekly'
    repeatUntil = rule.until
    skipDates = rule.skips
  }

  return {
    type: 'event',
    durationMinutes,
    fields: {
      title,
      person,
      kind: repeat === 'weekly' ? 'class' : 'event',
      date: start.date,
      start_time: start.time,
      end_time: endTime,
      repeat,
      repeat_until: repeatUntil,
      skip_dates: skipDates,
      notes,
    },
  }
}

const joinNotes = (notes: string | null, extra: string) => limit(notes ? `${notes}\n${extra}` : extra, 500)

/**
 * שורה קיימת + מה שהגיע מגוגל → השדות לשמירה.
 * באפליקציה היה "בלי שעת סיום" וגוגל מחזיר בדיוק שעה: נשאר בלי. דילוגים שבוטלו בגוגל כמפגש בודד נשמרים.
 */
export function mergeFromGoogle(existing: EventFields | null, incoming: FromGoogle & { type: 'event' }): EventFields {
  const fields = { ...incoming.fields }
  if (existing && existing.end_time === null && incoming.durationMinutes === DEFAULT_DURATION) fields.end_time = null
  if (existing && fields.repeat === 'weekly') {
    fields.skip_dates = [...new Set([...fields.skip_dates, ...existing.skip_dates])].sort()
  }
  return fields
}
