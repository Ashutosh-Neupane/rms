import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import KitchenApp, { isKitchenPath } from './kitchen/KitchenApp'
import { initI18n } from './i18n'
import { initPrinting } from '@trevo/core'
import { stopNumberInputScroll } from '@trevo/ui'

initPrinting({ signKey: '' })
stopNumberInputScroll()

initI18n().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {isKitchenPath() ? <KitchenApp /> : <App />}
    </StrictMode>,
  )
})

  