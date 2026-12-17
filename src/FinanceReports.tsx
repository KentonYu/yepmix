import { useMemo } from 'react'
import { SheetReport, type Setup } from './SheetReport'
import {
  analyze,
  initial,
  fields,
  names,
  optional,
  type Mode,
  type Options,
} from './financeReports'
import { tr, locale } from './i18n'
const examples = {
  aging: {
    sheet: 'CSV',
    head: ['Customer', 'Invoice', 'Due date', 'Balance due', 'Currency'],
    rows: [
      ['Elm', '0042', '2026-01-20', '550.00', 'USD'],
      ['Elm', '0043', '2026-03-10', '90.30', 'USD'],
      ['North', '0072', '2026-04-15', '720.00', 'USD'],
      ['North', '0074', '2026-03-16', '-20.00', 'USD'],
    ],
  },
  categories: {
    sheet: 'CSV',
    head: ['Date', 'Description', 'Amount', 'Currency'],
    rows: [
      ['2026-03-10', 'Adobe Creative', '-24.99', 'USD'],
      ['2026-03-11', 'FedEx Express', '-60.00', 'USD'],
      ['2026-03-12', 'Shopify payout', '894.20', 'USD'],
      ['2026-03-15', 'Print shop', '-50.00', 'USD'],
    ],
  },
  duplicates: {
    sheet: 'CSV',
    head: ['Payee', 'Date', 'Amount', 'Invoice', 'Payment ID'],
    rows: [
      ['Elm', '2026-03-10', '350.00', '001', 'TX1'],
      ['Elm', '2026-03-12', '350.00', '001', 'TX2'],
      ['North', '2026-03-14', '129.00', '082', 'TX3'],
    ],
  },
}
const hints = {
  aging: 'Use open balances as of the report date. Credits stay separate.',
  categories: 'The first matching keyword wins. Review unmatched rows before posting.',
  duplicates: 'Check flagged payments against your records. No rows are removed.',
}
const prompts = {
  aging: 'Choose open invoices',
  categories: 'Choose bank transactions',
  duplicates: 'Choose payments',
}
function defaults(head: string[], sample: boolean) {
  const d = new Date()
  return initial(
    head,
    sample
      ? '2026-03-31'
      : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    [
      tr('Software') + ' = adobe,microsoft,github',
      tr('Shipping') + ' = fedex,dhl,ups ground' + (locale === 'zh' ? ',顺丰,京东物流' : ''),
      tr('Sales') + ' = shopify,stripe,etsy',
      tr('Travel') + ' = uber,lyft,hotel' + (locale === 'zh' ? ',滴滴,酒店,铁路' : ''),
    ].join('\n'),
  )
}
export function FinanceReports({
  mode,
  onActive,
}: {
  mode: Mode
  onActive: (active: boolean) => void
}) {
  const config = useMemo(
    () =>
      ({
        mode,
        sample: examples[mode],
        prompt: prompts[mode],
        hint: hints[mode],
        defaults,
        analyze: (sheet, o) => analyze(mode, sheet, o, tr),
        controls: (o, update, sheet, choice) => (
          <>
            {mode === 'categories' &&
              choice(
                'Amount format',
                [tr('Signed amount'), tr('Debit') + ' / ' + tr('Credit')],
                +o.split,
                (v) => update({ split: !!v }),
              )}
            {fields(mode, o.split).map((f) =>
              choice(
                names[f],
                sheet.head,
                o.map[f] ?? -1,
                (v) => update({ map: { ...o.map, [f]: v } }),
                optional(mode, f)
                  ? f === 'currency'
                    ? 'Single currency'
                    : 'Skip'
                  : 'Choose column',
              ),
            )}
            {choice('Decimal separator', ['1234.56', '1234,56'], +o.comma, (v) =>
              update({ comma: !!v }),
            )}
            {mode !== 'categories' &&
              choice(
                'Date format',
                ['YYYY-MM-DD · MM/DD/YYYY', 'YYYY-MM-DD · DD/MM/YYYY'],
                +o.dayFirst,
                (v) => update({ dayFirst: !!v }),
              )}
            {mode === 'aging' && (
              <label>
                {tr('As of')}
                <input
                  type="date"
                  value={o.asOf}
                  onChange={(e) => update({ asOf: e.target.value })}
                />
              </label>
            )}
            {mode === 'duplicates' && (
              <label>
                {tr('Days apart')}
                <input
                  type="number"
                  min="0"
                  max="90"
                  value={Number.isNaN(o.window) ? '' : o.window}
                  onChange={(e) => update({ window: e.target.valueAsNumber })}
                />
              </label>
            )}
            {mode === 'categories' && (
              <label>
                {tr('Category = keyword, keyword')}
                <textarea
                  value={o.rules}
                  maxLength={6000}
                  rows={5}
                  onChange={(e) => update({ rules: e.target.value })}
                />
              </label>
            )}
          </>
        ),
      }) satisfies Setup<Options>,
    [mode],
  )
  return <SheetReport config={config} onActive={onActive} />
}
