import { dayTone, notableNames } from '../../hooks/useJewishCalendar'
import type { PersonFilter } from '../../lib/family'
import { hebrewMonthsSpan } from '../../lib/hebrewDate'
import { expandOccurrences, forPerson } from '../../lib/occurrences'
import {
  addMonths,
  firstOfMonth,
  formatMonthYear,
  HEBREW_DAY_LETTERS,
  lastOfMonth,
  monthGrid,
  monthOf,
  weekdayOf,
  type IsoDate,
  type MonthKey,
} from '../../lib/time'
import type { DayNote } from '../../services/hebcal'
import type { CalendarEvent } from '../../services/shared'
import { CalendarLegend } from './CalendarLegend'

const YEAR_MONTHS = 12
/** כמה שמות של חגים להציג מתחת לכל חודש */
const NAMES_SHOWN = 3

/** תצוגת שנה: 12 החודשים הקרובים. לחיצה על חודש פותחת אותו בתצוגת החודש. */
export function YearView({
  events,
  filter,
  today,
  notes,
  thisMonth,
  onOpenMonth,
}: {
  events: CalendarEvent[]
  filter: PersonFilter
  today: IsoDate
  notes: Map<IsoDate, DayNote[]>
  thisMonth: MonthKey
  onOpenMonth: (month: MonthKey) => void
}) {
  const months = Array.from({ length: YEAR_MONTHS }, (_, i) => addMonths(thisMonth, i))
  const last = months[YEAR_MONTHS - 1]
  const occurrences = forPerson(expandOccurrences(events, firstOfMonth(thisMonth), lastOfMonth(last)), filter).filter(
    (o) => !o.skipped,
  )
  const eventDays = new Set(occurrences.map((o) => o.date))

  return (
    <section className="week-card" aria-labelledby="year-title">
      <h2 id="year-title" className="week-nav__title">
        12 החודשים הקרובים
        <span className="week-nav__range">
          {formatMonthYear(thisMonth)} – {formatMonthYear(last)}
        </span>
      </h2>

      <ol className="year-grid">
        {months.map((month) => {
          const monthNotes = monthGrid(month)
            .flat()
            .flatMap((d) => (d ? (notes.get(d) ?? []) : []))
          const names = notableNames(monthNotes)
          const count = occurrences.filter((o) => monthOf(o.date) === month).length
          const label = [
            `${formatMonthYear(month)}, ${hebrewMonthsSpan(month)}`,
            count > 0 ? `${count} ${count === 1 ? 'חוג או אירוע' : 'חוגים ואירועים'}` : 'אין חוגים או אירועים',
            names.length > 0 && names.join(', '),
            'לפתיחת החודש',
          ]
            .filter(Boolean)
            .join('. ')

          return (
            <li key={month}>
              <button type="button" className="year-month" aria-label={label} onClick={() => onOpenMonth(month)}>
                <span className="year-month__title" aria-hidden="true">
                  {formatMonthYear(month)}
                </span>
                <span className="year-month__hebrew" aria-hidden="true">
                  {hebrewMonthsSpan(month)}
                </span>
                <span className="year-month__grid" aria-hidden="true">
                  {HEBREW_DAY_LETTERS.map((letter) => (
                    <span key={letter} className="year-day year-day--weekday">
                      {letter.slice(0, 1)}
                    </span>
                  ))}
                  {monthGrid(month)
                    .flat()
                    .map((d, i) => {
                      if (!d) return <span key={`pad-${i}`} className="year-day" />
                      const tone = dayTone(notes.get(d) ?? [])
                      const classes = [
                        'year-day',
                        tone && `month-cell--${tone}`,
                        weekdayOf(d) === 6 && 'year-day--shabbat',
                        eventDays.has(d) && 'year-day--event',
                        d === today && 'year-day--today',
                      ]
                        .filter(Boolean)
                        .join(' ')
                      return (
                        <span key={d} className={classes}>
                          {Number(d.slice(8))}
                        </span>
                      )
                    })}
                </span>
                {names.length > 0 && (
                  <span className="year-month__names" aria-hidden="true">
                    {names.slice(0, NAMES_SHOWN).join(' · ')}
                    {names.length > NAMES_SHOWN && ` +${names.length - NAMES_SHOWN}`}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>

      <CalendarLegend withTasks={false} />
    </section>
  )
}
