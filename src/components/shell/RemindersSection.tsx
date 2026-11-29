import { useState } from 'react'
import { showToast } from '../../hooks/useNotices'
import { PEOPLE, type PersonId } from '../../lib/family'
import { hasNativeAlarm } from '../../lib/nativeAlarm'
import {
  disableReminders,
  enableReminders,
  LEAD_OPTIONS,
  notificationsBlocked,
  pushSupport,
  updateReminders,
  useReminderPrefs,
} from '../../lib/push'
import { Icon } from '../ui/Icon'

const leadLabel = (minutes: number) => (minutes === 60 ? 'שעה' : `${minutes} דק׳`)

/** הגדרות: התראה לפני חוגים ואירועים, גם כשהאפליקציה סגורה. */
export function RemindersSection() {
  const prefs = useReminderPrefs()
  const [busy, setBusy] = useState(false)
  const support = pushSupport()

  const turnOn = async () => {
    setBusy(true)
    const result = await enableReminders()
    setBusy(false)
    if (result === 'ok') showToast('התזכורות הופעלו במכשיר הזה')
    else if (result === 'denied') showToast('צריך לאשר התראות כדי לקבל תזכורות')
    else showToast('לא הצלחנו להפעיל. בדקו חיבור ונסו שוב.')
  }

  const turnOff = async () => {
    setBusy(true)
    await disableReminders()
    setBusy(false)
    showToast('התזכורות כבויות במכשיר הזה')
  }

  const save = async (patch: Parameters<typeof updateReminders>[0]) => {
    if (!(await updateReminders(patch))) showToast('השינוי לא נשמר. בדקו חיבור ונסו שוב.')
  }

  const togglePerson = (id: PersonId) => {
    const people = prefs.people.includes(id) ? prefs.people.filter((p) => p !== id) : [...prefs.people, id]
    void save({ people: people.length === PEOPLE.length ? [] : people })
  }

  let content
  if (support === 'needs-install') {
    content = <p>באייפון תזכורות עובדות רק מהאפליקציה המותקנת: בספארי לוחצים על שיתוף ואז "הוספה למסך הבית".</p>
  } else if (support === 'unsupported' && hasNativeAlarm()) {
    content = (
      <p>
        באפליקציית האנדרואיד אי אפשר עדיין להפעיל את התזכורות. מפעילים אותן פעם אחת מ־Chrome באותו טלפון: פותחים את
        האתר ב־Chrome ← הגדרות ← "הפעלת תזכורות". הן יגיעו גם כש־Chrome סגור.
      </p>
    )
  } else if (support === 'unsupported') {
    content = <p>הדפדפן הזה לא תומך בהתראות. נסו מ־Chrome בטלפון.</p>
  } else if (!prefs.enabled) {
    content = (
      <>
        <p>התראה בטלפון לפני כל חוג או אירוע, גם כשהאפליקציה סגורה.</p>
        {notificationsBlocked() && (
          <p className="sheet__hint">ההתראות חסומות לאתר הזה. מאפשרים אותן בהגדרות הטלפון ← אפליקציות ← מכינים שבת (או Chrome) ← התראות.</p>
        )}
        <button type="button" className="btn btn--primary btn--wide" disabled={busy} onClick={() => void turnOn()}>
          <Icon name="bell" size={22} />
          {busy ? 'מפעילים…' : 'הפעלת תזכורות'}
        </button>
      </>
    )
  } else {
    content = (
      <>
        <p>התזכורות פועלות במכשיר הזה.</p>

        <div className="reminders__group" role="group" aria-labelledby="reminders-lead">
          <span id="reminders-lead" className="reminders__label">
            כמה זמן לפני
          </span>
          <div className="reminders__options">
            {LEAD_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className="chip-btn"
                aria-pressed={prefs.leadMinutes === minutes}
                onClick={() => void save({ leadMinutes: minutes })}
              >
                {leadLabel(minutes)}
              </button>
            ))}
          </div>
        </div>

        <div className="reminders__group" role="group" aria-labelledby="reminders-people">
          <span id="reminders-people" className="reminders__label">
            על מי
          </span>
          <div className="reminders__options">
            <button
              type="button"
              className="person-chip person-chip--all"
              aria-pressed={prefs.people.length === 0}
              onClick={() => void save({ people: [] })}
            >
              כולם
            </button>
            {PEOPLE.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`person-chip person-chip--${p.id}`}
                aria-pressed={prefs.people.length > 0 && prefs.people.includes(p.id)}
                onClick={() => togglePerson(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <p className="sheet__hint">חוגים ואירועים של כל המשפחה מגיעים תמיד.</p>
        </div>

        <div className="sheet__actions">
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void turnOff()}>
            כיבוי תזכורות
          </button>
        </div>
      </>
    )
  }

  return (
    <section className="sheet__section" aria-labelledby="menu-reminders">
      <h3 id="menu-reminders" className="sheet__subtitle">
        <Icon name="bell" size={22} />
        תזכורות לחוגים ואירועים
      </h3>
      {content}
    </section>
  )
}
