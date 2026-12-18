import { toolAlert } from './usage'
import { useState } from 'react'
import { Download, RotateCcw, ArrowUpRight } from 'lucide-react'
import { Dropdown } from './Dropdown'
import { parseAmount, showAmount, tr, locale, errorText } from './i18n'
import {
  regulatory,
  crossBorder,
  processingRate,
  insertionFee,
  performanceRates,
  type Performance,
  regions,
  categories,
  estimate,
  targetPrice,
  type Setup,
  type Category,
  type Goal,
  type Order,
} from './seller'
import { readCSV, csv } from './data.js'
import { save } from './download'

const categoryHints: Partial<Record<Category, string>> = {
  'Camera & phone accessories':
    'Memory cards use Electronics. Other camera and phone accessories use the standard rate.',
  'Selected computer hardware':
    'CPUs, RAM, motherboards, HDDs, SSDs, NAS, monitors and printers qualify. Use Electronics for other eligible hardware.',
  'Computer accessories':
    'Use Electronics for tablet memory card and USB adapters. Cables, keyboards, mice and laptop accessories use the standard rate.',
  'Motors tires':
    'Select Motors tires only for eligible tire categories. Most wheels and other parts use Motors parts & tools.',
  'Comics & trading cards':
    'Includes comic memorabilia, sports and non-sport trading cards and collectible card games. Select NFTs separately.',
  'Heavy equipment':
    'Includes commercial printing presses and food trucks, trailers and carts. The $20 insertion fee is separate from any reserve price fee.',
  'Musical instruments': 'Choose separate rates for guitars, basses, DJ and pro audio equipment.',
  'Motors parts & tools':
    'For parts and tools only. Tires, apparel and in-car technology have separate rates. Vehicle sales are excluded.',
  'Athletic shoes':
    'Men’s and women’s athletic shoes only. The $150 order-fee waiver uses the sale total per pair. Free insertion depends on a starting price of at least $150.',
  Handbags: 'Women’s bags and handbags only. Use Most categories for other bags.',
  Watches: 'Includes watch parts and accessories. Other jewelry has a separate rate.',
  Music: 'Select Vinyl records or NFTs separately.',
  'Books and movies': 'Select Vinyl records or NFTs separately.',
  Electronics:
    'Tripods and supports use the standard rate. For camera replacement parts and camera accessories (except memory cards), choose “Most categories”.',
}
const fields = {
  feeShipping: 'Shipping subject to final value fees',
  giftWrap: 'Gift wrap per order',
  discount: 'Discount',
  vat: 'VAT on fees',
  roas: 'Etsy Ads ROAS',
  fx: 'Bank currency per listing unit',
  price: 'Item price',
  cost: 'Item cost',
  qty: 'Quantity',
  shipping: 'Shipping charged',
  postage: 'Shipping cost',
  extra: 'Other costs',
  listing: 'Listing fee per item',
  fee: 'Processing rate',
  fixed: 'Fixed processing fee',
  tax: 'Sales tax',
  ads: 'Promoted listing',
  cap: 'Ad fee cap',
  otherRate: 'Additional fees',
  target: 'Target',
}
const keys = ['price', 'cost', 'qty', 'shipping', 'postage', 'extra'] as const
const initial = {
  feeShipping: '',
  giftWrap: '0',
  discount: '0',
  vat: '0',
  roas: '0',
  fx: '1',
  price: '100',
  cost: '25',
  qty: '1',
  shipping: '10',
  postage: '8',
  extra: '0',
  listing: '0.20',
  fee: '3',
  fixed: '0.25',
  tax: '0',
  ads: '0',
  cap: '100',
  otherRate: '0',
  target: '25',
}
const sample = (etsy: boolean) =>
  Object.fromEntries(
    Object.entries({ ...initial, listing: etsy ? '0.20' : '0' }).map(([k, v]) => [
      k,
      showAmount(v),
    ]),
  )
