import { beforeEach, describe, expect, it } from 'vitest'
import type { EventFields, GoogleEvent } from '../../supabase/functions/_shared/gcal.ts'
import {
  GoneError,
  NotFoundError,
  syncOnce,
  type GoogleApi,
  type GooglePage,
  type Store,
  type StoredEvent,
} from '../../supabase/functions/_shared/syncCore.ts'

/** שעון משותף לשני הזיופים, כדי ש"מה שקרה אחר כך" יהיה ברור */
let now = 0
const tick = () => new Date((now += 1000)).toISOString()

const fields = (over: Partial<EventFields> = {}): EventFields => ({
  title: 'חוג פסנתר',
  person: 'shir',
  kind: 'event',
  date: '2026-12-01',
  start_time: '16:00',
  end_time: '17:00',
  repeat: 'none',
  repeat_until: null,
  skip_dates: [],
  notes: null,
  ...over,
})

/** יומן גוגל מזויף: כל שינוי מקבל מספר, וה־syncToken הוא המספר האחרון שנקרא */
class FakeGoogle implements GoogleApi {
  events = new Map<string, GoogleEvent & { seq: number }>()
  seq = 0
  nextId = 1
  expireTokens = false

  private save(event: GoogleEvent) {
    const saved = { ...event, updated: tick(), seq: ++this.seq }
    this.events.set(saved.id!, saved)
    return saved
  }
  /** שינוי שמישהו עשה בגוגל עצמו */
  edit(id: string, change: Partial<GoogleEvent>) {
    return this.save({ ...this.events.get(id)!, ...change })
  }
  create(event: GoogleEvent) {
    return this.save({ status: 'confirmed', ...event, id: event.id ?? `g${this.nextId++}` })
  }
  async list({ syncToken }: { syncToken?: string; pageToken?: string }): Promise<GooglePage> {
    if (syncToken && this.expireTokens) {
      this.expireTokens = false
      throw new GoneError('410')
    }
    const since = syncToken ? Number(syncToken) : 0
    const items = [...this.events.values()].filter((e) => e.seq > since && (syncToken || e.status !== 'cancelled'))
    return { items, nextSyncToken: String(this.seq) }
  }
  async insert(body: GoogleEvent) {
    return this.create({ ...body, id: `g${this.nextId++}` })
  }
  async patch(id: string, body: GoogleEvent) {
    const current = this.events.get(id)
    if (!current || current.status === 'cancelled') throw new NotFoundError(id)
    return this.save({ ...current, ...body })
  }
  async remove(id: string) {
    if (this.events.has(id)) this.edit(id, { status: 'cancelled' })
  }
}

/** טבלת events מזויפת */
class FakeStore implements Store {
  rows = new Map<string, StoredEvent & { synced: boolean }>()
  deletes: string[] = []
  nextId = 1

  /** הוספה או שינוי באפליקציה */
  appSave(id: string | null, change: Partial<EventFields>) {
    const current = id ? this.rows.get(id)! : { ...fields(), id: `a${this.nextId++}`, google_event_id: null, google_updated: null }
    const row = { ...current, ...change, updated_at: tick(), synced: false, dirty: true }
    this.rows.set(row.id, row)
    return row.id
  }
  appDelete(id: string) {
    const row = this.rows.get(id)!
    this.rows.delete(id)
    if (row.google_event_id) this.deletes.push(row.google_event_id)
  }
  byTitle(title: string) {
    return [...this.rows.values()].find((r) => r.title === title)
  }

