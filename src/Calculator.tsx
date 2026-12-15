import { useState } from 'react'
import { calculators, calculate, type Calculation } from './calculations'
export function Calculator({ id }: { id: Calculation }) {
  const { sample, fields } = calculators[id]
  const [values, setValues] = useState(sample)
  const [currency, setCurrency] = useState('USD')
  let results: [string, string][] = [],
    error = ''
  try {
    results = calculate(id, values, currency)
  } catch (e) {
    error = (e as Error).message
  }
  return (
    <div className="calc">
      <div className="inputs">
        <div className="rowTop">
          <h2>Enter amounts</h2>
          <select
            aria-label="Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {['USD', 'GBP', 'CAD', 'AUD', 'EUR', 'CNY', 'INR'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="fields">
          {fields.map((name, i) => (
            <label key={name}>
              {name}
              <input
                value={values[i]}
                inputMode="decimal"
                onFocus={(e) => e.target.select()}
                onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
        </div>
        <button className="link" onClick={() => setValues(sample)}>
          Reset example
        </button>
      </div>
      <div className="results" aria-live="polite">
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          results.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