const names = new Intl.DisplayNames([locale], { type: 'region' })
const fmt = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function number(text: string, rate = false) {
  const value = parseAmount(text.trim())
  if (!(rate ? /^\d{1,6}(\.\d{1,6})?$/ : /^\d{1,8}(\.\d{1,2})?$/).test(value))
    throw Error('Use non-negative numbers with up to two decimal places.')
  return Number(value)
}
const columns = ['SKU', 'Price', 'Cost', 'Quantity', 'Shipping', 'Postage', 'Extra']
const outputs = [
  'Revenue',
  'Tax',
  'Costs',
  'Listing',
  'Transaction',
  'Processing',
  'Ads',
  'Other fees',
  'FX fee',
  'VAT on fees',
  'Gift wrap',
  'International fee',
  'Performance fee',
  'Total fees',
  'Payout',
  'Profit',
  'Margin %',
  'Return %',
  'Target price',
]
const example = ['TEE', '100', '25', '1', '10', '8', '0']
function resultRow(order: Order, setup: Setup) {
  const r = estimate(order, setup)
  return [
    r.revenue,
    r.tax,
    r.costs,
    r.listing,
    r.transaction,
    r.processing,
    r.ads,
    r.other,
    r.conversion,
    r.vatAmount,
    setup.giftWrap ?? 0,
    r.international,
    r.performance,
    r.fees,
    r.payout,
    r.profit,
    r.margin,
    r.roi,
    targetPrice(order, setup),
  ].map((n) => (n === null ? '' : n.toFixed(2)))
}
export function SellerCalculator({ etsy }: { etsy: boolean }) {
  const [v, set] = useState(() => sample(etsy))
  const [region, choose] = useState('US')
  const [international, setInternational] = useState(false)
  const [performance, setPerformance] = useState<Performance>('No surcharge')
  const [store, subscribe] = useState(false)
  const [category, select] = useState<Category>('Most categories')
  const [goal, setGoal] = useState<Goal>('Net profit')
  const [taxShipping, taxable] = useState(true)
  const [batchError, fail] = useState('')
  const [working, busy] = useState(false)
  const [conversion, convert] = useState(false)
  const [saved, keep] = useState<{ row: string[]; demo: boolean }[]>([])
  const [sku, name] = useState('')
  const [currency] = regions[region]
  const platform = etsy ? 'etsy' : 'ebay'
  const amount = (x: number) => currency + ' ' + fmt.format(x)
  const edit = (key: string, text: string) => set({ ...v, [key]: text })
  function reset() {
    convert(false)
    setInternational(false)
    setPerformance('No surcharge')
    name('')
    set(sample(etsy))
    choose('US')
    subscribe(false)
    select('Most categories')
    setGoal('Net profit')
    taxable(true)
    fail('')
  }
  function changeCountry(id: string) {
    const [code, rate, fixed] = regions[id]
    choose(id)
    setInternational(false)
    set({
      ...v,
      fx: conversion ? '' : '1',
      otherRate: showAmount(String(regulatory[id] ?? 0)),
      fee: showAmount(String(rate)),
      fixed: showAmount(String(fixed)),
      listing: code === 'USD' ? showAmount('0.20') : '',
      cap: code === 'USD' ? '100' : '',
      ads: '0',
      roas: '0',
    })
  }
  function field(k: keyof typeof fields, title = fields[k], pct = false) {
    return (
      <label key={k}>
        {tr(title)}
        {pct ? ' (%)' : ''}
        <input
          inputMode="decimal"
          value={v[k]}
          maxLength={14}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) =>
            k === 'roas' ? set({ ...v, roas: e.target.value, ads: '0' }) : edit(k, e.target.value)
          }
        />
      </label>
    )
  }
  function dropdown(
    label: string,
    value: string,
    items: string[] | readonly string[],
    change: (id: string) => void,
    translate = tr,
  ) {
    return (
      <label>
        {tr(label)}
        <Dropdown
          label={tr(label)}
          value={value}
          onChange={change}
          options={items.map((id) => ({ value: id, label: translate(id) }))}
        />
      </label>
    )
  }
  function orderFrom(row: string[]): Order {
    return Object.fromEntries(keys.map((k, i) => [k, number(row[i])])) as Order
  }
  function settings(): Setup {
    return {
      giftWrap: etsy ? number(v.giftWrap) : 0,
      feeShipping: !etsy && v.feeShipping.trim() ? number(v.feeShipping) : undefined,
      internationalFee: !etsy && international,
      performance,
      discount: number(v.discount),
      vat: number(v.vat),
      roas: etsy ? number(v.roas) : 0,
      conversion,
      fx: conversion ? number(v.fx, true) : 1,
      etsy,
      store,
      category,
      goal,
      target: number(v.target),
      taxShipping,
      listing: number(v.listing),
      tax: number(v.tax),
      ads: number(v.ads),
      cap: etsy && number(v.roas) === 0 && number(v.ads) > 0 ? number(v.cap) : 0,
      fee: etsy || category === 'Custom rate' ? number(v.fee) : 0,
      fixed: etsy ? number(v.fixed) : 0,
      otherRate: number(v.otherRate),
    }
  }
  function calculate() {
    const setup = settings()
    const row = keys.map((k) => v[k])
    const order = orderFrom(row)
    const result = estimate(order, setup)
    const target = targetPrice(order, setup)
    return { setup, order, result, target }
  }
  let output: ReturnType<typeof calculate> | undefined,
    issue = ''
  try {
    output = calculate()
  } catch (e) {
    issue = errorText((e as Error).message)
  }
  const template = () =>
    save(platform + '-template.csv', csv({ head: columns, rows: [example] }), 'text/csv', {
      sample: true,
    })
  function downloadReport(report: string[][], demo = false, single=false) {
    return save(
      platform + '-profit.csv',
      csv({ head: [...columns, 'Currency', ...outputs], rows: report }),
      'text/csv',
      { sample: demo, included:single },
    )
  }
  function exportRows(rows: string[][]) {
    const s = settings()
    const report = rows.map((row, i) => {
      try {
        const o = orderFrom(row.slice(1))
        return [row[0], ...keys.map((k) => String(o[k])), currency, ...resultRow(o, s)]
      } catch (e) {
        throw Error(tr('Record') + ' ' + (i + 2) + '. ' + errorText((e as Error).message))
      }
    })
    return downloadReport(report)
  }
  async function load(file: File) {
    busy(true)
    fail('')
    try {
      if (file.size > 2 * 1024 ** 2) throw Error('Use the template with up to 1,000 orders.')
      const t = readCSV(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      if (t.rows.length > 1000 || !columns.every((k) => t.head.includes(k)))
        throw Error('Use the template with up to 1,000 orders.')
      await exportRows(t.rows.map((row: string[]) => columns.map((k) => row[t.head.indexOf(k)])))
    } catch (e) {
      fail(errorText((e as Error).message))
    } finally {
      busy(false)
    }
  }
  const r = output?.result
  const current = output
    ? [
        sku,
        ...keys.map((k) => String(output!.order[k])),
        currency,
        ...resultRow(output.order, output.setup),
      ]
    : []
  const demo =
    !sku &&
    !conversion &&
    !international &&
    performance === 'No surcharge' &&
    region === 'US' &&
    !store &&
    category === 'Most categories' &&
    goal === 'Net profit' &&
    taxShipping &&
    JSON.stringify(v) === JSON.stringify(sample(etsy))
  const fixedInsertion =
    !etsy && (category === 'Heavy equipment' || category === 'Guitars and basses')
  const hint = etsy || (!store && category === 'Electronics') ? undefined : categoryHints[category]
  const feeSource = etsy
    ? 'https://www.etsy.com/legal/fees/'
    : store
      ? 'https://www.ebay.com/help/selling/fees-credits-invoices/store-selling-fees?id=4809'
      : 'https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822'
  return (
    <div className="calc seller">
      <div className="inputs">
        <div className="rowTop">
          <h2>
            {tr('Order details')} · {currency}
          </h2>
          <button className="link" onClick={reset}>
            <RotateCcw size={15} />
            {tr('Reset')}
          </button>
        </div>
        <div className="fields">
          {etsy
            ? dropdown(
                'Bank country',
                region,
                Object.keys(regions),
                changeCountry,
                (k) => names.of(k) ?? k,
              )
            : dropdown('Listing category', category, categories, (k) => {
                select(k as Category)
                set({
                  ...v,
                  listing: k === 'Heavy equipment' || k === 'Guitars and basses' ? '0' : v.listing,
                  fee: showAmount(store ? '12.7' : '13.6'),
                })
              })}
          {field('qty')}
          {hint && (
            <p className="fine categoryHint" role="status">
              {tr(hint)}{' '}
              {category === 'Electronics' &&
                tr('Check separate rates for computers, consoles and Motors.')}{' '}
              <a target="_blank" rel="noreferrer" href={feeSource}>
                {tr('Fee schedule')} <ArrowUpRight size={13} />
              </a>
            </p>
          )}
          {field('price')}
          {field('cost')}
          {field('shipping')}
          {field('postage')}
        </div>
        {!etsy && (
          <label className="option">
            <input type="checkbox" checked={store} onChange={(e) => subscribe(e.target.checked)} />
            {tr('Basic or higher eBay Store')}
          </label>
        )}
        {etsy && crossBorder.includes(region) && (
          <label className="option">
            <input
              type="checkbox"
              checked={international}
              onChange={(e) => {
                const checked = e.target.checked
                setInternational(checked)
                edit('fee', showAmount(String(processingRate(region, checked))))
              }}
            />
            {tr(region === 'CA' ? 'Order from outside Canada and the US' : 'International order')}{' '}
            (4%)
          </label>
        )}
        {etsy && currency !== 'USD' && (
          <p className="fine">
            {tr(
              'Enter the local equivalent of the $0.20 listing fee and, if applicable, the $100 ad cap.',
            )}
          </p>
        )}
        <details
          key={region}
          className="sellerSettings"
          open={etsy ? currency !== 'USD' : category === 'Custom rate'}
        >
          <summary>{tr('Fees, ads and tax')}</summary>
          <div className="fields">
            {fixedInsertion ? (
              <label>
                {tr('Insertion fee')}
                <input readOnly value={amount(insertionFee(category, 0))} />
              </label>
            ) : (
              field('listing', etsy ? 'Listing fee per item' : 'Insertion fee')
            )}
            {field('extra')}
            {field('discount', 'Discount', true)}
            {field('vat', 'VAT on fees', true)}
            {etsy ? (
              <>
                {field('fee', 'Processing rate', true)}
                {field('fixed')}
              </>
            ) : (
              category === 'Custom rate' && field('fee', 'Final value fee', true)
            )}
            {etsy
              ? dropdown(
                  'Offsite Ads',
                  v.ads,
                  ['0', '12', '15'],
                  (k) => set({ ...v, ads: k, roas: '0' }),
                  (k) => k + '%',
                )
              : field('ads', 'Promoted listing', true)}
            {etsy &&
              v.ads !== '0' &&
              (currency === 'USD' ? (
                <label>
                  {tr('Ad fee cap')}
                  <input readOnly value={amount(100)} />
                </label>
              ) : (
                field('cap')
              ))}
            {etsy && field('giftWrap')}
            {!etsy && field('feeShipping')}
            {!etsy &&
              dropdown(
                'Seller performance',
                performance,
                Object.keys(performanceRates),
                (k) => setPerformance(k as Performance),
                (k) => tr(k) + ' · ' + performanceRates[k as Performance] + '%',
              )}
            {etsy && field('roas')}
            {conversion && field('fx')}
            {field('otherRate', etsy ? 'Regulatory fee' : 'Additional fees', true)}
            {field('tax', 'Sales tax', true)}
          </div>
          {!etsy && (
            <label className="option">
              <input
                type="checkbox"
                checked={international}
                onChange={(e) => setInternational(e.target.checked)}
              />
              {tr('US seller with a foreign buyer or address, outside eBay International Shipping')}{' '}
              (+1.65%)
            </label>
          )}
          {etsy && (
            <label className="option">
              <input
                type="checkbox"
                checked={conversion}
                onChange={(e) => {
                  convert(e.target.checked)
                  edit('fx', '')
                }}
              />
              {tr('Convert item price only. All other amounts in bank currency.')} (+2.5%)
            </label>
          )}
          <label className="option">
            <input
              type="checkbox"
              checked={taxShipping}
              onChange={(e) => taxable(e.target.checked)}
            />
            {tr('Tax shipping')}
          </label>
          {!fixedInsertion && (
            <p className="fine">
              {tr(
                etsy
                  ? 'Only enter tax collected separately by Etsy. Include personalization and any tax already in the listing price once. Check the regulatory rate for your seller location.'
                  : store
                    ? 'After free listings, enter the fixed-price or auction fee. Basic $0.25 for both, Premium $0.10 or $0.15, Anchor and Enterprise $0.05 or $0.10.'
                    : 'After free listings, enter $0.35 without a store or $0.30 with Starter.',
              )}
            </p>
          )}
          {etsy && v.ads !== '0' && (
            <p className="fine">
              {tr(
                'Offsite Ads apply only to attributed orders. Use 15% until the shop qualifies for 12% at $10,000 in 365 days. The lower rate then continues.',
              )}
            </p>
          )}
          {!etsy && (
            <p className="fine">
              {tr(
                'Enter shipping for the final value fee only if it differs, e.g. the cheapest domestic option for express delivery. Enter 0 for exempt shipping.',
              )}
            </p>
          )}
          {!etsy && performance !== 'No surcharge' && (
            <p className="fine">
              {tr('Use Below Standard if both penalties apply. INAD means item not as described.')}
            </p>
          )}
        </details>
        <div className="fields">
          {dropdown('Pricing goal', goal, ['Net profit', 'Profit margin', 'Return on cost'], (k) =>
            setGoal(k as Goal),
          )}
          {field('target', 'Target', goal !== 'Net profit')}
        </div>
        <p className="fine">
          {tr('Estimates only. Check current rates and exceptions.')}{' '}
          <a target="_blank" rel="noreferrer" href={feeSource}>
            {tr('Fee schedule')} <ArrowUpRight size={13} />
          </a>
          {etsy && (
            <>
              {' '}
              ·{' '}
              <a
                href="https://help.etsy.com/hc/en-us/articles/115015628847"
                rel="noreferrer"
                target="_blank"
              >
                {tr('Processing rate')} ↗
              </a>
            </>
          )}
        </p>
      </div>
      <section>
        {r && output ? (
          <div className="saleSummary">
            <div className="saleHero">
              <span>{tr('Net profit')}</span>
              <strong>{amount(r.profit)}</strong>
              <span>
                {tr('Profit margin')} {r.margin === null ? '—' : fmt.format(r.margin) + '%'} ·{' '}
                {tr('Return on cost')} {r.roi === null ? '—' : fmt.format(r.roi) + '%'}
              </span>
            </div>
            {r.revenue > 0 && (
              <svg
                className="saleBar"
                aria-hidden="true"
                preserveAspectRatio="none"
                viewBox={`0 0 ${Math.max(0, r.profit) + r.fees + r.costs} 1`}
              >
                <rect width={Math.max(0, r.profit)} height="1" fill="#098559" />
                <rect x={Math.max(0, r.profit)} width={r.fees} height="1" fill="#cf7820" />
                <rect
                  x={Math.max(0, r.profit) + r.fees}
                  width={r.costs}
                  height="1"
                  fill="#74859e"
                />
              </svg>
            )}
            <div className="saleLine">
              <span>{tr('Revenue')}</span>
              <b>{amount(r.revenue)}</b>
            </div>
            <div className="saleLine">
              <span>{tr('Your costs')}</span>
              <b>{amount(-r.costs)}</b>
            </div>
            <details open>
              <summary className="saleLine">
                <span>{tr('Total fees')}</span>
                <b>{amount(-r.fees)}</b>
              </summary>
              {[
                [etsy ? 'Listing fee' : 'Insertion fee', r.listing],
                [etsy ? 'Transaction fee' : 'Final value fee', r.transaction],
                [etsy ? 'Payment processing' : 'Order fee', r.processing],
                ['Advertising', r.ads],
                ['International fee', r.international],
                ['Performance fee', r.performance],
                [etsy ? 'Regulatory fee' : 'Additional fees', r.other],
                ['Currency conversion', r.conversion],
                ['VAT on fees', r.vatAmount],
              ]
                .filter(([, n]) => n !== 0)
                .map(([name, n]) => (
                  <div className="saleLine subFee" key={name}>
                    <span>{tr(String(name))}</span>
                    <span>{amount(Number(n))}</span>
                  </div>
                ))}
            </details>
            <div className="saleLine">
              <span>{tr('Payout before costs')}</span>
              <b>{amount(r.payout)}</b>
            </div>
            {r.tax > 0 && (
              <div className="saleLine">
                <span>{tr('Tax collected by marketplace')}</span>
                <b>{amount(r.tax)}</b>
              </div>
            )}
            <div className="targetPrice">
              <span>{tr('Target item price')}</span>
              {output.target === null ? (
                <b>{tr('No feasible price')}</b>
              ) : (
                <button
                  className="link"
                  onClick={() => edit('price', showAmount(output!.target!.toFixed(2)))}
                >
                  {conversion ? fmt.format(output.target) : amount(output.target)} · {tr('Apply')}
                </button>
              )}
            </div>
            <div className="saveOffer">
              <input
                aria-label="SKU"
                placeholder="SKU"
                value={sku}
                onChange={(e) => name(e.target.value)}
                maxLength={64}
              />
              <button
                className="link"
                disabled={saved.length >= 1000}
                onClick={() => {
                  keep([...saved, { row: current, demo }])
                  name('')
                }}
              >
                {tr('Add to worksheet')}
              </button>
            </div>
            <button className="btn primary" onClick={() => downloadReport([current],demo,true)}>
              <Download size={16} />
              {tr('Download CSV')}
            </button>
          </div>
        ) : (
          <p className="alert" ref={toolAlert} role="alert">
            {issue}
          </p>
        )}
        {saved.length > 0 && (
          <details className="bulk" open>
            <summary>
              {tr('Worksheet')} · {saved.length}
            </summary>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>{tr('Revenue')}</th>
                    <th>{tr('Net profit')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {saved.map(({ row }, i) => (
                    <tr key={i}>
                      <td>{row[0] || i + 1}</td>
                      <td>
                        {row[7]} {row[8]}
                      </td>
                      <td>
                        {row[7]} {row.at(-4)}
                      </td>
                      <td>
                        <button
                          className="link"
                          onClick={() => keep(saved.filter((_, j) => j !== i))}
                        >
                          {tr('Remove')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="link"
              onClick={() =>
                downloadReport(
                  saved.map((x) => x.row),
                  saved.every((x) => x.demo),
                )
              }
            >
              {tr('Download worksheet')}
            </button>
          </details>
        )}
        <details className="bulk">
          <summary>{tr('Calculate a CSV in bulk')}</summary>
          <p>
            {tr('Use the template with up to 1,000 orders.')}{' '}
            {tr('Fees and targets apply to every row.')}
          </p>
          <div className="actions">
            <button className="link" onClick={template}>
              {tr('Download template')}
            </button>
            <label className="btn">
              {tr('Choose CSV')}
              <input
                type="file"
                accept=".csv"
                hidden
                disabled={working}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void load(f)
                  e.target.value = ''
                }}
              />
            </label>
          </div>
          {batchError && (
            <p className="alert" ref={toolAlert} role="alert">
              {batchError}
            </p>
          )}
        </details>
      </section>
    </div>
  )
}
