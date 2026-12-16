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
    price(key) +
    ' (' +
    tr('Test payment') +
    ').'
  )
}
