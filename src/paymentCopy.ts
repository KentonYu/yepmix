import { tr } from './i18n'
import { checkoutTest, price } from './mode'
import { offers, offerFor } from './offers'

export function batchPricing(slug: string) {
  const key = offerFor(slug)
  if (!key) return ''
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
    price() +
    ' · ' +
    tr('24-hour pass') +
    ' ' +
    price('day') +
    ' · Pro ' +
    price('month') +
    tr('/month') +
    (checkoutTest ? ' (' + tr('Test payment') + ').' : '.')
  )
}
