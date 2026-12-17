import { define, table, group, sum, distinct } from '../batch.ts'

export default define(
  'Coupon Order $Sales $Discount $Cost',
  [
    ['NEW', '201', 100, 10, 70],
    ['SALE', '202', 80, 5, 76],
    ['NEW', '203', 60, 10, 40],
  ],
  (rows) => {
    distinct(rows, (r) => r[1])
    return [
      table(
        'Details',
        'Coupon Orders $Sales $Discount $Net_sales $Profit $Average_order',
        group(rows, (r) => r[0]).map(([k, list]) => {
          const gross = sum(list, (r) => r[2]),
            discount = sum(list, (r) => r[3]),
            net = gross - discount
          return [
            k,
            list.length,
            gross,
            discount,
            net,
            net - sum(list, (r) => r[4]),
            net / list.length,
          ]
        }),
      ),
    ]
  },
)
