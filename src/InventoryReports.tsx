import { useMemo } from 'react'
import { SheetReport, type Setup } from './SheetReport'
import { defaults, analyze, optional, required, labels, type Mode, type Options } from './inventory'
import { tr, locale } from './i18n'
import './inventory.css'

const examples = {
  reorder: {
    head: [
      'SKU',
      'On hand',
      'Units sold',
      'Due within lead time',
      'Case size',
      'Supplier',
      'Unit cost',
    ],
    rows: [
      ['A01', '8', '60', '4', '6', 'Elm', '4.25'],
      ['B02', '25', '15', '0', '5', 'Elm', '8.00'],
      ['C03', '2', '30', '0', '4', 'North', '3.50'],
    ],
  },
  abc: {
    head: ['SKU', 'Revenue', 'Currency'],
    rows: [
      ['A01', '450.00', 'USD'],
      ['B02', '150.00', 'USD'],
      ['A01', '350.00', 'USD'],
      ['C03', '50.00', 'USD'],
    ],
  },
}

function setup(mode: Mode): Setup<Options> {
  const stock = mode === 'reorder'
  return {
    mode,
    prompt: stock ? 'Choose inventory data' : 'Choose sales data',
    hint: stock
      ? 'Use one row per SKU. Count only deliveries due within the lead time. Use one currency.'
      : 'Use non-negative sales in one currency. Repeated SKUs are added together.',
    guidance: stock
      ? 'The reorder point covers lead time plus safety days at average sales. Refill to cover the next review too. Blank lead times use the default.'
      : 'A group crossing a cutoff keeps its starting grade. Equal sales stay together. Zero sales are C.',
    sample: { sheet: 'CSV', ...examples[mode], head: examples[mode].head.map(tr) },
    defaults: (head) => defaults(mode, head, tr),
    analyze: (sheet, o) => analyze(mode, sheet, o),
    summary({ tables }) {
      if (!stock) return null
      const orders = tables.find((t) => t.name === 'Purchase list')!
      if (!orders.rows.length)
        return <strong role="status">{tr('No replenishment needed at these settings.')}</strong>
      const col = orders.head.indexOf('Order cost')
      const units = orders.rows.reduce((n, row) => n + Number(row[2]), 0)
      const cents =
        col < 0 ? 0 : orders.rows.reduce((n, row) => n + Math.round(Number(row[col]) * 100), 0)
      const amount = (cents / 100).toLocaleString(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
      return (
        <strong role="status">
          {tr('Order qty')} {units.toLocaleString(locale)} · {orders.rows.length} SKU
          {col >= 0 && ' · ' + tr('Order cost') + ' ' + amount + ' ' + orders.rows[0][col + 1]}
        </strong>
      )
    },
    controls(o, update, sheet, choice) {
      const column = (f: keyof typeof labels, empty: string) =>
        choice(
          labels[f],
          sheet.head,
          o.map[f] ?? -1,
          (v) => update({ map: { ...o.map, [f]: v } }),
          empty,
        )
      const number = (
        f: 'period' | 'lead' | 'safety' | 'review' | 'a' | 'ab',
        label: string,
        min = 1,
        max = 3650,
      ) => (
        <label>
          {tr(label)}
          <input
            type="number"
            min={min}
            max={max}
            value={Number.isNaN(o[f]) ? '' : o[f]}
            onChange={(e) => update({ [f]: e.target.valueAsNumber })}
          />
        </label>
      )
      return (
        <>
          {required[mode].map((f) => column(f, 'Choose column'))}
          {choice('Decimal separator', ['1234.56', '1234,56'], +o.comma, (v) =>
            update({ comma: !!v }),
          )}
          {stock && <strong className="inventoryGroup">{tr('Optional')}</strong>}
          {optional[mode].map((f) => column(f, f === 'currency' ? 'Single currency' : 'Skip'))}
          <strong className="inventoryGroup">
            {tr(stock ? 'Reorder settings' : 'Revenue cutoffs')}
          </strong>
          {stock ? (
            <>
              {number('period', 'Sales period (days)')}
              {number('lead', 'Default lead time (days)', 0)}
              {number('safety', 'Safety days', 0)}
              {number('review', 'Review interval (days)')}
            </>
          ) : (
            <>
              {number('a', 'A (%)', 1, 98)}
              {number('ab', 'A + B (%)', 2, 99)}
            </>
          )}
        </>
      )
    },
  }
}
export function InventoryReports({
  mode,
  onActive,
}: {
  mode: Mode
  onActive: (active: boolean) => void
}) {
  const config = useMemo(() => setup(mode), [mode])
  return <SheetReport config={config} onActive={onActive} />
}
