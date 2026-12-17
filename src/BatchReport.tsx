import { useMemo } from 'react'
import { SheetReport, type Setup } from './SheetReport'
import { label, mapping, run, type Job, type Options } from './batch'
import { tr } from './i18n'

function setup(job: Job, slug: string): Setup<Options> {
  const names = job.fields.map(label)
  const numeric = job.fields.some((k) => /^[$~%]/.test(k))
  const dates = job.fields.some((k) => k.startsWith('@'))
  return {
    mode: slug,
    customFormat: true,
    sample: { sheet: 'CSV', head: names.map(tr), rows: job.sample },
    defaults: (head) => mapping(job, head, tr),
    analyze: (sheet, o) => run(job, sheet, o),
    prompt: 'Choose spreadsheet',
    hint: numeric
      ? 'Use one currency per worksheet.'
      : 'Match each field to a column before previewing.',
    guidance: [
      dates ? tr('Use YYYY-MM-DD for dates.') : '',
      numeric ? tr('Use plain amounts without thousands separators.') : '',
      job.fields.some((k) => k.startsWith('%')) ? tr('Enter 15 for 15%.') : '',
    ]
      .filter(Boolean)
      .join(' '),
    controls(o, update, sheet, choice) {
      return (
        <>
          {(job.wholeSheet?names.slice(0,1):names).map((n, i) =>
            choice(
              n,
              sheet.head,
              o.map[i],
              (v) => update({ map: o.map.map((p, j) => (i === j ? v : p)) }),
              'Choose column',
            ),
          )}
          {numeric &&
            choice('Decimal separator', ['1234.56', '1234,56'], +o.comma, (v) =>
              update({ comma: !!v }),
            )}
        </>
      )
    },
  }
}
export function BatchReport({
  job,
  slug,
  onActive,
}: {
  job: Job
  slug: string
  onActive: (v: boolean) => void
}) {
  const config = useMemo(() => setup(job, slug), [job, slug])
  return <SheetReport config={config} onActive={onActive} />
}
