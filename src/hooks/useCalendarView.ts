import { createStore, useStore } from '../lib/store'

/**
 * איזו תצוגה פתוחה ביומן. ברירת המחדל: היום, בתצוגת יום.
 * בתוך אותה פתיחה של האפליקציה התצוגה נשמרת, אבל כל פתיחה חדשה מתחילה שוב ביום של היום.
 */
export const CALENDAR_VIEWS = ['day', 'week', 'month', 'year'] as const
export type CalendarView = (typeof CALENDAR_VIEWS)[number]

const viewStore = createStore<CalendarView>('day')

export const useCalendarView = () => useStore(viewStore)
export const setCalendarView = (view: CalendarView) => viewStore.set(view)
