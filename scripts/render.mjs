import { execFileSync } from 'node:child_process'
import { copyFileSync, unlinkSync } from 'node:fs'
const out = process.env.VITE_CHECKOUT === 'test' ? 'dist-test' : 'dist'
copyFileSync(out + '/index.html', '.render/template.html')
// One process per locale keeps server rendering and browser hydration on the same dictionary.
for (const locale of ['en', 'de', 'fr', 'es', 'ja', 'zh'])
  execFileSync(process.execPath, ['.render/render.js', locale], { stdio: 'inherit' })

unlinkSync(out + '/.vite/manifest.json')
