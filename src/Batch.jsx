import { toolAlert } from './usage'
import { useState } from 'react'
import { Download } from 'lucide-react'
import { calculate, calculators } from './calculations'
import { tr, parseAmount, errorText } from './i18n'
import { check, readCSV, save, csv, uniqueName } from './data.js'
export default function Batch({ id, currency, to, inclusive, shipping }) {
  const [error, setError] = useState('')
  const { fields, sample } = calculators[id]
  const names = fields.slice()
  if (inclusive) names[0] = 'Total with tax'
  if (shipping) names.push('Shipping A', 'Shipping B')
  const download = (name, t) =>
    save('yepmix-' + id + '-' + name + '.csv', csv(t), 'text/csv', { sample: name === 'template' })
  async function run(file) {
    if (!file) return
    setError('')
    try {
      check(file.size <= 10485760, tr('Use a CSV up to 10 MiB.'))
      const t = readCSV(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      const indices = names.map((n) => t.head.indexOf(n))
      check(!indices.includes(-1), tr('Use the headers from the template.'))
      const head = t.head.slice()
      const rows = t.rows.map((row, i) => {
        try {
          const values = indices.map((j) => parseAmount(row[j]))
          const results = calculate(id, values.slice(0, fields.length), currency, {
            inclusive,
            to,
            shipping: shipping ? values.slice(-2) : undefined,
          })
          if (i === 0) results.forEach(([n]) => head.push(uniqueName(head, n)))
          return [...row, ...results.map(([, v]) => v)]
        } catch (e) {
          throw new Error(tr('Record') + ' ' + (i + 2) + '. ' + errorText(e.message))
        }
      })
      download('results', { head, rows })
    } catch (e) {
      setError(errorText(e.message))
    }
  }
  return (
    <details className="bulk">
      <summary>
        {tr('Calculate a CSV in bulk')} <Download size={16} />
      </summary>
      <p>
        {tr(
          'Keep the template headers. Results use the settings above and download automatically.',
        )}
      </p>
      <div className="actions">
        <button
          className="link"
          onClick={() =>
            download('template', { head: names, rows: [shipping ? [...sample, '0', '0'] : sample] })
          }
        >
          {tr('Download template')}
        </button>
        <label className="btn">
          {tr('Choose CSV')}
          <input
            hidden
            type="file"
            accept=".csv"
            onChange={(e) => {
              run(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {error && (
        <p ref={toolAlert} role="alert" className="alert">
          {error}
        </p>
      )}
    </details>
  )
}