  async findByGoogleId(googleId: string) {
    const row = [...this.rows.values()].find((r) => r.google_event_id === googleId)
    return row ? { ...row, dirty: !row.synced } : null
  }
  async insertFromGoogle(googleId: string, f: EventFields, googleUpdated: string) {
    const id = `a${this.nextId++}`
    this.rows.set(id, { ...f, id, google_event_id: googleId, google_updated: googleUpdated, updated_at: tick(), synced: true, dirty: false })
  }
  async updateFromGoogle(id: string, f: EventFields, googleUpdated: string) {
    this.rows.set(id, { ...this.rows.get(id)!, ...f, google_updated: googleUpdated, updated_at: tick(), synced: true, dirty: false })
  }
  async addSkipDate(id: string, date: string) {
    const row = this.rows.get(id)!
    this.rows.set(id, { ...row, skip_dates: [...row.skip_dates, date].sort(), updated_at: tick(), synced: true })
  }
  async deleteFromGoogle(id: string) {
    this.rows.delete(id)
  }
  async unlink(id: string) {
    this.rows.set(id, { ...this.rows.get(id)!, google_event_id: null, google_updated: null })
  }
  async dirty() {
    return [...this.rows.values()].filter((r) => !r.synced).map((r) => ({ ...r, dirty: true }))
  }
  async markPushed(row: StoredEvent, googleId: string, googleUpdated: string) {
    const current = this.rows.get(row.id)!
    // השתנה באפליקציה בזמן השליחה: נשאר "השתנה"
    const unchanged = current.updated_at === row.updated_at
    this.rows.set(row.id, { ...current, google_event_id: googleId, google_updated: googleUpdated, synced: unchanged, dirty: !unchanged })
  }
  async pendingDeletes() {
    return [...this.deletes]
  }
  async clearDelete(googleId: string) {
    this.deletes = this.deletes.filter((d) => d !== googleId)
  }
}

