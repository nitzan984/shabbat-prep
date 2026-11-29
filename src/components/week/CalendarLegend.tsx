import type { DayTone } from '../../hooks/useJewishCalendar'

const TONES: { tone: DayTone; label: string }[] = [
  { tone: 'yomtov', label: 'יום טוב' },
  { tone: 'holiday', label: 'חג' },
  { tone: 'fast', label: 'צום' },
  { tone: 'national', label: 'יום לאומי' },
  { tone: 'roshchodesh', label: 'ראש חודש' },
]

/** מקרא לצבעים בלוח החודש והשנה */
export function CalendarLegend({ withTasks = true }: { withTasks?: boolean }) {
  return (
    <ul className="calendar-legend" aria-label="מקרא">
      {TONES.map(({ tone, label }) => (
        <li key={tone}>
          <span className={`calendar-legend__swatch month-cell--${tone}`} aria-hidden="true" />
          {label}
        </li>
      ))}
      <li>
        <span className="dot dot--person dot--family" aria-hidden="true" />
        חוג או אירוע
      </li>
      {withTasks && (
        <li>
          <span className="dot dot--task" aria-hidden="true" />
          משימה
        </li>
      )}
    </ul>
  )
}
