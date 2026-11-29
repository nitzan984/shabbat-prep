import { useState } from 'react'
import { visibleTasksOn } from '../../hooks/useTasks'
import type { PersonFilter } from '../../lib/family'
import { expandOccurrences, forPerson } from '../../lib/occurrences'
import {
  addDays,
  formatDayMonth,
  formatShortDate,
  formatWeekday,
  HEBREW_DAY_LETTERS,
  weekStartOf,
  type IsoDate,
} from '../../lib/time'
import type { DayNote } from '../../services/hebcal'
import type { CalendarEvent, Task } from '../../services/shared'
import { Icon } from '../ui/Icon'
import { AgendaList, DayPanel } from './DayPanel'
import type { EventEditing } from './EventDialog'

const WEEKS_BACK = 5
const WEEKS_AHEAD = 5
const AGENDA_DAYS = 30

/** תצוגת שבוע: ראשון עד שישי, היום שנבחר, וחודש קדימה. */
export function WeekView({
  events,
  tasks,
  filter,
  today,
  weekday,
  notes,
  onOpen,
}: {
  events: CalendarEvent[]
  tasks: Task[]
  filter: PersonFilter
  today: IsoDate
  weekday: number
  notes: Map<IsoDate, DayNote[]>
  onOpen: (value: EventEditing) => void
}) {
  const thisWeek = weekStartOf(today)
  // מצב ניווט מקומי: איזה שבוע ואיזה יום פתוחים
  const [weekOffset, setWeekOffset] = useState(0)
  const [selected, setSelected] = useState<IsoDate>(() => (weekday === 6 ? addDays(today, 1) : today))

  const weekStart = addDays(thisWeek, weekOffset * 7)
  const days = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i))
  const day = days.includes(selected) ? selected : days.includes(today) ? today : days[0]

  const weekOccurrences = forPerson(expandOccurrences(events, days[0], days[5]), filter)
  const agenda = forPerson(expandOccurrences(events, today, addDays(today, AGENDA_DAYS)), filter)

  const moveWeek = (delta: number) => {
    const next = Math.min(WEEKS_AHEAD, Math.max(-WEEKS_BACK, weekOffset + delta))
    setWeekOffset(next)
    setSelected(next === 0 ? today : addDays(thisWeek, next * 7))
  }

  const weekLabel =
    weekOffset === 0 ? 'השבוע' : weekOffset === 1 ? 'שבוע הבא' : weekOffset === -1 ? 'שבוע שעבר' : `${formatShortDate(days[0])}–${formatShortDate(days[5])}`

  return (
    <>
      <section className="week-card" aria-labelledby="week-title">
        <div className="week-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label="השבוע הקודם"
            disabled={weekOffset <= -WEEKS_BACK}
            onClick={() => moveWeek(-1)}
          >
            <Icon name="chevronRight" />
          </button>
          <h2 id="week-title" className="week-nav__title">
            {weekLabel}
            <span className="week-nav__range">
              {formatDayMonth(days[0])} – {formatDayMonth(days[5])}
            </span>
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="השבוע הבא"
            disabled={weekOffset >= WEEKS_AHEAD}
            onClick={() => moveWeek(1)}
          >
            <Icon name="chevronLeft" />
          </button>
        </div>

        <div className="day-strip" role="group" aria-label="בחירת יום">
          {days.map((d, i) => {
            const count = weekOccurrences.filter((o) => o.date === d && !o.skipped).length
            const openTasks = visibleTasksOn(tasks, d, filter).filter((t) => !t.done).length
            return (
              <button
                key={d}
                type="button"
                className={`day-btn${d === today ? ' day-btn--today' : ''}`}
                aria-pressed={d === day}
                aria-label={`${formatWeekday(d)} ${formatDayMonth(d)}${d === today ? ', היום' : ''}${count ? `, ${count} אירועים` : ''}${openTasks ? `, ${openTasks} משימות` : ''}`}
                onClick={() => setSelected(d)}
              >
                <span className="day-btn__letter" aria-hidden="true">
                  {HEBREW_DAY_LETTERS[i]}
                </span>
                <span className="day-btn__num" aria-hidden="true">
                  {Number(d.slice(8))}
                </span>
                <span className="day-btn__dots" aria-hidden="true">
                  {count > 0 && <span className="dot dot--event" />}
                  {openTasks > 0 && <span className="dot dot--task" />}
                </span>
              </button>
            )
          })}
        </div>
        {weekOffset !== 0 && (
          <button type="button" className="btn btn--ghost btn--small week-today" onClick={() => moveWeek(-weekOffset)}>
            חזרה להשבוע
          </button>
        )}
      </section>

      <div className="week-columns">
        <DayPanel
          day={day}
          today={today}
          occurrences={weekOccurrences.filter((o) => o.date === day)}
          tasks={visibleTasksOn(tasks, day, filter)}
          notes={notes.get(day) ?? []}
          filter={filter}
          onOpen={onOpen}
        />

        <section className="week-card agenda" id="month-agenda" aria-labelledby="agenda-title">
          <div className="section-head">
            <h2 id="agenda-title" className="day-panel__title">
              חודש קדימה
            </h2>
            <button
              type="button"
              className="btn btn--soft btn--small"
              onClick={() => onOpen({ mode: 'new', date: day, person: filter === 'all' ? null : filter })}
            >
              <Icon name="plus" size={18} />
              חוג או אירוע
            </button>
          </div>
          {agenda.length === 0 ? (
            <p className="muted day-panel__empty">אין חוגים או אירועים ב־30 הימים הקרובים.</p>
          ) : (
            <AgendaList occurrences={agenda} today={today} onOpen={onOpen} />
          )}
        </section>
      </div>
    </>
  )
}
