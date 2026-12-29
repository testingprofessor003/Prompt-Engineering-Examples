import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ReportPage } from './components/ReportPage.tsx'

// Two pages do not justify a router. vite.config.ts serves the app for these paths.
const reportRun = /^\/runs\/([\w-]+)\/report(?:\/(?:index\.html)?)?$/.exec(window.location.pathname)?.[1]

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {reportRun ? <ReportPage runId={reportRun} /> : <App />}
  </StrictMode>,
)
