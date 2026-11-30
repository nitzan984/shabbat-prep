import type { Page } from '@playwright/test'

/** יום ראשון, 29.11.2026, 10:00 בבוקר (שעון ישראל). */
export const SUNDAY_MORNING = new Date('2026-11-29T10:00:00+02:00')

/** יום חמישי, 3.12.2026, 10:00 בבוקר: לקראת שבת */
export const THURSDAY_MORNING = new Date('2026-12-03T10:00:00+02:00')

export const FAMILY = { code: 'test-family', name: 'משפחת בדיקה' }

type EventRow = {
  id: string
  title: string
  person: string | null
  kind: 'class' | 'event'
  date: string
  start_time: string | null
  end_time: string | null
  repeat: 'none' | 'weekly'
  repeat_until: string | null
  skip_dates: string[]
  notes: string | null
}

const weekly = (id: string, title: string, person: string | null, date: string, time: string): EventRow => ({
  id,
  title,
  person,
  kind: 'class',
  date,
  start_time: `${time}:00`,
  end_time: null,
  repeat: 'weekly',
  repeat_until: null,
  skip_dates: [],
  notes: null,
})

/** החוגים של המשפחה, כמו בשבוע האמיתי. */
export const EVENTS: EventRow[] = [
  weekly('e1', 'שיעור מחוננים', 'shir', '2026-11-29', '18:45'),
  weekly('e2', 'חוג אלקטרוניקה', 'amit', '2026-11-30', '17:15'),
  weekly('e3', 'שיעור גיטרה', 'eitan', '2026-12-01', '16:00'),
  weekly('e4', 'שיעור תורה', 'achem', '2026-12-01', '20:00'),
  weekly('e5', 'שיעור פסנתר', 'shir', '2026-12-02', '16:00'),
  weekly('e6', 'שיעור פסנתר', 'michal', '2026-12-02', '16:00'),
]

export interface MockOptions {
  /** מחובר לרשימות של המשפחה (ברירת מחדל: כן) */
  family?: boolean
  /** הגדרות תזכורות שמורות במכשיר */
  reminders?: { enabled: boolean; people: string[]; leadMinutes: number }
  /** מה google_status מחזיר (null = לא מחובר) */
  google?: Record<string, unknown> | null
}

/**
 * מחליף את כל הרשת החיצונית בנתונים קבועים, ושותל מצב התחלתי ב־localStorage.
 * מחזיר את הבקשות לשרת, כדי לבדוק מה האפליקציה שלחה.
 */
export async function mockBackend(page: Page, { family = true, reminders, google = null }: MockOptions = {}) {
  const calls: { method: string; path: string; body: unknown }[] = []
  // שם המשפחה בשרת המדומה: מתחלף כשהאפליקציה שומרת שם חדש
  let familyName = FAMILY.name

  await page.addInitScript(
    ({ family, reminders, familyState }) => {
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      if (family) localStorage.setItem('shabbat-prep:v1:family', JSON.stringify(familyState))
      if (reminders) localStorage.setItem('shabbat-prep:v1:reminders', JSON.stringify(reminders))
    },
    { family, reminders: reminders ?? null, familyState: FAMILY },
  )

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace(/^.*\/rest\/v1\//, '')
    calls.push({ method: request.method(), path, body: request.postDataJSON?.() ?? null })

    if (path === 'rpc/family_name') return route.fulfill({ json: familyName })
    if (path === 'rpc/set_family_name') {
      familyName = String((request.postDataJSON() as { p_name: string }).p_name).trim()
      return route.fulfill({ json: familyName })
    }
    if (path === 'rpc/push_public_key') return route.fulfill({ json: null })
    if (path === 'rpc/google_status') return route.fulfill({ json: google })
    if (path === 'rpc/google_connect_start') return route.fulfill({ json: 'test-state' })
    if (path.startsWith('rpc/')) return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') return route.fulfill({ status: request.method() === 'POST' ? 201 : 204 })
    if (path === 'events') return route.fulfill({ json: EVENTS })
    return route.fulfill({ json: [] })
  })

  // זמני שבת ומזג אוויר: לא צריך אותם לבדיקות האלה, והם לא אמורים להפיל את האפליקציה
  await page.route(/hebcal\.com|open-meteo\.com/, (route) => route.abort())

  return calls
}
