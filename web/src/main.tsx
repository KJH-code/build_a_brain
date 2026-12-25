import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/song-myung/400.css'
import '@fontsource/ibm-plex-sans-kr/400.css'
import '@fontsource/ibm-plex-sans-kr/600.css'
import './theme/tokens.css'
import { App } from './app/App.tsx'
import { loadProgress } from './app/connectCloud.ts'
import { ErrorBoundary } from './app/ErrorBoundary.tsx'
import { HOSTED } from './hosted.ts'

if (HOSTED) await loadProgress()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
