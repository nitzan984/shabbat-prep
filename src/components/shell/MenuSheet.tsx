import { useState, type FormEvent, type Ref } from 'react'
import { inviteLink, leaveFamily, renameFamily, useFamily, useFamilyTitle } from '../../hooks/useFamily'
import { showToast } from '../../hooks/useNotices'
import { APP_NAME, familySurname } from '../../lib/family'
import { disableReminders } from '../../lib/push'
import { applyUpdate, checkForUpdate, currentBuild, formatBuildTime, useUpdateAvailable } from '../../lib/update'
import { FamilyGate } from '../FamilyGate'
import { Icon } from '../ui/Icon'
import { InstallButton } from './InstallButton'
import { GoogleSection } from './GoogleSection'
import { RemindersSection } from './RemindersSection'
import { SectionsSection } from './SectionsSection'

async function shareInvite(code: string) {
  const url = inviteLink(code)
  const text = `הצטרפות לרשימות של המשפחה ב״${APP_NAME}״`
  try {
    if (navigator.share) {
      await navigator.share({ title: APP_NAME, text, url })
      return
    }
    await navigator.clipboard.writeText(url)
    showToast('קישור ההזמנה הועתק')
  } catch {
    // המשתמש סגר את חלון השיתוף
  }
}

/** גיליון הגדרות: חיבור למשפחה, תזכורות, התקנת האפליקציה והגרסה. */
export function MenuSheet({ ref }: { ref: Ref<HTMLDialogElement> }) {
  const family = useFamily()
  const title = useFamilyTitle()

  const leave = () => {
    if (!window.confirm('להתנתק מהרשימות של המשפחה במכשיר הזה?')) return
    // קודם מבטלים את התזכורות (צריך את קוד המשפחה כדי למחוק אותן בשרת)
    void disableReminders().finally(leaveFamily)
    showToast('המכשיר התנתק מהרשימות')
  }

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="menu-title" closedby="any">
      <div className="sheet__head">
        <h2 id="menu-title" className="sheet__title">
          הגדרות
        </h2>
        <form method="dialog">
          <button type="submit" className="icon-btn" aria-label="סגירה">
            <Icon name="close" />
          </button>
        </form>
      </div>

      <section className="sheet__section" aria-labelledby="menu-family">
        <h3 id="menu-family" className="sheet__subtitle">
          <Icon name="users" size={22} />
          הרשימות של המשפחה
        </h3>
        {family.code ? (
          <>
            <p>
              המכשיר מחובר לרשימות של <strong>{title ?? 'המשפחה'}</strong>. כל שינוי מגיע לכל המכשירים תוך כמה שניות.
            </p>
            <FamilyNameForm key={family.name ?? ''} current={family.name} />
            <div className="sheet__actions">
              <button type="button" className="btn btn--primary" onClick={() => void shareInvite(family.code!)}>
                <Icon name="share" size={20} />
                שליחת קישור הזמנה
              </button>
              <button type="button" className="btn btn--ghost" onClick={leave}>
                התנתקות
              </button>
            </div>
          </>
        ) : (
          <FamilyGate />
        )}
      </section>

      <SectionsSection />

      {family.code && <GoogleSection />}

      {family.code && <RemindersSection />}

      <section className="sheet__section" aria-labelledby="menu-install">
        <h3 id="menu-install" className="sheet__subtitle">
          <Icon name="phone" size={22} />
          אפליקציה בטלפון
        </h3>
        <InstallButton />
      </section>

      <VersionSection />
    </dialog>
  )
}

/** הגרסה שרצה במכשיר, ובדיקת עדכון ידנית. */
function VersionSection() {
  const updateAvailable = useUpdateAvailable()
  const [checking, setChecking] = useState(false)

  const check = async () => {
    setChecking(true)
    const found = await checkForUpdate()
    setChecking(false)
    if (!found) showToast('זו הגרסה העדכנית')
  }

  return (
    <section className="sheet__section" aria-labelledby="menu-version">
      <h3 id="menu-version" className="sheet__subtitle">
        <Icon name="refresh" size={22} />
        גרסה
      </h3>
      <p>
        גרסה <bdi className="version-id">{currentBuild.commit}</bdi> · עודכנה {formatBuildTime(currentBuild.builtAt)}
      </p>
      {updateAvailable ? (
        <button type="button" className="btn btn--accent btn--wide" onClick={applyUpdate}>
          <Icon name="refresh" size={22} />
          יש גרסה חדשה: רענון
        </button>
      ) : (
        <div className="sheet__actions">
          <button type="button" className="btn btn--soft" disabled={checking} onClick={() => void check()}>
            {checking ? 'בודקים…' : 'בדיקת עדכונים'}
          </button>
        </div>
      )}
    </section>
  )
}

/** שם המשפחה שמופיע בכותרת. משותף: מתעדכן בכל הטלפונים של המשפחה. */
function FamilyNameForm({ current }: { current: string | null }) {
  const [value, setValue] = useState(() => familySurname(current))
  const [saving, setSaving] = useState(false)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    const result = await renameFamily(value)
    setSaving(false)
    if (result === 'ok') showToast('שם המשפחה נשמר')
    else if (result === 'invalid') showToast('כתבו שם באורך של עד 40 תווים')
    else showToast('השם לא נשמר. בדקו חיבור ונסו שוב.')
  }

  return (
    <form className="family-name" onSubmit={(e) => void save(e)}>
      <label htmlFor="family-name" className="family-name__label">
        שם המשפחה
      </label>
      <div className="family-name__row">
        <input
          id="family-name"
          className="input"
          value={value}
          maxLength={40}
          placeholder="למשל: כהן"
          autoComplete="family-name"
          aria-describedby="family-name-hint"
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="submit" className="btn btn--soft" disabled={saving || value.trim() === familySurname(current)}>
          {saving ? 'שומרים…' : 'שמירה'}
        </button>
      </div>
      <p id="family-name-hint" className="sheet__hint">
        מופיע בכותרת אצל כל המשפחה, למשל "משפחת כהן".
      </p>
    </form>
  )
}
