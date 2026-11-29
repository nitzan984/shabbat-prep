import { useRef, useState } from 'react'
import { setCalendarView, useCalendarView, type CalendarView } from '../../hooks/useCalendarView'
import { setPersonFilter, useEvents, usePersonFilter } from '../../hooks/useEvents'
import { notesByDate, useJewishCalendar } from '../../hooks/useJewishCalendar'
import { useNow } from '../../hooks/useNow'
import { useTasks } from '../../hooks/useTasks'
import { PEOPLE, type PersonFilter } from '../../lib/family'
import { addMonths, israelDay, monthOf, type IsoDate, type MonthKey } from '../../lib/time'
import type { CalendarEvent, Task } from '../../services/shared'
import { SharedBoundary } from '../FamilyGate'
import { DayView } from './DayView'
import { EventDialog, type EventEditing } from './EventDialog'
import { MonthView } from './MonthView'
import { WeekView } from './WeekView'
import { YearView } from './YearView'

/** היומן: חוגים, אירועים ומשימות של המשפחה, בתצוגת יום (ברירת המחדל), שבוע, חודש או שנה. */
export function WeekScreen() {
  const tasksQuery = useTasks()
  const eventsQuery = useEvents()
  // שתי הרשימות משותפות; מציגים את השער/הטעינה פעם אחת
  const combined = {
    ...eventsQuery,
    data: tasksQuery.data && eventsQuery.data ? { tasks: tasksQuery.data, events: eventsQuery.data } : undefined,
    status: tasksQuery.status === 'error' ? tasksQuery.status : eventsQuery.status,
    refetch: () => {
      tasksQuery.refetch()
      eventsQuery.refetch()
    },
  }
  return (
    <SharedBoundary query={combined} errorText="לא הצלחנו לטעון את היומן.">
      {({ tasks, events }) => <Calendar tasks={tasks} events={events} />}
    </SharedBoundary>
  )
}

const VIEW_LABELS: Record<CalendarView, string> = { day: 'יום', week: 'שבוע', month: 'חודש', year: 'שנה' }

function Calendar({ tasks, events }: { tasks: Task[]; events: CalendarEvent[] }) {
  const now = useNow(60_000)
  const { iso: today, weekday } = israelDay(now)
  const thisMonth = monthOf(today)
  const view = useCalendarView()
  const filter = usePersonFilter()
  // החודש שפתוח בתצוגת החודש (משותף עם תצוגת השנה, שפותחת חודש בלחיצה)
  const [month, setMonth] = useState<MonthKey>(thisMonth)
  // היום שפתוח בתצוגת יום
  const [day, setDay] = useState<IsoDate>(today)
  const [editing, setEditing] = useState<EventEditing | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  // הלוח העברי מתחיל חודש אחד אחורה, כמו הניווט בתצוגת החודש
  const notes = notesByDate(useJewishCalendar(addMonths(thisMonth, -1)))

  const open = (value: EventEditing) => {
    setEditing(value)
    dialogRef.current?.showModal()
  }

  const openMonth = (key: MonthKey) => {
    setMonth(key)
    setCalendarView('month')
    window.scrollTo({ top: 0 })
  }

  const shared = { events, tasks, filter, today, notes, onOpen: open }

  return (
    <div className="week">
      <div className="view-switch" role="group" aria-label="תצוגה">
        {(Object.keys(VIEW_LABELS) as CalendarView[]).map((v) => (
          <button key={v} type="button" className="view-switch__btn" aria-pressed={view === v} onClick={() => setCalendarView(v)}>
            {VIEW_LABELS[v]}
          </button>
        ))}
      </div>

      <div className="person-filter" role="group" aria-label="של מי">
        {(['all', ...PEOPLE.map((p) => p.id)] as PersonFilter[]).map((id) => (
          <button
            key={id}
            type="button"
            className={`person-chip person-chip--${id}`}
            aria-pressed={filter === id}
            onClick={() => setPersonFilter(id)}
          >
            {id === 'all' ? 'כולם' : PEOPLE.find((p) => p.id === id)?.name}
          </button>
        ))}
      </div>

      {view === 'day' && <DayView {...shared} day={day} onDayChange={setDay} />}
      {view === 'week' && <WeekView {...shared} weekday={weekday} />}
      {view === 'month' && <MonthView {...shared} month={month} thisMonth={thisMonth} onMonthChange={setMonth} />}
      {view === 'year' && <YearView {...shared} thisMonth={thisMonth} onOpenMonth={openMonth} />}

      <EventDialog ref={dialogRef} editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
