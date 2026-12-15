import { Decimal } from 'decimal.js'
export const calculators = {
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
): [string, string][] {
  const spec = calculators[key]
  const [a, b, c, d] = spec.fields.map((field, i) => {
    const v = values[i]?.trim() || ''
    if (!/^\d{1,10}(\.\d{1,6})?$/.test(v))
      throw new Error(
        'Enter a non-negative number for ' +
          field.toLowerCase() +
          ' (up to 10 digits and 6 decimal places).',
      )
    return new Decimal(v)
  })
  const money = (v: Decimal, places = 2) =>
    currency +
    ' ' +
    (v.gt(0) && v.toDecimalPlaces(places).eq(0)
      ? v.toSignificantDigits(4).toString()
      : v.toFixed(places))
  const percent = (v: Decimal) => v.mul(100).toFixed(2) + '%'
  switch (key) {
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
      if (b.gt(100)) throw new Error('Discount must be between 0 and 100%.')
      const saved = a.mul(b).div(100)
      return [
        ['Sale price', money(a.minus(saved))],
        ['You save', money(saved)],
        ['Original price', money(a)],
      ]
    }
    case 'unit-price-calculator': {
      if (b.eq(0) || d.eq(0)) throw new Error('Both quantities must be greater than zero.')
      const x = a.div(b),
        y = c.div(d)
      return [
        ['Better price', x.eq(y) ? 'Equal price' : x.lt(y) ? 'Pack A' : 'Pack B'],
        ['Pack A per unit', money(x, 4)],
        ['Pack B per unit', money(y, 4)],
        ['Savings per unit', x.eq(y) ? '0.00%' : percent(x.minus(y).abs().div(Decimal.max(x, y)))],
      ]
    }
  }
}
