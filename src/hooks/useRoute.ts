import { useSyncExternalStore } from 'react'
import { defaultRoute } from './useSections'

/**
 * המסך הנוכחי, לפי ה־hash בכתובת (#/tasks). בטלפון כל טאב בסרגל התחתון הוא מסך;
 * במסך רחב יש שני מסכים: לוח השבת והיומן.
 */

export const ROUTES = ['shabbat', 'tasks', 'week', 'recipes', 'timer'] as const
export type Route = (typeof ROUTES)[number]

const parse = (hash: string): Route | null => {
  const name = hash.replace(/^#\/?/, '').split(/[?&]/)[0]
  return ROUTES.includes(name as Route) ? (name as Route) : null
}

// בלי hash: לפי היום ולפי הלשוניות שמוצגות (useSections)
let current: Route = typeof location === 'undefined' ? 'week' : (parse(location.hash) ?? defaultRoute(Date.now()))
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = parse(location.hash)
    if (next && next !== current) {
      current = next
      emit()
    }
  })
}

/** מעבר מסך. replaceState: כמו סרגל ניווט של אפליקציה, בלי לערום היסטוריה. */
export function navigate(route: Route) {
  if (route !== current) {
    current = route
    history.replaceState(null, '', `#/${route}`)
    emit()
  }
  window.scrollTo({ top: 0 })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useRoute = () => useSyncExternalStore(subscribe, () => current)
