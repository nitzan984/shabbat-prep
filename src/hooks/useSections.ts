import { israelDay } from '../lib/time'
import { createPersistentStore, useStore } from '../lib/store'
import type { WidgetId } from './useLayout'
import { useNow } from './useNow'
import type { Route } from './useRoute'

/**
 * אילו לשוניות מוצגות, ומתי. כל טלפון בוחר לעצמו (נשמר במכשיר).
 * היומן תמיד מוצג, כדי שהסרגל אף פעם לא יהיה ריק.
 */

export type SectionMode = 'always' | 'thu-fri' | 'hidden'
export const SECTION_MODES: SectionMode[] = ['always', 'thu-fri', 'hidden']

export const SECTIONS = ['shabbat', 'tasks', 'recipes', 'timer'] as const satisfies readonly Route[]
export type SectionId = (typeof SECTIONS)[number]

export type SectionModes = Record<SectionId, SectionMode>

/** שבת ומתכונים רלוונטיים רק לקראת שבת */
export const DEFAULT_MODES: SectionModes = { shabbat: 'thu-fri', tasks: 'always', recipes: 'thu-fri', timer: 'always' }

const isMode = (v: unknown): v is SectionMode => SECTION_MODES.includes(v as SectionMode)

const sectionsStore = createPersistentStore<SectionModes>(
  'sections',
  () => ({ ...DEFAULT_MODES }),
  (raw) => {
    if (typeof raw !== 'object' || raw === null) return undefined
    const r = raw as Record<string, unknown>
    // מצב חסר או לא תקין (למשל לשונית חדשה) מקבל את ברירת המחדל
    return Object.fromEntries(SECTIONS.map((id) => [id, isMode(r[id]) ? r[id] : DEFAULT_MODES[id]])) as SectionModes
  },
)

export const useSectionModes = () => useStore(sectionsStore)
export const setSectionMode = (id: SectionId, mode: SectionMode) => sectionsStore.set((s) => ({ ...s, [id]: mode }))

/** חמישי ושישי (0 = ראשון) */
const isThuFri = (weekday: number) => weekday === 4 || weekday === 5

export const isShown = (mode: SectionMode, weekday: number) => mode === 'always' || (mode === 'thu-fri' && isThuFri(weekday))

/** האם מסך מוצג ביום הזה. היומן תמיד. */
export function routeShown(route: Route, modes: SectionModes, weekday: number): boolean {
  return route === 'week' || isShown(modes[route], weekday)
}

/** המסך שנפתח בלי כתובת: לקראת שבת (חמישי עד שבת) השבת, אם היא מוצגת היום; אחרת היומן */
export function defaultRoute(now: number): Route {
  const { weekday } = israelDay(now)
  return weekday >= 4 && routeShown('shabbat', sectionsStore.get(), weekday) ? 'shabbat' : 'week'
}

/** אילו מסכים מוצגים היום. מתעדכן כשהיום מתחלף או כשמשנים הגדרה. */
export function useShownToday(): (route: Route) => boolean {
  const modes = useSectionModes()
  const { weekday } = israelDay(useNow(60_000))
  return (route) => routeShown(route, modes, weekday)
}

/** הלשונית שכל ווידג'ט בלוח שייך אליה (במסך רחב) */
export const WIDGET_SECTION: Record<WidgetId, SectionId> = {
  timer: 'timer',
  tasks: 'tasks',
  checklist: 'tasks',
  recipes: 'recipes',
}
