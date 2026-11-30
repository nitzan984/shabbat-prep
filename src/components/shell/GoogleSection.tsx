import { useState } from 'react'
import { connectGoogle, disconnectGoogle, syncGoogleNow, useGoogleStatus } from '../../hooks/useGoogle'
import { useNow } from '../../hooks/useNow'
import { showToast } from '../../hooks/useNotices'
import { Icon } from '../ui/Icon'

/** "לפני 3 דק׳" */
function ago(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'עכשיו'
  if (minutes < 60) return `לפני ${minutes} דק׳`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `לפני ${hours} שע׳` : `לפני ${Math.floor(hours / 24)} ימים`
}

/** הגדרות: חיבור החוגים והאירועים ליומן "הבית שלנו" בגוגל, בשני הכיוונים. */
export function GoogleSection() {
  const query = useGoogleStatus()
  const now = useNow(60_000)
  const [busy, setBusy] = useState(false)
  const status = query.data

  const connect = async () => {
    setBusy(true)
    if (!(await connectGoogle())) {
      setBusy(false)
      showToast('לא הצלחנו להתחיל את החיבור. בדקו חיבור ונסו שוב.')
    }
  }

  const syncNow = async () => {
    setBusy(true)
    const ok = await syncGoogleNow()
    setBusy(false)
    showToast(ok ? 'מסנכרנים עם גוגל…' : 'הסנכרון לא התחיל. בדקו חיבור ונסו שוב.')
    // הסבב רץ בשרת ברקע; מרעננים את הסטטוס אחרי כמה שניות
    if (ok) setTimeout(query.refetch, 5000)
  }

  const disconnect = async () => {
    if (!window.confirm('לנתק את היומן מגוגל? היומן "הבית שלנו" נשאר בגוגל, אבל כבר לא יתעדכן.')) return
    setBusy(true)
    const ok = await disconnectGoogle()
    setBusy(false)
    showToast(ok ? 'היומן נותק מגוגל' : 'הניתוק לא הצליח. נסו שוב.')
  }

  let content
  if (query.status === 'loading') {
    content = <p className="sheet__hint">בודקים…</p>
  } else if (!status) {
    content = (
      <>
        <p>החוגים והאירועים יופיעו ביומן "הבית שלנו" בגוגל, ומה שמוסיפים שם יופיע כאן. בשני הכיוונים, כל דקה.</p>
        <p className="sheet__hint">
          מתחבר אחד מהמשפחה. כדי שאירוע מגוגל ישויך למישהו, כותבים את השם בתחילת הכותרת, למשל "שיר: חוג פסנתר".
        </p>
        <button type="button" className="btn btn--primary btn--wide" disabled={busy} onClick={() => void connect()}>
          <Icon name="calendar" size={22} />
          {busy ? 'עוברים לגוגל…' : 'חיבור לגוגל'}
        </button>
      </>
    )
  } else if (status.status === 'reconnect') {
    content = (
      <>
        <p className="google-status google-status--error">הגישה לגוגל בוטלה, והסנכרון עצר. צריך להתחבר מחדש.</p>
        <div className="sheet__actions">
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void connect()}>
            התחברות מחדש
          </button>
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void disconnect()}>
            ניתוק
          </button>
        </div>
      </>
    )
  } else {
    content = (
      <>
        <p>
          מחובר ל־<bdi>{status.email ?? 'חשבון גוגל'}</bdi>, ליומן <strong>"הבית שלנו"</strong>.
          <span className="google-status">
            {status.last_synced_at ? ` סונכרן ${ago(status.last_synced_at, now)}.` : ' הסנכרון הראשון בדרך.'}
          </span>
        </p>
        {status.last_error && <p className="google-status google-status--error">התקלה האחרונה: {status.last_error}</p>}
        {status.skipped > 0 && (
          <p className="sheet__hint">
            {status.skipped === 1 ? 'פריט אחד' : `${status.skipped} פריטים`} בגוגל נשארו רק שם: חזרה שאינה שבועית, או מפגש בודד ששונה.
          </p>
        )}
        <p className="sheet__hint">
          כדי שכל המשפחה תראה את היומן בגוגל: ביומן גוגל ← הגדרות של "הבית שלנו" ← שיתוף עם אנשים מסוימים.
        </p>
        <div className="sheet__actions">
          <button type="button" className="btn btn--soft" disabled={busy} onClick={() => void syncNow()}>
            <Icon name="refresh" size={20} />
            סנכרון עכשיו
          </button>
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void disconnect()}>
            ניתוק
          </button>
        </div>
      </>
    )
  }

  return (
    <section className="sheet__section" aria-labelledby="menu-google">
      <h3 id="menu-google" className="sheet__subtitle">
        <Icon name="calendar" size={22} />
        יומן גוגל
      </h3>
      {content}
    </section>
  )
}
