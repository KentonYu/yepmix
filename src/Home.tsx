import { ArrowDown, ArrowRight, CircleCheck, ShieldCheck } from 'lucide-react'
import { tr, route } from './i18n'
import { monthlyAllowance } from './offers'
import type { Slug } from './catalog'

export const featured = [
  'pdf-to-excel',
  'merge-csv-files',
  'split-excel-by-column',
  'image-redactor',
  'merge-organize-pdf',
  'margin-calculator',
] satisfies Slug[]

function Document({ excel = false }) {
  return (
    <div className={excel ? 'sheetDoc' : 'invoiceDoc'}>
      <b>{excel ? 'XLSX' : 'PDF'}</b>
      {!excel && <strong>{tr('Invoice')}</strong>}
      <div className="demoRows">
        {[
          'SKU',
          '×',
          tr('Total'),
          'A01',
          '10',
          '500.00',
          'B02',
          '5',
          '400.00',
          'C03',
          '2',
          '240.00',
        ].map((x, i) => (
          <span key={i}>{x}</span>
        ))}
      </div>
    </div>
  )
}

export function Home() {
  return (
    <section className="homeIntro">
      <div>
        <h1>
          {tr('Batch process files.')} <em>{tr('No uploads.')}</em>
        </h1>
        <p>
          {tr(
            'Clean up spreadsheets, convert PDFs, redact images and check your profit on each sale.',
          )}
        </p>
        <ul>
          <li>
            <CircleCheck />
            {tr('No sign-up')}
          </li>
          <li>
            <CircleCheck />
            {tr('{n} free full results per month').replace('{n}', String(monthlyAllowance))}
          </li>
        </ul>
        <div className="homeActions">
          <a className="btn" href="#all">
            {tr('Browse all tools')}
            <ArrowDown />
          </a>
          <a href={route('/pdf-to-excel') + '#sample'}>
            {tr('Try PDF to Excel')}
            <ArrowRight />
          </a>
        </div>
      </div>
      <div className="fileDemo" aria-hidden="true">
        <Document />
        <svg
          className="transfer"
          viewBox="0 0 68 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 26 Q27 4 60 12" strokeDasharray="2 7" />
          <path d="m53 3 8 9-11 7" />
        </svg>
        <Document excel />
        <ShieldCheck className="demoShield" />
      </div>
    </section>
  )
}
