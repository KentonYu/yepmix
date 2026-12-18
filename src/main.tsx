import { pages } from './usageEvents'
import { startUsage } from './usage'
import { checkoutTest } from './mode'
import { pagePath, locale } from './i18n'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { toolAt } from './catalog'
import { workspace } from './workspace'
import { App } from './App'
import './labels.css'
import './packing.css'
import './batchDocs.css'
import './pdfTables.css'
import './pdfSplit.css'
import './stamp.css'
import './photos.css'
import './seller.css'
import './redactor.css'
import '@fontsource-variable/inter'
import './style.css'
import './home.css'
import './extensions.css'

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
const tool = toolAt(pagePath(path))
const View = tool ? await workspace(tool).load() : undefined
const app = <App path={pagePath(path)} View={View} />
if (node.hasChildNodes()) hydrateRoot(node, app)
else createRoot(node).render(app)
node.dataset.ready = 'true'
if (!checkoutTest) {
  const page = pagePath(path)
  const name = tool?.slug ?? (page === '/' ? 'home' : pages.find((id) => page === '/' + id))
  if (name) startUsage(name, locale)
}
