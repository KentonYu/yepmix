import { tr } from './i18n'
import { checkoutTest } from './mode'
import { offers, offerFor, price } from './offers'

export function batchPricing(slug: string) {
  const key = offerFor(slug)
  if (!key || !checkoutTest) return ''
  const { limit, unit } = offers[key]
  return (
    tr('Free allowance') +
    ' · ' +
    limit +
    ' ' +
    tr(unit) +
    '. ' +
    tr('Larger batches') +
    ' · ' +
    tr('One batch') +
    ' ' +
    price(key) +
    ' · ' +
    tr('24-hour pass') +
    ' ' +
    price(key, 'day') +
    ' · Pro ' +
    price(key, 'month') +
    tr('/month') +
    ' (' +
    tr('Test payment') +
    ').'
  )
}
