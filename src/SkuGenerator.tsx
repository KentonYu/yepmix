import { useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { asCsv, type DataTable } from './tables'
import { skus } from './sku'
const sample = ['TEE', 'Navy, Sage', 'S, M, L']
function download(table: DataTable) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(asCsv(table))
  a.href = url
  a.download = 'yepmix-skus.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function SkuGenerator() {
  const [fields, setFields] = useState(sample)
  const [divider, setDivider] = useState<'-' | '_'>('-')
  let table: DataTable | undefined,
    error = ''
  try {
    table = skus(fields[0], fields[1], fields[2], divider)
  } catch (e) {
    error = (e as Error).message
  }
  const output = table
  return (
    <div className="calc sku">
      <div className="inputs">
        <h2>Product variants</h2>
        <div className="fields">
          {['Product code', 'Colors', 'Sizes'].map((title, i) => (
            <label key={i}>
              {title}
              <input
                maxLength={i === 0 ? 64 : 4000}
                value={fields[i]}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setFields(fields.map((v, j) => (i === j ? e.target.value : v)))}
              />
            </label>
          ))}
          <label>
            Separator
            <select
              value={divider}
              onChange={(e) => setDivider(e.target.value === '-' ? '-' : '_')}
            >
              <option value="-">Hyphen (−)</option>
              <option value="_">Underscore (_)</option>
            </select>
          </label>
        </div>
        <p className="fine">Separate colors and sizes with commas. Leave unused fields blank.</p>
        <button
          className="link"
          onClick={() => {
            setFields(sample)
            setDivider('-')
          }}
        >
          <RotateCcw size={14} />
          Reset example
        </button>
      </div>
      <div className="skuList" aria-live="polite">
        {output ? (
          <>
            <div className="rowTop">
              <h2>
                {output.rows.length} {output.rows.length === 1 ? 'SKU' : 'SKUs'}
              </h2>
              <button className="btn" onClick={() => download(output)}>
                <Download />
                Download CSV
              </button>
            </div>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Color</th>
                    <th>Size</th>
                  </tr>
                </thead>
                <tbody>
                  {output.rows.map(([sku, , color, size]) => (
                    <tr key={sku}>
                      <td>{sku}</td>
                      <td>{color}</td>
                      <td>{size}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
