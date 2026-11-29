import { useState } from 'react'
import { dayTone } from '../../hooks/useJewishCalendar'
import { visibleTasksOn } from '../../hooks/useTasks'
import { PEOPLE, type PersonFilter } from '../../lib/family'
import { hebrewDate, hebrewMonthsSpan } from '../../lib/hebrewDate'
import { expandOccurrences, forPerson, type Occurrence } from '../../lib/occurrences'
import {
  addMonths,
  firstOfMonth,
  formatDayMonth,
  formatMonthYear,
  formatWeekday,
  HEBREW_DAY_LETTERS,
  lastOfMonth,
  monthGrid,
  monthOf,
  monthsBetween,
  weekdayOf,
  type IsoDate,
  type MonthKey,
} from '../../lib/time'
import type { DayNote } from '../../services/hebcal'
import type { CalendarEvent, Task } from '../../services/shared'
import { Icon } from '../ui/Icon'
import { CalendarLegend } from './CalendarLegend'
import { DayPanel } from './DayPanel'
import type { EventEditing } from './EventDialog'

/** חודש אחד אחורה ו־11 קדימה: אותו טווח שהלוח העברי והנתונים נטענים בו */
const MONTHS_BACK = 1
const MONTHS_AHEAD = 11

/** הסדר של הנקודות בתא: לפי סדר בני המשפחה, ו"כל המשפחה" בסוף */
const DOT_ORDER = [...PEOPLE.map((p) => p.id), 'family'] as const

/** שם קצר לתא במסך רחב: "חנוכה: ג׳ נרות" → "חנוכה", "פרשת וישב" → "וישב" */
const shortTitle = (note: DayNote) => (note.kind === 'parasha' ? note.title.replace(/^פרשת /, '') : note.title.split(':')[0])

/** הכתוב בתא: קודם חג או צום, ואם אין אז ראש חודש או פרשה */
const cellNote = (notes: DayNote[]) =>
  notes.find((n) => n.kind !== 'parasha' && n.kind !== 'roshchodesh') ?? notes.find((n) => n.kind === 'roshchodesh') ?? notes[0]

/** תצוגת חודש: לוח מראשון עד שבת, ומתחתיו היום שנבחר. */
export function MonthView({
  events,
  tasks,
  filter,
  today,
  notes,
  month,
  thisMonth,
  onMonthChange,
  onOpen,
}: {
  events: CalendarEvent[]
  tasks: Task[]
  filter: PersonFilter
  today: IsoDate
  notes: Map<IsoDate, DayNote[]>
  month: MonthKey
  thisMonth: MonthKey
  onMonthChange: (month: MonthKey) => void
  onOpen: (value: EventEditing) => void
}) {
  const [selected, setSelected] = useState<IsoDate>(today)
  const offset = monthsBetween(thisMonth, month)
  const day = monthOf(selected) === month ? selected : monthOf(today) === month ? today : firstOfMonth(month)

  const occurrences = forPerson(expandOccurrences(events, firstOfMonth(month), lastOfMonth(month)), filter)
  const onDay = (d: IsoDate) => occurrences.filter((o) => o.date === d)

  const move = (delta: number) => {
    const next = Math.min(MONTHS_AHEAD, Math.max(-MONTHS_BACK, offset + delta))
    onMonthChange(addMonths(thisMonth, next))
  }

  return (
    <div className="month-layout">
      <section className="week-card" aria-labelledby="month-title">
        <div className="week-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label="החודש הקודם"
            disabled={offset <= -MONTHS_BACK}
            onClick={() => move(-1)}
          >
            <Icon name="chevronRight" />
          </button>
          <h2 id="month-title" className="week-nav__title">
            {formatMonthYear(month)}
            <span className="week-nav__range">{hebrewMonthsSpan(month)}</span>
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="החודש הבא"
            disabled={offset >= MONTHS_AHEAD}
            onClick={() => move(1)}
          >
            <Icon name="chevronLeft" />
          </button>
        </div>

        <div className="month-grid" role="group" aria-label="ימי החודש">
          {HEBREW_DAY_LETTERS.map((letter) => (
            <span key={letter} className="month-grid__weekday" aria-hidden="true">
              {letter}
            </span>
          ))}
          {monthGrid(month)
            .flat()
            .map((d, i) =>
              d ? (
                <MonthCell
                  key={d}
                  date={d}
                  today={today}
                  selected={d === day}
                  occurrences={onDay(d)}
                  openTasks={visibleTasksOn(tasks, d, filter).filter((t) => !t.done).length}
                  notes={notes.get(d) ?? []}
                  onSelect={() => setSelected(d)}
                />
              ) : (
                <span key={`pad-${i}`} className="month-cell month-cell--pad" aria-hidden="true" />
              ),
            )}
        </div>

        <CalendarLegend />

        {offset !== 0 && (
          <button type="button" className="btn btn--ghost btn--small week-today" onClick={() => onMonthChange(thisMonth)}>
            חזרה לחודש הזה
          </button>
        )}
      </section>

      <DayPanel
        day={day}
        today={today}
        occurrences={onDay(day)}
        tasks={visibleTasksOn(tasks, day, filter)}
        notes={notes.get(day) ?? []}
        filter={filter}
        onOpen={onOpen}
      />
    </div>
  )
}

function MonthCell({
  date,
  today,
  selected,
  occurrences,
  openTasks,
  notes,
  onSelect,
}: {
  date: IsoDate
  today: IsoDate
  selected: boolean
  occurrences: Occurrence[]
  openTasks: number
  notes: DayNote[]
  onSelect: () => void
}) {
  const heb = hebrewDate(date)
  const active = occurrences.filter((o) => !o.skipped)
  const people = new Set(active.map((o) => o.event.person ?? 'family'))
  const tone = dayTone(notes)
  const note = notes.length > 0 ? cellNote(notes) : null

  const label = [
    `${formatWeekday(date)} ${formatDayMonth(date)}`,
    `${heb.dayLabel} ב${heb.month}`,
    date === today && 'היום',
    ...notes.map((n) => n.title),
    active.length > 0 && `${active.length} ${active.length === 1 ? 'חוג או אירוע' : 'חוגים ואירועים'}`,
    openTasks > 0 && `${openTasks} ${openTasks === 1 ? 'משימה' : 'משימות'}`,
  ]
    .filter(Boolean)
    .join(', ')

  const classes = [
    'month-cell',
    date === today && 'month-cell--today',
    weekdayOf(date) === 6 && 'month-cell--shabbat',
    tone && `month-cell--${tone}`,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button type="button" className={classes} aria-pressed={selected} aria-label={label} onClick={onSelect}>
      <span className="month-cell__num" aria-hidden="true">
        {Number(date.slice(8))}
      </span>
      <span className="month-cell__heb" aria-hidden="true">
        {heb.dayLabel}
      </span>
      {note && (
        <span className="month-cell__note" aria-hidden="true">
          {shortTitle(note)}
        </span>
      )}
      <span className="month-cell__dots" aria-hidden="true">
        {DOT_ORDER.filter((id) => people.has(id)).map((id) => (
          <span key={id} className={`dot dot--person dot--${id}`} />
        ))}
        {openTasks > 0 && <span className="dot dot--task" />}
      </span>
    </button>
  )
}
