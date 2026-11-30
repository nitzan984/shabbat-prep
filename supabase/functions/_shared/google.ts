/**
 * משותף ל־google-auth ול־google-sync: חיבור למסד, Vault, וטוקנים של גוגל.
 * GOOGLE_CLIENT_ID ו־GOOGLE_CLIENT_SECRET מוגדרים כסודות של הפונקציות ב־Supabase (לא בריפו).
 */
import postgres from 'npm:postgres@3.4.5'

export const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

export const APP_URL = 'https://shabbat-prep-two.vercel.app'
export const FUNCTIONS_URL = `${Deno.env.get('SUPABASE_URL')}/functions/v1`
export const CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? ''
const CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? ''

/** ההרשאה הצרה ביותר: יומן משני שהאפליקציה יצרה, ורק האירועים בו. ועוד האימייל, כדי להציג למי התחברנו. */
export const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.app.created'

export const refreshSecretName = (householdId: string) => `google_refresh_${householdId}`

export async function vaultSecret(name: string): Promise<string | null> {
  const rows = await sql`select decrypted_secret from vault.decrypted_secrets where name = ${name}`
  return (rows[0]?.decrypted_secret as string | undefined) ?? null
}

export async function saveVaultSecret(name: string, value: string) {
  const [existing] = await sql`select id from vault.secrets where name = ${name}`
  if (existing) await sql`select vault.update_secret(${existing.id}, ${value})`
  else await sql`select vault.create_secret(${value}, ${name})`
}

/** גוגל ביטל את ההרשאה (או שהיא פגה): צריך להתחבר מחדש */
export class InvalidGrantError extends Error {}

interface TokenResponse {
  access_token: string
  refresh_token?: string
  id_token?: string
  error?: string
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  })
  const body = (await response.json()) as TokenResponse
  if (body.error === 'invalid_grant') throw new InvalidGrantError('invalid_grant')
  if (!response.ok || !body.access_token) throw new Error(`token ${response.status} ${body.error ?? ''}`)
  return body
}

export const exchangeCode = (code: string, redirectUri: string) =>
  tokenRequest({ code, redirect_uri: redirectUri, grant_type: 'authorization_code' })

export const refreshAccessToken = async (refreshToken: string) =>
  (await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' })).access_token

/** האימייל מתוך ה־id_token (התקבל ישירות מגוגל ב־HTTPS, אז אין צורך לאמת חתימה) */
export function emailFromIdToken(idToken: string | undefined): string | null {
  try {
    const payload = idToken?.split('.')[1]
    if (!payload) return null
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='))
    return (JSON.parse(json) as { email?: string }).email ?? null
  } catch {
    return null
  }
}

/** קריאה ל־Calendar API */
export async function calendarFetch(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
}
