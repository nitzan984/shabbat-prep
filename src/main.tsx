import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { consumeInviteLink } from './hooks/useFamily'
import { consumeGoogleResult } from './hooks/useGoogle'
import { initPwa } from './lib/pwa'
import { resyncReminders } from './lib/push'
import { removeKey } from './lib/storage'
import { initUpdateCheck } from './lib/update'
import './styles.css'

// הרשימות עברו לשרת: מנקים את העותקים המקומיים מהגרסה הראשונה
;['tasks', 'checklist', 'recipes', 'calendar-view'].forEach(removeKey)
consumeInviteLink()
consumeGoogleResult()
initPwa()
initUpdateCheck()
if (import.meta.env.PROD) window.addEventListener('load', () => void resyncReminders())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