describe('syncOnce', () => {
  let store: FakeStore
  let google: FakeGoogle
  let token: string | null
  const sync = async () => {
    const result = await syncOnce(store, google, token)
    token = result.syncToken
    return result
  }

  beforeEach(async () => {
    now = Date.parse('2026-12-01T10:00:00Z')
    store = new FakeStore()
    google = new FakeGoogle()
    token = null
    // באפליקציה יש כבר חוג ואירוע
    store.appSave(null, { title: 'חוג פסנתר', kind: 'class', repeat: 'weekly' })
    store.appSave(null, { title: 'ארוחה אצל סבתא', person: null, start_time: null, end_time: null })
  })

  it('first connection: sends everything to Google, with names in the titles', async () => {
    const result = await sync()
    expect(result).toMatchObject({ pushed: 2, pulled: 0 })
    expect([...google.events.values()].map((e) => e.summary).sort()).toEqual(['ארוחה אצל סבתא', 'שיר: חוג פסנתר'])
    expect(store.byTitle('חוג פסנתר')?.google_event_id).toBeTruthy()
    expect(await store.dirty()).toEqual([])
  })

  it('does not bring our own writes back (echo), so nothing loops', async () => {
    await sync()
    const second = await sync()
    expect(second).toMatchObject({ pulled: 0, pushed: 0 })
  })

  it('brings in an event created in Google, with the person from the title', async () => {
    await sync()
    google.create({ summary: 'מיכל: רופא שיניים', start: { dateTime: '2026-12-03T09:00:00+02:00' }, end: { dateTime: '2026-12-03T09:30:00+02:00' } })
    expect(await sync()).toMatchObject({ pulled: 1, pushed: 0 })
    expect(store.byTitle('רופא שיניים')).toMatchObject({ person: 'michal', start_time: '09:00', end_time: '09:30', kind: 'event' })
  })

  it('applies an edit made in Google', async () => {
    await sync()
    const gid = store.byTitle('חוג פסנתר')!.google_event_id!
    google.edit(gid, { summary: 'שיר: חוג פסנתר מתקדם' })
    expect(await sync()).toMatchObject({ pulled: 1 })
    expect(store.byTitle('חוג פסנתר מתקדם')?.repeat).toBe('weekly')
  })

  it('when both sides changed, the later change wins', async () => {
    await sync()
    const row = store.byTitle('חוג פסנתר')!
    google.edit(row.google_event_id!, { summary: 'שיר: מגוגל' })
    store.appSave(row.id, { title: 'מהאפליקציה' }) // אחרי השינוי בגוגל
    expect(await sync()).toMatchObject({ pulled: 0, pushed: 1 })
    expect(google.events.get(row.google_event_id!)?.summary).toBe('שיר: מהאפליקציה')

    // ועכשיו גוגל אחרון
    store.appSave(row.id, { title: 'שוב מהאפליקציה' })
    google.edit(row.google_event_id!, { summary: 'שיר: גוגל אחרון' })
    expect(await sync()).toMatchObject({ pulled: 1, pushed: 0 })
    expect(store.rows.get(row.id)?.title).toBe('גוגל אחרון')
  })

  it('deletes in both directions without bouncing back', async () => {
    await sync()
    const fromGoogle = store.byTitle('ארוחה אצל סבתא')!
    await google.remove(fromGoogle.google_event_id!)
    expect(await sync()).toMatchObject({ pulled: 1, deleted: 0 })
    expect(store.byTitle('ארוחה אצל סבתא')).toBeUndefined()

    const fromApp = store.byTitle('חוג פסנתר')!
    store.appDelete(fromApp.id)
    expect(await sync()).toMatchObject({ deleted: 1 })
    expect(google.events.get(fromApp.google_event_id!)?.status).toBe('cancelled')
    expect(await sync()).toMatchObject({ pulled: 0, deleted: 0 })
  })

  it('a meeting cancelled in Google becomes a skipped date of the class', async () => {
    await sync()
    const series = store.byTitle('חוג פסנתר')!
    google.create({
      id: `${series.google_event_id}_20261208`,
      status: 'cancelled',
      recurringEventId: series.google_event_id!,
      originalStartTime: { dateTime: '2026-12-08T16:00:00+02:00' },
    })
    await sync()
    expect(store.rows.get(series.id)?.skip_dates).toEqual(['2026-12-08'])
    expect(await store.dirty()).toEqual([])
  })

  it('counts what the app cannot show, and leaves it in Google', async () => {
    await sync()
    google.create({
      summary: 'תרופה',
      start: { dateTime: '2026-12-01T08:00:00+02:00' },
      end: { dateTime: '2026-12-01T08:15:00+02:00' },
      recurrence: ['RRULE:FREQ=DAILY'],
    })
    const result = await sync()
    expect(Object.values(result.skipped).filter(Boolean)).toHaveLength(1)
    expect(store.byTitle('תרופה')).toBeUndefined()
  })

  it('an expired sync token starts a full sync without duplicates', async () => {
    await sync()
    google.create({ summary: 'אירוע חדש', start: { date: '2026-12-10' }, end: { date: '2026-12-11' } })
    google.expireTokens = true
    await sync()
    expect([...store.rows.values()].filter((r) => r.title === 'אירוע חדש')).toHaveLength(1)
    expect(store.rows.size).toBe(3)
  })

  it('re-creates an event that was deleted in Google but changed in the app afterwards', async () => {
    await sync()
    const row = store.byTitle('ארוחה אצל סבתא')!
    await google.remove(row.google_event_id!)
    store.appSave(row.id, { title: 'ארוחה אצל סבתא ביום שישי' })
    const result = await sync()
    expect(result.pushed).toBe(1)
    const relinked = store.rows.get(row.id)!
    expect(relinked.google_event_id).not.toBe(row.google_event_id)
    expect(google.events.get(relinked.google_event_id!)?.summary).toBe('ארוחה אצל סבתא ביום שישי')
  })

  it('keeps an app change made while the event was being sent to Google', async () => {
    const row = store.byTitle('חוג פסנתר')!
    const google2 = Object.create(google) as FakeGoogle
    google2.insert = async (body) => {
      // באמצע השליחה מישהו משנה באפליקציה
      store.appSave(row.id, { title: 'חוג פסנתר בשעה אחרת' })
      return google.insert(body)
    }
    await syncOnce(store, google2, null)
    expect((await store.dirty()).map((r) => r.title)).toContain('חוג פסנתר בשעה אחרת')
  })
})
