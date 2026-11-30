import { SUPABASE } from '../config'
import { defineQuery, mutate, useQuery } from '../lib/query'
import { dbRpc } from '../services/db'
import { getFamilyCode, useFamily } from './useFamily'
import { showToast } from './useNotices'

/**
 * חיבור ליומן גוגל: הסטטוס מהשרת (google_status), התחלת חיבור, סנכרון עכשיו וניתוק.
 * הסנכרון עצמו רץ בשרת (google-sync) כל דקה.
 */

export interface GoogleStatus {
  email: string | null
  /** reconnect: גוגל ביטל את ההרשאה */
  status: 'active' | 'reconnect'
  last_synced_at: string | null
  last_error: string | null
  /** כמה דברים בגוגל האפליקציה לא יודעת להציג */
  skipped: number
}

const googleStatusQuery = defineQuery<string, GoogleStatus | null>({
  name: 'google-status',
  fetch: (code, signal) => dbRpc<GoogleStatus | null>('google_status', {}, { code, signal }),
  staleTime: 30_000,
  refetchInterval: 60_000,
})

export function useGoogleStatus() {
  const { code } = useFamily()
  return useQuery(googleStatusQuery, code ?? '', { enabled: code !== null })
}

/** מקבל קוד חד־פעמי מהשרת ועובר למסך האישור של גוגל */
export async function connectGoogle(): Promise<boolean> {
  const code = getFamilyCode()
  if (!code) return false
  try {
    const state = await dbRpc<string>('google_connect_start', {}, { code })
    location.assign(`${SUPABASE.url}/functions/v1/google-auth?state=${encodeURIComponent(state)}`)
    return true
  } catch {
    return false
  }
}

export async function syncGoogleNow(): Promise<boolean> {
  const code = getFamilyCode()
  if (!code) return false
  try {
    await dbRpc('google_sync_now', {}, { code })
    return true
  } catch {
    return false
  }
}

export async function disconnectGoogle(): Promise<boolean> {
  const code = getFamilyCode()
  if (!code) return false
  return mutate(googleStatusQuery, code, () => null, () => dbRpc('google_disconnect', {}, { code }))
}

const RESULT_MESSAGES: Record<string, string> = {
  connected: 'היומן מחובר לגוגל. הסנכרון הראשון לוקח עד דקה.',
  denied: 'החיבור לגוגל בוטל.',
  error: 'החיבור לגוגל לא הצליח. נסו שוב מההגדרות.',
}

/** חזרה מגוגל (`#/week?google=connected`): הודעה, ומנקים את הכתובת */
export function consumeGoogleResult() {
  const match = /[?&]google=(\w+)/.exec(location.hash)
  if (!match) return
  history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/[?&]google=\w+/, ''))
  const message = RESULT_MESSAGES[match[1]]
  if (message) showToast(message)
}
