import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ToastProvider, stopNumberInputScroll } from '@trevo/ui'
import './index.css'
import App from './App.tsx'

stopNumberInputScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/trevo">
      <App />
      <ToastProvider />
    </BrowserRouter>
  </StrictMode>,
)
