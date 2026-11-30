/**
 * סבב סנכרון אחד למשפחה אחת: קודם מה שהשתנה בגוגל (syncToken), אחר כך מה שהשתנה באפליקציה.
 * בלי רשת ובלי מסד ישירות: מקבל Store ו־GoogleApi, כדי שאפשר לבדוק את כל התרחישים עם זיופים.
 * השינוי האחרון גובר; כתיבה שלנו שחוזרת מגוגל ("הד") מזוהה לפי updated.
 */
import { fromGoogle, mergeFromGoogle, toGoogle, type EventFields, type GoogleEvent } from './gcal.ts'

export interface StoredEvent extends EventFields {
  id: string
  google_event_id: string | null
  /** ה־updated שגוגל החזיר לכתיבה האחרונה שלנו */
  google_updated: string | null
  /** ISO */
  updated_at: string
  /** השתנה באפליקציה מאז הסנכרון האחרון */
  dirty: boolean
}

export interface Store {
  findByGoogleId(googleId: string): Promise<StoredEvent | null>
  insertFromGoogle(googleId: string, fields: EventFields, googleUpdated: string): Promise<void>
  updateFromGoogle(id: string, fields: EventFields, googleUpdated: string): Promise<void>
  /** מפגש שבוטל בגוגל: מוסיף דילוג ומסמן כמסונכרן */
  addSkipDate(id: string, date: string): Promise<void>
  /** מחיקה שבאה מגוגל: לא נרשמת למחיקה חוזרת בגוגל */
  deleteFromGoogle(id: string): Promise<void>
  /** האירוע נמחק בגוגל אבל השתנה אחר כך באפליקציה: ייווצר מחדש בגוגל */
  unlink(id: string): Promise<void>
  dirty(): Promise<StoredEvent[]>
  /**
   * נשלח לגוגל. אם השורה השתנתה באפליקציה בזמן השליחה (updated_at אחר מזה שנקרא), היא נשארת "השתנתה",
   * כדי שהשינוי הזה יישלח בסבב הבא ולא יאבד.
   */
  markPushed(row: StoredEvent, googleId: string, googleUpdated: string): Promise<void>
  pendingDeletes(): Promise<string[]>
  clearDelete(googleId: string): Promise<void>
}

export class GoneError extends Error {}
export class NotFoundError extends Error {}

export interface GooglePage {
  items: GoogleEvent[]
  nextPageToken?: string
  nextSyncToken?: string
}

export interface GoogleApi {
  /** זורק GoneError כשה־syncToken כבר לא תקף (410) */
  list(params: { syncToken?: string; pageToken?: string }): Promise<GooglePage>
  insert(body: GoogleEvent): Promise<GoogleEvent>
  /** זורק NotFoundError אם האירוע לא קיים יותר בגוגל */
  patch(id: string, body: GoogleEvent): Promise<GoogleEvent>
  /** מתעלם מאירוע שכבר נמחק */
  remove(id: string): Promise<void>
}

export interface SyncResult {
  syncToken: string | null
  pulled: number
  pushed: number
  deleted: number
  /** מזהים בגוגל: true = האפליקציה לא יודעת להציג אותו, false = כבר כן (לפי סדר ההופעה, האחרון קובע) */
  skipped: Record<string, boolean>
}

const newer = (appIso: string, googleIso: string | undefined) => !googleIso || Date.parse(appIso) > Date.parse(googleIso)

/** patch בגוגל ממזג אובייקטים: במעבר בין יום שלם לשעה צריך לנקות את השדה השני במפורש */
function forPatch(body: GoogleEvent): GoogleEvent {
  const time = (t: GoogleEvent['start']) =>
    t && (t.dateTime ? { dateTime: t.dateTime, timeZone: t.timeZone, date: null } : { date: t.date, dateTime: null, timeZone: null })
  return { ...body, start: time(body.start) as GoogleEvent['start'], end: time(body.end) as GoogleEvent['end'] }
}

export async function syncOnce(store: Store, google: GoogleApi, syncToken: string | null): Promise<SyncResult> {
  const result: SyncResult = { syncToken, pulled: 0, pushed: 0, deleted: 0, skipped: {} }

  // ---------- מגוגל לאפליקציה ----------
  const pull = async (token: string | null): Promise<string | null> => {
    let pageToken: string | undefined
    let next: string | null = token
    do {
      const page = await google.list({ syncToken: token ?? undefined, pageToken })
      for (const item of page.items) await apply(item)
      pageToken = page.nextPageToken
      if (page.nextSyncToken) next = page.nextSyncToken
    } while (pageToken)
    return next
  }

  const apply = async (item: GoogleEvent) => {
    const googleId = item.id
    if (!googleId) return
    const parsed = fromGoogle(item)

    if (parsed.type === 'unsupported') {
      result.skipped[googleId] = true
      // סדרה שהפכה ללא נתמכת (למשל כל שבועיים): נשארת רק בגוגל
      const row = await store.findByGoogleId(googleId)
      if (row) await store.deleteFromGoogle(row.id)
      return
    }
    result.skipped[googleId] = false

    if (parsed.type === 'cancelled-occurrence') {
      const series = await store.findByGoogleId(parsed.seriesId)
      if (series && !series.skip_dates.includes(parsed.date)) {
        await store.addSkipDate(series.id, parsed.date)
        result.pulled++
      }
      return
    }

    const row = await store.findByGoogleId(googleId)
    if (parsed.type === 'deleted') {
      if (!row) return
      if (row.dirty && newer(row.updated_at, item.updated)) await store.unlink(row.id)
      else await store.deleteFromGoogle(row.id)
      result.pulled++
      return
    }

    if (!row) {
      await store.insertFromGoogle(googleId, mergeFromGoogle(null, parsed), item.updated ?? new Date().toISOString())
      result.pulled++
      return
    }
    // הכתיבה שלנו חזרה מגוגל
    if (row.google_updated && row.google_updated === item.updated) return
    // שני הצדדים שינו: האחרון גובר
    if (row.dirty && newer(row.updated_at, item.updated)) return
    await store.updateFromGoogle(row.id, mergeFromGoogle(row, parsed), item.updated ?? new Date().toISOString())
    result.pulled++
  }

  try {
    result.syncToken = await pull(syncToken)
  } catch (error) {
    if (!(error instanceof GoneError) || syncToken === null) throw error
    // ה־syncToken פג: סנכרון מלא מחדש
    result.syncToken = await pull(null)
  }

  // ---------- מהאפליקציה לגוגל ----------
  for (const googleId of await store.pendingDeletes()) {
    await google.remove(googleId)
    await store.clearDelete(googleId)
    result.deleted++
  }

  for (const row of await store.dirty()) {
    const body = toGoogle(row)
    let saved: GoogleEvent
    if (row.google_event_id) {
      try {
        saved = await google.patch(row.google_event_id, forPatch(body))
      } catch (error) {
        if (!(error instanceof NotFoundError)) throw error
        saved = await google.insert(body)
      }
    } else {
      saved = await google.insert(body)
    }
    await store.markPushed(row, saved.id!, saved.updated ?? new Date().toISOString())
    result.pushed++
  }

  return result
}
