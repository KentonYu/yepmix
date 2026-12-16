// Serve OCR locally so selecting a file never contacts a third party.
import { copyFileSync, mkdirSync } from 'node:fs'
const target = 'public/ocr'
mkdirSync(target, { recursive: true })
function copy(source, name = source.split('/').pop()) {
  copyFileSync('node_modules/' + source, target + '/' + name)
}
copy('tesseract.js/dist/worker.min.js')
copy('tesseract.js/dist/worker.min.js.LICENSE.txt')
copy('tesseract.js/LICENSE.md', 'tesseract-license.txt')
copy('tesseract.js-core/LICENSE', 'core-license.txt')
for (const variant of ['', 'simd-', 'relaxedsimd-'])
  copy('tesseract.js-core/tesseract-core-' + variant + 'lstm.wasm.js')
for (const lang of ['eng', 'deu', 'spa', 'fra', 'jpn', 'chi_sim'])
  copy('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz')
