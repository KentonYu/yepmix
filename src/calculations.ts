import { Decimal } from 'decimal.js'
export const calculators = {
  'marketplace-fee-calculator': {
    fields: ['Buyer payment', 'Order costs', 'Fee rate (%)', 'Fixed fee'],
    sample: ['50', '25', '10', '0.30'],
  },
  'roas-calculator': {
    fields: ['Ad revenue', 'Ad spend', 'Pre-ad margin (%)'],
    sample: ['2000', '500', '40'],
  },
  'currency-converter': {
    fields: ['Amount', 'Exchange rate', 'Fee (%)'],
    sample: ['100', '0.80', '1'],
  },
  'sales-tax-calculator': { fields: ['Pre-tax price', 'Tax rate (%)'], sample: ['100', '8.25'] },
  'break-even-calculator': {
    fields: ['Fixed costs', 'Selling price', 'Cost per unit'],
    sample: ['1000', '25', '10'],
  },
  'margin-calculator': { fields: ['Cost per item', 'Selling price'], sample: ['60', '100'] },
  'unit-price-calculator': {
    fields: ['Pack A price', 'Pack A quantity', 'Pack B price', 'Pack B quantity'],
    sample: ['12', '6', '18', '10'],
  },
  'discount-calculator': { fields: ['Original price', 'Discount (%)'], sample: ['80', '25'] },
}
export type Calculation = keyof typeof calculators
export function calculate(
  key: Calculation,
  values: string[],
  currency: string,
  options: { inclusive?: boolean; shipping?: string[]; to?: string } = {},
): [string, string][] {
  const spec = calculators[key]
  const fields = options.shipping ? [...spec.fields, 'Shipping A', 'Shipping B'] : spec.fields
  const inputs = [...values, ...(options.shipping ?? [])]
  const [a, b, c, d, e, f] = fields.map((field, i) => {
    const raw = inputs[i]?.trim() || ''
    const v = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)
      ? raw.replaceAll(',', '')
      : raw.startsWith('.')
        ? '0' + raw
        : raw
    if (!/^\d{1,10}(\.\d{1,6})?$/.test(v))
      throw new Error(
        'Enter a non-negative number for ' +
          field.toLowerCase() +
          ' (up to 10 digits and 6 decimal places).',
      )
    const input = new Decimal(v)
    if (field.includes('(%)') && input.gt(100)) throw Error(field + ' cannot exceed 100%.')
    return input
  })
  const money = (v: Decimal, places = 2) =>
    currency +
    ' ' +
    (!v.eq(0) && v.toDecimalPlaces(places).eq(0)
      ? v.toSignificantDigits(4).toString()
      : v.toFixed(places))
  const percent = (v: Decimal) => v.mul(100).toFixed(2) + '%'
  switch (key) {
    case 'marketplace-fee-calculator': {
      const total = a.toDecimalPlaces(2)
      const fees = total.mul(c).div(100).plus(d).toDecimalPlaces(2)
      const payout = total.minus(fees),
        profit = payout.minus(b.toDecimalPlaces(2))
      return [
        ['Profit per order', money(profit)],
        ['Total fees', money(fees)],
        ['Net payout', money(payout)],
        ['Profit margin', total.eq(0) ? 'Undefined' : percent(profit.div(total))],
      ]
    }
    case 'roas-calculator': {
      if (b.eq(0)) throw Error('Ad spend must be greater than zero.')
      const contribution = a.mul(c).div(100)
      return [
        ['Return on ad spend', a.div(b).toFixed(2) + '×'],
        ['Break-even ROAS', c.eq(0) ? 'Unreachable' : new Decimal(100).div(c).toFixed(2) + '×'],
        ['Max. spend to break even', money(contribution)],
        ['After ad spend', money(contribution.minus(b))],
      ]
    }
    case 'currency-converter': {
      if (b.eq(0)) throw Error('Exchange rate must be positive.')
      const dest = options.to ?? 'GBP'
      if (currency === dest) throw Error('Choose two different currencies.')
      const gross = a.mul(b).toDecimalPlaces(2),
        fee = gross.mul(c).div(100).toDecimalPlaces(2)
      const converted = (x: Decimal) => dest + ' ' + x.toFixed(2)
      return [
        ['Estimated receipt', converted(gross.minus(fee))],
        ['Before fees', converted(gross)],
        ['Fee', converted(fee)],
        ['Source amount', money(a)],
      ]
    }
    case 'sales-tax-calculator': {
      const amount = a.toDecimalPlaces(2)
      const rate = b.div(100)
      const price = options.inclusive ? amount.div(rate.plus(1)).toDecimalPlaces(2) : amount
      const total = options.inclusive ? amount : price.plus(price.mul(rate).toDecimalPlaces(2))
      return [
        [
          options.inclusive ? 'Pre-tax price' : 'Total with tax',
          money(options.inclusive ? price : total),
        ],
        ['Tax amount', money(total.minus(price))],
        [options.inclusive ? 'Total with tax' : 'Pre-tax price', money(amount)],
      ]
    }
    case 'break-even-calculator': {
      const contribution = b.minus(c)
      if (contribution.lte(0)) throw Error('Selling price must exceed cost per unit.')
      const units = a.div(contribution).ceil()
      return [
        ['Units to break even', units.toFixed(0)],
        ['Sales at target', money(units.mul(b))],
        ['Contribution per unit', money(contribution)],
        ['Profit at target', money(units.mul(contribution).minus(a))],
      ]
    }
    case 'margin-calculator': {
      if (b.eq(0)) throw new Error('Selling price must be greater than zero.')
      const profit = b.minus(a)
      return [
        ['Gross margin', percent(profit.div(b))],
        ['Gross profit', money(profit)],
        ['Markup', a.eq(0) ? 'Undefined' : percent(profit.div(a))],
      ]
    }
    case 'discount-calculator': {
      const original = a.toDecimalPlaces(2)
      const sale = original.mul(new Decimal(100).minus(b)).div(100).toDecimalPlaces(2)
      return [
        ['Sale price', money(sale)],
        ['You save', money(original.minus(sale))],
        ['Original price', money(original)],
      ]
    }
    case 'unit-price-calculator': {
      if (b.eq(0) || d.eq(0)) throw new Error('Both quantities must be greater than zero.')
      const x = a.plus(e ?? 0).div(b),
        y = c.plus(f ?? 0).div(d)
      return [
        ['Better price', x.eq(y) ? 'Equal price' : x.lt(y) ? 'Pack A' : 'Pack B'],
        ['Pack A per unit', money(x, 4)],
        ['Pack B per unit', money(y, 4)],
        ['Savings per unit', x.eq(y) ? '0.00%' : percent(x.minus(y).abs().div(Decimal.max(x, y)))],
      ]
    }
  }
}
