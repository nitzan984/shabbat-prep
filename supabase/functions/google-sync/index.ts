/**
 * google-sync: נקראת כל דקה מ־pg_cron (ומ־google_sync_now / החיבור), עם x-sync-secret.
 * לכל משפחה מחוברת: טוקן גישה מה־refresh token, ואז syncOnce (שני הכיוונים).
 */
import type { GoogleEvent } from '../_shared/gcal.ts'
import {
  calendarFetch,
  InvalidGrantError,
  refreshAccessToken,
  refreshSecretName,
  sql,
  vaultSecret,
} from '../_shared/google.ts'
import { GoneError, NotFoundError, syncOnce, type GoogleApi, type Store, type StoredEvent } from '../_shared/syncCore.ts'

interface Link {
  household_id: string
  calendar_id: string
  sync_token: string | null
  skipped_ids: string[]
}

// ---------- Google Calendar API ----------

function googleApi(token: string, calendarId: string): GoogleApi {
  const events = `/calendars/${encodeURIComponent(calendarId)}/events`
  const fail = async (what: string, response: Response) => new Error(`${what} ${response.status} ${await response.text()}`)

  return {
    async list({ syncToken, pageToken }) {
      const params = new URLSearchParams({ showDeleted: 'true', singleEvents: 'false', maxResults: '250' })
      if (syncToken) params.set('syncToken', syncToken)
      if (pageToken) params.set('pageToken', pageToken)
      const response = await calendarFetch(token, `${events}?${params}`)
      if (response.status === 410) throw new GoneError('sync token expired')
      if (!response.ok) throw await fail('list', response)
      return await response.json()
    },
    async insert(body) {
      const response = await calendarFetch(token, events, { method: 'POST', body: JSON.stringify(body) })
      if (!response.ok) throw await fail('insert', response)
      return (await response.json()) as GoogleEvent
    },
    async patch(id, body) {
      const response = await calendarFetch(token, `${events}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) })
      if (response.status === 404 || response.status === 410) throw new NotFoundError(id)
      if (!response.ok) throw await fail('patch', response)
      return (await response.json()) as GoogleEvent
    },
    async remove(id) {
      const response = await calendarFetch(token, `${events}/${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!response.ok && response.status !== 404 && response.status !== 410) throw await fail('delete', response)
    },
  }
}

// ---------- המסד ----------

/** השדות של אירוע בפורמט של gcal.ts (תאריכים ושעות כמחרוזות) */
const columns = sql`
  id, title, person, kind,
  to_char(date, 'YYYY-MM-DD') as date,
  to_char(start_time, 'HH24:MI') as start_time,
  to_char(end_time, 'HH24:MI') as end_time,
  repeat,
  to_char(repeat_until, 'YYYY-MM-DD') as repeat_until,
  coalesce(array(select to_char(d, 'YYYY-MM-DD') from unnest(skip_dates) d order by d), '{}') as skip_dates,
  notes, google_event_id, google_updated, updated_at,
  -- הערך המדויק (מיקרו־שניות) להשוואה ב־markPushed; Date של JS שומר רק אלפיות
  updated_at::text as raw_updated_at,
  (google_synced_at is null or updated_at > google_synced_at) as dirty`

// deno-lint-ignore no-explicit-any
const toStored = (row: any): StoredEvent => ({ ...row, updated_at: new Date(row.updated_at).toISOString() })

function dbStore(householdId: string): Store {
  return {
    async findByGoogleId(googleId) {
      const [row] = await sql`select ${columns} from public.events where household_id = ${householdId} and google_event_id = ${googleId}`
      return row ? toStored(row) : null
    },
    async insertFromGoogle(googleId, f, googleUpdated) {
      // updated_at (ברירת מחדל) ו־google_synced_at שניהם now() של אותה פעולה: השורה לא נחשבת "השתנתה"
      await sql`
        insert into public.events
          (household_id, title, person, kind, date, start_time, end_time, repeat, repeat_until, skip_dates, notes,
           google_event_id, google_updated, google_synced_at)
        values
          (${householdId}, ${f.title}, ${f.person}, ${f.kind}, ${f.date}::date, ${f.start_time}::time, ${f.end_time}::time,
           ${f.repeat}, ${f.repeat_until}::date, ${f.skip_dates}::date[], ${f.notes},
           ${googleId}, ${googleUpdated}, now())`
    },
    async updateFromGoogle(id, f, googleUpdated) {
      // google_synced_at = now() יחד עם updated_at = now() (מה־trigger): השורה לא נחשבת "השתנתה"
      await sql`
        update public.events set
          title = ${f.title}, person = ${f.person}, kind = ${f.kind}, date = ${f.date}::date,
          start_time = ${f.start_time}::time, end_time = ${f.end_time}::time, repeat = ${f.repeat},
          repeat_until = ${f.repeat_until}::date, skip_dates = ${f.skip_dates}::date[], notes = ${f.notes},
          google_updated = ${googleUpdated}, google_synced_at = now()
        where id = ${id} and household_id = ${householdId}`
    },
    async addSkipDate(id, date) {
      await sql`
        update public.events
        set skip_dates = array(select distinct d from unnest(skip_dates || ${date}::date) d order by d),
            google_synced_at = case when google_synced_at is not null and updated_at <= google_synced_at then now() else google_synced_at end
        where id = ${id} and household_id = ${householdId}`
    },
    async deleteFromGoogle(id) {
      await sql.begin(async (tx) => {
        await tx`select set_config('app.google_sync', 'on', true)`
        await tx`delete from public.events where id = ${id} and household_id = ${householdId}`
      })
    },
    async unlink(id) {
      await sql`update public.events set google_event_id = null, google_updated = null where id = ${id} and household_id = ${householdId}`
    },
    async dirty() {
      const rows = await sql`
        select ${columns} from public.events
        where household_id = ${householdId} and (google_synced_at is null or updated_at > google_synced_at)
        order by updated_at`
      return rows.map(toStored)
    },
    async markPushed(row, googleId, googleUpdated) {
      // אם השורה השתנתה באפליקציה בזמן השליחה, היא נשארת "השתנתה" (updated_at במשפט הוא הערך הישן)
      await sql`
        update public.events
        set google_event_id = ${googleId},
            google_updated = ${googleUpdated},
            google_synced_at = case
              when updated_at = ${(row as StoredEvent & { raw_updated_at: string }).raw_updated_at}::timestamptz then now()
              else google_synced_at
            end
        where id = ${row.id} and household_id = ${householdId}`
    },
    async pendingDeletes() {
      const rows = await sql`select google_event_id from app_private.google_deleted where household_id = ${householdId}`
      return rows.map((r) => r.google_event_id as string)
    },
    async clearDelete(googleId) {
      await sql`delete from app_private.google_deleted where household_id = ${householdId} and google_event_id = ${googleId}`
    },
  }
}

// ---------- סבב למשפחה ----------

async function syncHousehold(link: Link) {
  const key = `google-sync:${link.household_id}`
  const [{ locked }] = await sql`select pg_try_advisory_lock(hashtext(${key})) as locked`
  // סבב קודם עוד רץ
  if (!locked) return { household: link.household_id, busy: true }
  try {
    const refresh = await vaultSecret(refreshSecretName(link.household_id))
    if (!refresh) throw new InvalidGrantError('no refresh token')
    const token = await refreshAccessToken(refresh)
    const result = await syncOnce(dbStore(link.household_id), googleApi(token, link.calendar_id), link.sync_token)

    const skipped = new Set(link.skipped_ids)
    for (const [id, isSkipped] of Object.entries(result.skipped)) {
      if (isSkipped) skipped.add(id)
      else skipped.delete(id)
    }
    await sql`
      update app_private.google_links
      set sync_token = ${result.syncToken}, last_synced_at = now(), last_error = null,
          skipped_ids = ${[...skipped]}::text[], skipped = ${skipped.size}
      where household_id = ${link.household_id}`
    return { household: link.household_id, pulled: result.pulled, pushed: result.pushed, deleted: result.deleted }
  } catch (error) {
    const reconnect = error instanceof InvalidGrantError
    const message = reconnect ? 'הגישה לגוגל בוטלה. צריך להתחבר מחדש.' : String((error as Error).message ?? error).slice(0, 300)
    console.error('google-sync', link.household_id, error)
    await sql`
      update app_private.google_links
      set last_error = ${message}, status = case when ${reconnect} then 'reconnect' else status end
      where household_id = ${link.household_id}`
    return { household: link.household_id, error: message }
  } finally {
    await sql`select pg_advisory_unlock(hashtext(${key}))`
  }
}

Deno.serve(async (req) => {
  const expected = await vaultSecret('google_sync_secret')
  if (!expected || req.headers.get('x-sync-secret') !== expected) return new Response('forbidden', { status: 403 })

  const body = (await req.json().catch(() => ({}))) as { household_id?: string }
  const links = (await (body.household_id
    ? sql`select household_id, calendar_id, sync_token, skipped_ids from app_private.google_links
          where household_id = ${body.household_id} and status = 'active' and calendar_id is not null`
    : sql`select household_id, calendar_id, sync_token, skipped_ids from app_private.google_links
          where status = 'active' and calendar_id is not null`)) as unknown as Link[]

  const results = []
  for (const link of links) results.push(await syncHousehold(link))
  return Response.json({ households: results.length, results })
})
