import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { queryClient } from './lib/queryClient'
import { initI18n } from './i18n'
import './index.css'

if (typeof window !== 'undefined') {
  const host = window.location.hostname
  if (host.startsWith('pre.') || host === 'localhost' || host === '127.0.0.1') {
    document.title = "TrainEE PRE — Gestió d'Entrenament"
  }
}

void initI18n().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
  )
})
