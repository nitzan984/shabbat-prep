/**
 * google-auth: חיבור משפחה ליומן גוגל.
 *   GET ?state=...        מההגדרות באפליקציה (state מ־google_connect_start) → מסך האישור של גוגל
 *   GET /callback?code=…  גוגל חוזר לכאן → טוקנים, יצירת היומן "הבית שלנו", סנכרון ראשון → חזרה לאפליקציה
 * בלי JWT (דפדפן מגיע לכאן בהפניה); ההגנה היא ה־state החד־פעמי (10 דקות) והכתובת הקבועה של החזרה.
 */
import {
  APP_URL,
  calendarFetch,
  CLIENT_ID,
  emailFromIdToken,
  exchangeCode,
  FUNCTIONS_URL,
  refreshSecretName,
  saveVaultSecret,
  SCOPES,
  sql,
  vaultSecret,
} from '../_shared/google.ts'

const REDIRECT_URI = `${FUNCTIONS_URL}/google-auth/callback`

const back = (result: 'connected' | 'denied' | 'error') =>
  new Response(null, { status: 302, headers: { Location: `${APP_URL}/#/week?google=${result}` } })

async function createCalendar(token: string): Promise<string> {
  const response = await calendarFetch(token, '/calendars', {
    method: 'POST',
    body: JSON.stringify({ summary: 'הבית שלנו', description: 'חוגים ואירועים מהאפליקציה "הבית שלנו"', timeZone: 'Asia/Jerusalem' }),
  })
  if (!response.ok) throw new Error(`create calendar ${response.status} ${await response.text()}`)
  return ((await response.json()) as { id: string }).id
}

async function calendarExists(token: string, calendarId: string): Promise<boolean> {
  const response = await calendarFetch(token, `/calendars/${encodeURIComponent(calendarId)}`)
  return response.ok
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  // ---------- שלב 1: הפניה לגוגל ----------
  if (!url.pathname.endsWith('/callback')) {
    const state = url.searchParams.get('state') ?? ''
    const [valid] = await sql`
      select 1 from app_private.google_auth_states
      where state = ${state} and created_at > now() - interval '10 minutes'`
    if (!valid || !CLIENT_ID) return back('error')
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    auth.search = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      // כדי לקבל refresh token גם בחיבור חוזר
      prompt: 'consent',
      state,
    }).toString()
    return new Response(null, { status: 302, headers: { Location: auth.toString() } })
  }

  // ---------- שלב 2: גוגל חזר ----------
  if (url.searchParams.get('error')) return back('denied')
  const code = url.searchParams.get('code')
  const [claimed] = await sql`
    delete from app_private.google_auth_states
    where state = ${url.searchParams.get('state') ?? ''} and created_at > now() - interval '10 minutes'
    returning household_id`
  if (!claimed || !code) return back('error')
  const householdId = claimed.household_id as string

  try {
    const tokens = await exchangeCode(code, REDIRECT_URI)
    if (!tokens.refresh_token) throw new Error('no refresh token')

    // חיבור חוזר (למשל אחרי שגוגל ביטל את ההרשאה): ממשיכים עם אותו יומן אם הוא עוד קיים
    const [link] = await sql`select calendar_id from app_private.google_links where household_id = ${householdId}`
    let calendarId = (link?.calendar_id as string | null) ?? null
    if (calendarId && !(await calendarExists(tokens.access_token, calendarId))) calendarId = null
    const fresh = calendarId === null
    if (fresh) calendarId = await createCalendar(tokens.access_token)

    await saveVaultSecret(refreshSecretName(householdId), tokens.refresh_token)
    await sql.begin(async (tx) => {
      await tx`
        insert into app_private.google_links (household_id, email, calendar_id, status)
        values (${householdId}, ${emailFromIdToken(tokens.id_token)}, ${calendarId}, 'active')
        on conflict (household_id) do update set
          email = excluded.email,
          calendar_id = excluded.calendar_id,
          status = 'active',
          last_error = null,
          sync_token = case when ${fresh} then null else app_private.google_links.sync_token end,
          skipped_ids = case when ${fresh} then '{}' else app_private.google_links.skipped_ids end,
          skipped = case when ${fresh} then 0 else app_private.google_links.skipped end`
      if (fresh) {
        // יומן חדש: כל החוגים והאירועים יישלחו אליו מההתחלה
        await tx`select set_config('app.google_sync', 'on', true)`
        await tx`
          update public.events set google_event_id = null, google_updated = null, google_synced_at = null
          where household_id = ${householdId}`
        await tx`delete from app_private.google_deleted where household_id = ${householdId}`
      }
    })

    // סנכרון ראשון עכשיו (וממילא כל דקה)
    const secret = await vaultSecret('google_sync_secret')
    await fetch(`${FUNCTIONS_URL}/google-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sync-secret': secret ?? '' },
      body: JSON.stringify({ household_id: householdId }),
      signal: AbortSignal.timeout(20_000),
    }).catch((error) => console.error('first sync', error))

    return back('connected')
  } catch (error) {
    console.error('google-auth', error)
    return back('error')
  }
})
