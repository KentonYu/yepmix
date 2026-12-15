import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/inter'
import './style.css'

const node = document.getElementById('root')!
const path = location.pathname.replace(/\/$/, '') || '/'
const app = <App path={path} />
if (node.hasChildNodes()) hydrateRoot(node, app)
else createRoot(node).render(app)
