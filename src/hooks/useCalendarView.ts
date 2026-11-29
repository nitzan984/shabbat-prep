import { createPersistentStore, useStore } from '../lib/store'

/** איזו תצוגה פתוחה ביומן. נשמר במכשיר, כדי לחזור לאותה תצוגה בפתיחה הבאה. */
export const CALENDAR_VIEWS = ['week', 'month', 'year'] as const
export type CalendarView = (typeof CALENDAR_VIEWS)[number]

const isView = (v: unknown): v is CalendarView => CALENDAR_VIEWS.includes(v as CalendarView)

const viewStore = createPersistentStore<CalendarView>(
  'calendar-view',
  () => 'week',
  (raw) => (isView(raw) ? raw : undefined),
)

export const useCalendarView = () => useStore(viewStore)
export const setCalendarView = (view: CalendarView) => viewStore.set(view)
