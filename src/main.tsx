import '@fontsource-variable/inter'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { isMobileDevice } from './device'
import './styles.css'

const DesktopApp = lazy(() => import('./DesktopApp'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isMobileDevice(navigator) ? (
      <main className="standalone-notice">
        <div>
          <h1>Luxembourg God View</h1>
          <p>Open this site on a desktop computer to use the map.</p>
        </div>
      </main>
    ) : (
      <Suspense fallback={<p className="standalone-notice" role="status">Opening Luxembourg God View…</p>}>
        <DesktopApp />
      </Suspense>
    )}
  </StrictMode>,
)
