import { toolAlert } from './usage'
import { Dropdown } from './Dropdown'
import { tr, errorText, parseAmount, showAmount } from './i18n'
import { useState } from 'react'
import Batch from './Batch.jsx'
import { RotateCcw } from 'lucide-react'
import { calculators, calculate, type Calculation } from './calculations'

const currencies = [
  'USD',
  'GBP',
  'JPY',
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
    <Dropdown
      label={label}
      value={value}
      onChange={change}
      options={currencies.map((c) => ({ value: c, label: c }))}
    />
  )
}

export function Calculator({ id }: { id: Calculation }) {
  const { sample, fields } = calculators[id]
  const [values, setValues] = useState(() => sample.map(showAmount))
  const [currency, setCurrency] = useState('USD')
  const [to, setTo] = useState('GBP')
  const [inclusive, setInclusive] = useState(false)
  const [shipping, setShipping] = useState<string[]>()
  const fx = id === 'currency-converter'
  const isExample =
    values.every((v, i) => v === showAmount(sample[i])) &&
    !shipping &&
    !inclusive &&
    currency === 'USD' &&
    to === 'GBP'
  const labels = fields.map((field, i) =>
    i === 0 && inclusive
      ? tr('Total with tax')
      : fx && i === 1
        ? to + ' ' + tr('per 1') + ' ' + currency
        : field,
  )
  const all = shipping ? [...values, ...shipping] : values
  function edit(i: number, next: string) {
    if (i < fields.length) setValues(values.map((v, j) => (j === i ? next : v)))
    else setShipping(shipping?.map((v, j) => (j + fields.length === i ? next : v)))
  }
  function reset() {
    setCurrency('USD')
    setTo('GBP')
    setValues(sample.map(showAmount))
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
    results = calculate(id, values.map(parseAmount), currency, {
      inclusive,
      shipping: shipping?.map(parseAmount),
      to,
    })
  } catch (e) {
    error = (e as Error).message
  }
  return (
    <>
      <div className="calc">
        <div className="inputs">
          <div className="rowTop">
            <h2>
              {fx
                ? tr('Exchange quote')
                : id === 'unit-price-calculator'
                  ? tr('Compare offers')
                  : tr('Enter amounts')}
            </h2>
            {!fx && <Currency label={tr('Currency')} value={currency} change={setCurrency} />}
          </div>
          {fx && (
            <div className="fields fx">
              <label>
                {' '}
                {tr('From')}{' '}
                <Currency
                  label={tr('From currency')}
                  value={currency}
                  change={(c) => changeRateCurrency(c, true)}
                />
              </label>
              <label>
                {' '}
                {tr('To')}{' '}
                <Currency
                  label={tr('To currency')}
                  value={to}
                  change={(c) => changeRateCurrency(c, false)}
                />
              </label>
            </div>
          )}
          <div className="fields">
            {[...labels, ...(shipping ? [tr('Shipping A'), tr('Shipping B')] : [])].map(
              (name, i) => (
                <label key={tr(name)}>
                  {tr(name)}
                  <input
                    value={all[i]}
                    inputMode="decimal"
                    autoComplete="off"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => edit(i, e.target.value)}
                  />
                </label>
              ),
            )}
          </div>
          {id === 'unit-price-calculator' && (
            <label className="option">
              <input
                type="checkbox"
                checked={!!shipping}
                onChange={(e) => setShipping(e.target.checked ? ['0', '0'] : undefined)}
              />{' '}
              {tr('Include shipping')}{' '}
            </label>
          )}
          {id === 'sales-tax-calculator' && (
            <label className="option">
              <input
                type="checkbox"
                checked={inclusive}
                onChange={(e) => setInclusive(e.target.checked)}
              />{' '}
              {tr('Tax included')}{' '}
            </label>
          )}
          {fx && (
            <p className="fine">{tr('Manual rate only. Replace the example with your quote.')}</p>
          )}
          <button className="link" onClick={reset}>
            <RotateCcw size={14} /> {tr('Reset example')}{' '}
          </button>
        </div>
        <div className="results" aria-live="polite">
          {error ? (
            <p ref={toolAlert} role="alert">{errorText(error)}</p>
          ) : (
            results.map(([k, v], i) => (
              <div key={tr(k)}>
                <span>
                  {tr(k)}
                  {i === 0 && isExample && <small>{tr('Example')}</small>}
                </span>
                <strong>{showAmount(v)}</strong>
              </div>
            ))
          )}
        </div>
      </div>
      <Batch id={id} currency={currency} to={to} inclusive={inclusive} shipping={!!shipping} />
    </>
  )
}
