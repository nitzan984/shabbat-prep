import type { ReactNode, TouchEvent } from 'react'
import { taskActions } from '../../hooks/useTasks'
import type { PersonFilter } from '../../lib/family'
import { hebrewDate } from '../../lib/hebrewDate'
import { timeRange, type Occurrence } from '../../lib/occurrences'
import { addDays, formatDayMonth, formatGregorianLong, formatWeekday, type IsoDate } from '../../lib/time'
import { toneOf } from '../../hooks/useJewishCalendar'
import type { DayNote } from '../../services/hebcal'
import type { Task } from '../../services/shared'
import { Icon } from '../ui/Icon'
import { PersonTag } from '../ui/PersonSelect'
import { ItemList } from '../widgets/ItemList'
import type { EventEditing } from './EventDialog'

/** פתיחת מפגש לעריכה: בחוג שבועי גם המפגש הספציפי (כדי לבטל רק אותו) */
const editOccurrence = (o: Occurrence): EventEditing => ({
  mode: 'edit',
  event: o.event,
  occurrence: o.event.repeat === 'weekly' ? { date: o.date, skipped: o.skipped } : null,
})

/**
 * פרטי יום אחד: מה כתוב בלוח, חוגים ואירועים, ומשימות. משותף לתצוגות היום, השבוע והחודש.
 * header: כותרת משלה (בתצוגת יום: עם חצים), במקום שם היום. חייבת לכלול כותרת עם id="day-title".
 * onSwipe: החלקה אופקית על הכרטיס (בתצוגת יום: מעבר בין ימים).
 */
