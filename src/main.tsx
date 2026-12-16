import { pagePath, locale } from './i18n'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/inter'
import './style.css'

const node = document.getElementById('root')!
const path = location.pathname.replace(/\/$/, '') || '/'
document.documentElement.lang = locale
const app = <App path={pagePath(path)} />
if (node.hasChildNodes()) hydrateRoot(node, app)
else createRoot(node).render(app)
import './extensions.css'
