import { define, table, sum, check, round, distinct } from '../batch.ts'

export default define(
  'Reference $Principal %Annual_rate +Term',
  [
    ['Loan A', 1200, 0, 12],
    ['Loan B', 1000, 12, 2],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    check(rows.every((r) => r[3] <= 600) && sum(rows, (r) => r[3]) <= 50000)
    const lines: (string | number)[][] = [],
      totals: (string | number)[][] = []
    for (const [id, p, annual, term] of rows) {
      const rate = annual / 1200,
        payment = round(rate ? (p * rate) / -Math.expm1(-term * Math.log1p(rate)) : p / term)
      let balance = p,
        interest = 0
      for (let i = 1; i <= term; i++) {
        const fee = round((balance * round(annual * 100)) / 120000),
          principal = i === term ? balance : Math.min(balance, Math.max(0, payment - fee))
        balance -= principal
        interest += fee
        lines.push([id, i, principal + fee, fee, principal, balance])
      }
      totals.push([id, p, interest, p + interest])
    }
    return [
      table('Details', 'Reference Month $Payment $Interest $Principal $Balance', lines),
      table('Summary', 'Reference $Principal $Interest $Total', totals),
    ]
  },
)
