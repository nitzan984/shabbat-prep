import { getFamilyCode } from '../hooks/useFamily'
import { dbRpc } from '../services/db'
import { isPersonId, type PersonId } from './family'
import { createPersistentStore, useStore } from './store'

/**
 * תזכורות לחוגים ולאירועים בהתראות Push.
 * הטלפון נרשם אצל השרת עם ההעדפות שלו, ו־send-reminders ב־Supabase שולח
 * את ההתראה כמה דקות לפני, גם כשהאפליקציה סגורה.
 */

export const LEAD_OPTIONS = [5, 10, 15, 30, 60] as const

export interface ReminderPrefs {
  enabled: boolean
  /** ריק = כולם. אירועים של כל המשפחה תמיד מגיעים. */
  people: PersonId[]
  leadMinutes: number
}

const prefsStore = createPersistentStore<ReminderPrefs>(
  'reminders',
  () => ({ enabled: false, people: [], leadMinutes: 15 }),
  (raw) => {
    const r = raw as ReminderPrefs
    if (typeof r !== 'object' || r === null || typeof r.enabled !== 'boolean') return undefined
    return {
      enabled: r.enabled,
      people: Array.isArray(r.people) ? r.people.filter(isPersonId) : [],
      leadMinutes: typeof r.leadMinutes === 'number' ? r.leadMinutes : 15,
    }
  },
)

export const useReminderPrefs = () => useStore(prefsStore)

export type PushSupport = 'supported' | 'needs-install' | 'unsupported'

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  // באייפון התראות עובדות רק מאפליקציה שהותקנה למסך הבית
  if (ios && !standalone) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'supported'
}

const permission = () => ('Notification' in window ? Notification.permission : 'denied')
export const notificationsBlocked = () => permission() === 'denied'

export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/**
 * ה־service worker של האתר, כשהוא פעיל. בלי רישום (ב־dev, או כשהרישום נכשל) מחזירים null
 * מיד, במקום לחכות ל־serviceWorker.ready שלא יסתיים אף פעם.
 */
async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return null
  return registration.active ? registration : navigator.serviceWorker.ready
}

async function currentSubscription(create: boolean, code: string): Promise<PushSubscription | null> {
  const registration = await activeRegistration()
  if (!registration) {
    if (create) throw new Error('no service worker')
    return null
  }
  const existing = await registration.pushManager.getSubscription()
  if (existing || !create) return existing
  const publicKey = await dbRpc<string | null>('push_public_key', {}, { code })
  if (!publicKey) throw new Error('no push key')
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
}

async function save(subscription: PushSubscription, prefs: ReminderPrefs, code: string) {
  const json = subscription.toJSON()
  await dbRpc(
    'save_push_subscription',
    {
      p_endpoint: subscription.endpoint,
      p_p256dh: json.keys?.p256dh,
      p_auth: json.keys?.auth,
      p_people: prefs.people,
      p_lead_minutes: prefs.leadMinutes,
    },
    { code },
  )
}

export type EnableResult = 'ok' | 'denied' | 'no-family' | 'error'

/** בתוך לחיצה: מבקש רשות, נרשם, ושומר בשרת. */
export async function enableReminders(): Promise<EnableResult> {
  const code = getFamilyCode()
  if (!code) return 'no-family'
  try {
    if ((await Notification.requestPermission()) !== 'granted') return 'denied'
    const subscription = await currentSubscription(true, code)
    const prefs = { ...prefsStore.get(), enabled: true }
    await save(subscription!, prefs, code)
    prefsStore.set(prefs)
    return 'ok'
  } catch {
    return 'error'
  }
}

/** שינוי העדפות (על מי, כמה דקות לפני). מחזיר false אם השמירה בשרת נכשלה. */
export async function updateReminders(patch: Partial<Omit<ReminderPrefs, 'enabled'>>): Promise<boolean> {
  const prefs = { ...prefsStore.get(), ...patch }
  prefsStore.set(prefs)
  const code = getFamilyCode()
  if (!prefs.enabled || !code) return true
  try {
    const subscription = await currentSubscription(false, code)
    if (subscription) await save(subscription, prefs, code)
    return true
  } catch {
    return false
  }
}

export async function disableReminders() {
  prefsStore.set((p) => ({ ...p, enabled: false }))
  try {
    const registration = await activeRegistration()
    const subscription = registration && (await registration.pushManager.getSubscription())
    if (!subscription) return
    const code = getFamilyCode()
    if (code) await dbRpc('delete_push_subscription', { p_endpoint: subscription.endpoint }, { code })
    await subscription.unsubscribe()
  } catch {
    // בלי רשת: השרת ימחק את ההרשמה כשההתראה הבאה תיכשל
  }
}

/** בפתיחת האפליקציה: מוודא שהשרת מכיר את ההרשמה העדכנית (הדפדפן מחליף אותה לפעמים). */
export async function resyncReminders() {
  const prefs = prefsStore.get()
  const code = getFamilyCode()
  if (!prefs.enabled || !code || pushSupport() !== 'supported' || permission() !== 'granted') return
  try {
    const subscription = await currentSubscription(true, code)
    if (subscription) await save(subscription, prefs, code)
  } catch {
    // ננסה שוב בפתיחה הבאה
  }
}
