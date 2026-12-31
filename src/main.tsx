import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function showFatalError(title: string, detail: string) {
  const root = document.getElementById('root')
  const target = root ?? document.body
  target.innerHTML = `<pre style="color:#ff6b6b;background:#0a0a0c;padding:16px;margin:0;min-height:100dvh;white-space:pre-wrap;font-family:monospace;">${escapeHtml(title)}\n\n${escapeHtml(detail)}</pre>`
}

window.addEventListener('error', (event) => {
  showFatalError(
    `WINDOW ERROR: ${event.message}`,
    `${event.filename}:${event.lineno}:${event.colno}\n${event.error?.stack ?? ''}`,
  )
})

window.addEventListener('unhandledrejection', (event) => {
  const reason =
    event.reason instanceof Error
      ? event.reason.stack || event.reason.message
      : String(event.reason)
  showFatalError('UNHANDLED PROMISE REJECTION', reason)
})

async function boot() {
  const rootEl = document.getElementById('root')
  if (!rootEl) {
    showFatalError('MISSING ROOT', 'Element #root sa nenašiel v index.html.')
    return
  }

  try {
    const { default: App } = await import('./App')
    ReactDOM.createRoot(rootEl).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    )
  } catch (err) {
    const message = err instanceof Error ? `${err.message}\n\n${err.stack ?? ''}` : String(err)
    showFatalError('IMPORT / BOOT ERROR', message)
  }
}

void boot()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
