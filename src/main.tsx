import { pagePath, locale } from './i18n'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/inter'
import './style.css'

// Text fields can match :focus-visible even after a pointer click. Only show
// the extra focus indicator when navigating with the keyboard.
document.addEventListener(
  'pointerdown',
  () => document.documentElement.removeAttribute('data-keyboard'),
  true,
)
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Tab' || e.key === 'Escape' || e.key === '/' || e.key.startsWith('Arrow')) {
      document.documentElement.setAttribute('data-keyboard', '')
    }
  },
  true,
)

const node = document.getElementById('root')!
const path = location.pathname.replace(/\/$/, '') || '/'
document.documentElement.lang = locale
const app = <App path={pagePath(path)} />
if (node.hasChildNodes()) hydrateRoot(node, app)
else createRoot(node).render(app)
import './extensions.css'
import './studio.css'
