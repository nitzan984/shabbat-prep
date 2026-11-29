import { SECTION_MODES, SECTIONS, setSectionMode, useSectionModes, type SectionId, type SectionMode } from '../../hooks/useSections'
import { Icon, type IconName } from '../ui/Icon'

const SECTION_META: Record<SectionId, { label: string; icon: IconName }> = {
  shabbat: { label: 'שבת', icon: 'candle' },
  tasks: { label: 'משימות לשבת', icon: 'list' },
  recipes: { label: 'מתכונים', icon: 'chef' },
  timer: { label: 'טיימר', icon: 'timer' },
}

const MODE_LABEL: Record<SectionMode, string> = {
  always: 'תמיד',
  'thu-fri': 'חמישי–שישי',
  hidden: 'מוסתר',
}

/** הגדרות: אילו לשוניות מוצגות ומתי. נשמר בטלפון הזה בלבד. */
export function SectionsSection() {
  const modes = useSectionModes()
  return (
    <section className="sheet__section" aria-labelledby="menu-sections">
      <h3 id="menu-sections" className="sheet__subtitle">
        <Icon name="layout" size={22} />
        לשוניות
      </h3>
      <p className="sheet__hint">מה מופיע בסרגל בטלפון הזה. היומן מופיע תמיד.</p>
      <ul className="sections-list">
        {SECTIONS.map((id) => {
          const meta = SECTION_META[id]
          return (
            <li key={id} className="sections-list__row">
              <span id={`section-${id}`} className="sections-list__name">
                <Icon name={meta.icon} size={20} />
                {meta.label}
              </span>
              <div className="segmented" role="group" aria-labelledby={`section-${id}`}>
                {SECTION_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className="segmented__btn"
                    aria-pressed={modes[id] === mode}
                    onClick={() => setSectionMode(id, mode)}
                  >
                    {MODE_LABEL[mode]}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
