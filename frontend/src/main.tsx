import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app/App'
import { DemoAuthProvider } from './app/DemoAuthContext'
import { applySavedSiteTheme } from './styles/siteTheme'
import './styles/tokens.css'
import './styles/global.css'

applySavedSiteTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <DemoAuthProvider>
        <App />
      </DemoAuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
