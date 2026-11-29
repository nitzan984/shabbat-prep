import { visibleTasksOn } from '../../hooks/useTasks'
import type { PersonFilter } from '../../lib/family'
import { hebrewDate } from '../../lib/hebrewDate'
import { expandOccurrences, forPerson } from '../../lib/occurrences'
import { addDays, daysBetween, formatDayMonth, formatWeekday, type IsoDate } from '../../lib/time'
import type { DayNote } from '../../services/hebcal'
import type { CalendarEvent, Task } from '../../services/shared'
import { Icon } from '../ui/Icon'
import { DayPanel } from './DayPanel'
import type { EventEditing } from './EventDialog'

/** כמה ימים אפשר לזוז: אחורה עד מה שנטען מהשרת (62 יום), וקדימה שנה */
const DAYS_BACK = 60
const DAYS_AHEAD = 365

/** "היום", "מחר", "אתמול", או שם היום */
function dayName(day: IsoDate, today: IsoDate) {
  const offset = daysBetween(today, day)
  if (offset === 0) return 'היום'
  if (offset === 1) return 'מחר'
  if (offset === -1) return 'אתמול'
  return formatWeekday(day)
}

/** תצוגת יום: ברירת המחדל של היומן. חצים, החלקה, וחזרה מהירה להיום. */
export function DayView({
  events,
  tasks,
  filter,
  today,
  notes,
  day,
  onDayChange,
  onOpen,
}: {
  events: CalendarEvent[]
  tasks: Task[]
  filter: PersonFilter
  today: IsoDate
  notes: Map<IsoDate, DayNote[]>
  day: IsoDate
  onDayChange: (day: IsoDate) => void
  onOpen: (value: EventEditing) => void
}) {
  const offset = daysBetween(today, day)
  const heb = hebrewDate(day)
  const move = (delta: number) => {
    const next = Math.min(DAYS_AHEAD, Math.max(-DAYS_BACK, offset + delta))
    onDayChange(addDays(today, next))
  }
  const name = dayName(day, today)

  const header = (
    <div className="day-view__head">
      <div className="week-nav">
        <button type="button" className="icon-btn" aria-label="היום הקודם" disabled={offset <= -DAYS_BACK} onClick={() => move(-1)}>
          <Icon name="chevronRight" />
        </button>
        <h2 id="day-title" className="week-nav__title" aria-live="polite">
          {name}
          <span className="week-nav__range">
            {name === formatWeekday(day) ? '' : `${formatWeekday(day)}, `}
            {formatDayMonth(day)} · {heb.dayLabel} ב{heb.month}
          </span>
        </h2>
        <button type="button" className="icon-btn" aria-label="היום הבא" disabled={offset >= DAYS_AHEAD} onClick={() => move(1)}>
          <Icon name="chevronLeft" />
        </button>
      </div>
      {offset !== 0 && (
        <button type="button" className="btn btn--ghost btn--small week-today" onClick={() => onDayChange(today)}>
          חזרה להיום
        </button>
      )}
    </div>
  )

  return (
    <DayPanel
      day={day}
      today={today}
      occurrences={forPerson(expandOccurrences(events, day, day), filter)}
      tasks={visibleTasksOn(tasks, day, filter)}
      notes={notes.get(day) ?? []}
      filter={filter}
      onOpen={onOpen}
      header={header}
      onSwipe={(direction) => move(direction === 'next' ? 1 : -1)}
    />
  )
}
