import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { calculators, calculate, type Calculation } from './calculations'

const currencies = [
  'USD',
  'GBP',
  'CAD',
  'AUD',
  'EUR',
  'CNY',
  'INR',
  'NZD',
  'CHF',
  'SGD',
  'HKD',
  'MXN',
]
function Currency({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (c: string) => void
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      {currencies.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  )
}

export function Calculator({ id }: { id: Calculation }) {
  const { sample, fields } = calculators[id]
  const [values, setValues] = useState(sample)
  const [currency, setCurrency] = useState('USD')
  const [to, setTo] = useState('GBP')
  const [inclusive, setInclusive] = useState(false)
  const [shipping, setShipping] = useState<string[]>()
  const fx = id === 'currency-converter'
  const isExample =
    values === sample && !shipping && !inclusive && currency === 'USD' && to === 'GBP'
  const labels = fields.map((field, i) =>
    i === 0 && inclusive ? 'Total with tax' : fx && i === 1 ? to + ' per 1 ' + currency : field,
  )
  const all = shipping ? [...values, ...shipping] : values
  function edit(i: number, next: string) {
    if (i < fields.length) setValues(values.map((v, j) => (j === i ? next : v)))
    else setShipping(shipping?.map((v, j) => (j + fields.length === i ? next : v)))
  }
  function reset() {
    setCurrency('USD')
    setTo('GBP')
    setValues(sample)
    setShipping(undefined)
    setInclusive(false)
  }
  function changeRateCurrency(next: string, source: boolean) {
    if (source) setCurrency(next)
    else setTo(next)
    edit(1, '')
  }
  let results: [string, string][] = [],
    error = ''
  try {
    results = calculate(id, values, currency, { inclusive, shipping, to })
  } catch (e) {
    error = (e as Error).message
  }
  return (
    <div className="calc">
      <div className="inputs">
        <div className="rowTop">
          <h2>
            {fx
              ? 'Exchange quote'
              : id === 'unit-price-calculator'
                ? 'Compare offers'
                : 'Enter amounts'}
          </h2>
          {!fx && <Currency label="Currency" value={currency} change={setCurrency} />}
        </div>
        {fx && (
          <div className="fields fx">
            <label>
              From
              <Currency
                label="From currency"
                value={currency}
                change={(c) => changeRateCurrency(c, true)}
              />
            </label>
            <label>
              To
              <Currency
                label="To currency"
                value={to}
                change={(c) => changeRateCurrency(c, false)}
              />
            </label>
          </div>
        )}
        <div className="fields">
          {[...labels, ...(shipping ? ['Shipping A', 'Shipping B'] : [])].map((name, i) => (
            <label key={name}>
              {name}
              <input
                value={all[i]}
                inputMode="decimal"
                autoComplete="off"
                onFocus={(e) => e.target.select()}
                onChange={(e) => edit(i, e.target.value)}
              />
            </label>
          ))}
        </div>
        {id === 'unit-price-calculator' && (
          <label className="option">
            <input
              type="checkbox"
              checked={!!shipping}
              onChange={(e) => setShipping(e.target.checked ? ['0', '0'] : undefined)}
            />
            Include shipping
          </label>
        )}
        {id === 'sales-tax-calculator' && (
          <label className="option">
            <input
              type="checkbox"
              checked={inclusive}
              onChange={(e) => setInclusive(e.target.checked)}
            />
            Tax included
          </label>
        )}
        {fx && <p className="fine">Manual rate only. Replace the example with your quote.</p>}
        <button className="link" onClick={reset}>
          <RotateCcw size={14} />
          Reset example
        </button>
      </div>
      <div className="results" aria-live="polite">
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          results.map(([k, v], i) => (
            <div key={k}>
              <span>
                {k}
                {i === 0 && isExample && <small>Example</small>}
              </span>
              <strong>{v}</strong>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