export function DayPanel({
  day,
  today,
  occurrences,
  tasks,
  notes,
  filter,
  onOpen,
  header,
  onSwipe,
}: {
  day: IsoDate
  today: IsoDate
  occurrences: Occurrence[]
  tasks: Task[]
  notes: DayNote[]
  filter: PersonFilter
  onOpen: (value: EventEditing) => void
  header?: ReactNode
  onSwipe?: (direction: 'next' | 'previous') => void
}) {
  const heb = hebrewDate(day)
  const swipe = onSwipe ? swipeHandlers(onSwipe) : {}
  return (
    <section className="week-card day-panel" aria-labelledby="day-title" {...swipe}>
      {header ?? (
        <h2 id="day-title" className="day-panel__title">
          {day === today ? 'היום · ' : ''}
          {formatGregorianLong(day).replace(/ \d{4}$/, '')}
          <span className="day-panel__hebrew">
            {heb.dayLabel} ב{heb.month}
          </span>
        </h2>
      )}

      {notes.length > 0 && <DayNotes notes={notes} />}

      <div className="day-panel__section">
        <div className="section-head">
          <h3>חוגים ואירועים</h3>
          <button
            type="button"
            className="btn btn--soft btn--small"
            onClick={() => onOpen({ mode: 'new', date: day, person: filter === 'all' ? null : filter })}
          >
            <Icon name="plus" size={18} />
            הוספה
          </button>
        </div>
        {occurrences.length === 0 ? (
          <p className="muted day-panel__empty">אין חוגים או אירועים ביום הזה.</p>
        ) : (
          <ul className="occurrences">
            {occurrences.map((o) => (
              <li key={`${o.event.id}-${o.date}`}>
                <OccurrenceRow occurrence={o} onOpen={() => onOpen(editOccurrence(o))} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="day-panel__section widget--tasks">
        <div className="section-head">
          <h3>משימות</h3>
        </div>
        <ItemList
          key={`${day}-${filter}`}
          idPrefix={`wt-${day}`}
          items={tasks}
          inputLabel={`משימה ל${formatWeekday(day)}`}
          placeholder="משימה חדשה"
          emptyText={filter === 'all' ? 'אין משימות ליום הזה.' : 'אין משימות שלו או שלה ביום הזה.'}
          onAdd={(text, who) => taskActions.add('weekday', text, who, day)}
          onToggle={taskActions.toggle}
          onRemove={taskActions.remove}
          onAssign={taskActions.assign}
          defaultAssignee={filter === 'all' ? null : filter}
          compact
        />
      </div>
    </section>
  )
}

const NOTE_LABEL: Record<DayNote['kind'], string> = {
  holiday: 'חג',
  fast: 'צום',
  roshchodesh: 'ראש חודש',
  parasha: 'פרשת השבוע',
  national: 'יום לאומי',
}

/** חגים, צומות, ראש חודש ופרשה ביום שנבחר */
function DayNotes({ notes }: { notes: DayNote[] }) {
  return (
    <div className="day-panel__section">
      <div className="section-head">
        <h3>בלוח</h3>
      </div>
      <ul className="day-notes">
        {notes.map((note) => (
          <li key={`${note.kind}-${note.title}`} className={`day-note day-note--${toneOf(note)}`}>
            <span className="sr-only">{note.yomtov ? 'יום טוב' : NOTE_LABEL[note.kind]}: </span>
            {note.title}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function OccurrenceRow({ occurrence, onOpen }: { occurrence: Occurrence; onOpen: () => void }) {
  const { event, skipped } = occurrence
  const time = timeRange(event)
  return (
    <button type="button" className={`occurrence${skipped ? ' occurrence--skipped' : ''}`} onClick={onOpen}>
      <span className="occurrence__time" dir="ltr">
        {time ?? 'כל היום'}
      </span>
      <span className="occurrence__main">
        <span className="occurrence__title">
          {event.kind === 'class' && <Icon name="reset" size={16} className="occurrence__repeat" />}
          {event.title}
          {skipped && <span className="occurrence__cancelled"> · בוטל</span>}
        </span>
        {event.notes && <span className="occurrence__notes">{event.notes}</span>}
      </span>
      <PersonTag person={event.person} familyLabel="כל המשפחה" />
      <span className="sr-only">{event.kind === 'class' ? '(חוג שבועי)' : '(אירוע)'}, לעריכה</span>
    </button>
  )
}

export function AgendaList({
  occurrences,
  today,
  onOpen,
}: {
  occurrences: Occurrence[]
  today: IsoDate
  onOpen: (value: EventEditing) => void
}) {
  const byDate = new Map<IsoDate, Occurrence[]>()
  occurrences.forEach((o) => byDate.set(o.date, [...(byDate.get(o.date) ?? []), o]))
  return (
    <ol className="agenda__days">
      {[...byDate].map(([date, items]) => (
        <li key={date} className="agenda__day">
          <h3 className="agenda__date">
            {date === today ? 'היום' : date === addDays(today, 1) ? 'מחר' : formatWeekday(date)}
            <span className="agenda__date-num">{formatDayMonth(date)}</span>
          </h3>
          <ul className="occurrences">
            {items.map((o) => (
              <li key={`${o.event.id}-${o.date}`}>
                <OccurrenceRow occurrence={o} onOpen={() => onOpen(editOccurrence(o))} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

/**
 * החלקה אופקית ברורה (לפחות 60px, ופי שניים יותר מאשר אנכית), לא מתוך שדה טקסט.
 * מימין לשמאל: גרירה ימינה מביאה את היום הבא (שנמצא משמאל, כמו החץ).
 */
function swipeHandlers(onSwipe: (direction: 'next' | 'previous') => void) {
  let start: { x: number; y: number } | null = null
  return {
    onTouchStart: (e: TouchEvent) => {
      const target = e.target as HTMLElement
      start = target.closest('input, textarea, select') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
    },
    onTouchEnd: (e: TouchEvent) => {
      if (!start) return
      const dx = e.changedTouches[0].clientX - start.x
      const dy = e.changedTouches[0].clientY - start.y
      start = null
      if (Math.abs(dx) >= 60 && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx > 0 ? 'next' : 'previous')
    },
  }
}
