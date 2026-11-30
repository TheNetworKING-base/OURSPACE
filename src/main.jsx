import { createRoot } from 'react-dom/client'
import App from './App'
import { ToastProvider } from './components/UI'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <ToastProvider><App /></ToastProvider>
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}

// Keep the installed app at a fixed scale: no pinch-zoom or double-tap zoom.
const stopGesture = (event) => event.preventDefault()
document.addEventListener('gesturestart', stopGesture, { passive: false })
document.addEventListener('gesturechange', stopGesture, { passive: false })
document.addEventListener('touchmove', (event) => {
  if (event.touches.length > 1) event.preventDefault()
}, { passive: false })

const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone
if (standalone) {
  window.addEventListener('wheel', (event) => { if (event.ctrlKey) event.preventDefault() }, { passive: false })
  window.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && ['+', '-', '=', '0'].includes(event.key)) event.preventDefault()
  })
}
