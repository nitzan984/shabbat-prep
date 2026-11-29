import { useFamilyTitle } from '../../hooks/useFamily'
import type { ShabbatWeekView } from '../../hooks/useShabbatWeek'
import { APP_NAME } from '../../lib/family'
import { Icon } from '../ui/Icon'

export function SiteHeader({ week }: { week: ShabbatWeekView }) {
  const data = week.query.data
  const title = useFamilyTitle()
  const hebrewDate = data?.hebrewDates[week.saturday]
  const subtitle = data
    ? [data.title ? `שבת ${data.title}` : 'שבת', hebrewDate].filter(Boolean).join(' · ')
    : null

  return (
    <header className="site-header">
      <div className="site-header__inner container">
        <span className="site-header__logo" aria-hidden="true">
          <Icon name="home" size={34} />
        </span>
        <div>
          <h1 className="site-header__title">{title ?? APP_NAME}</h1>
          <p className="site-header__subtitle">
            {subtitle ?? (week.query.status === 'error' ? 'לא הצלחנו לטעון את פרטי השבת' : 'טוען את פרטי השבת…')}
          </p>
        </div>
      </div>
    </header>
  )
}
