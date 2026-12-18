import { toolAlert } from './usage'
import { save } from './download'
import { Dropdown } from './Dropdown'
import { route, tr, errorText, locale } from './i18n'
import { useResultAccess } from './ResultAccess'
import { useState, useMemo } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { asCsv, type DataTable } from './tables'
import { skus, catalogRows, type Rules } from './sku'
const defaults: Rules = { attributes: [], productLength: 0, optionLength: 0, productLast: false }
const sample = ['TEE', 'Navy, Sage', 'S, M, L']
export function SkuGenerator() {
  const [fields, setFields] = useState(sample)
  const [divider, setDivider] = useState('-')
  const [rules, edit] = useState(defaults)
  const [kept, keep] = useState<{ table: DataTable; demo: boolean }[]>([])
  const [problem, fail] = useState('')
  const demo = fields === sample && rules === defaults
  const list = catalogRows(kept.map((k) => k.table))
  function append(retain: boolean) {
    if (!table) return
    try {
      catalogRows([list, table])
      keep([...kept, { table, demo }])
      if (!retain) {
        setFields(['', '', ''])
        edit(defaults)
      }
      fail('')
    } catch (e) {
      fail(errorText((e as Error).message))
    }
  }
  const attrs = rules.attributes
  function change(i: number, values: { name?: string; values?: string }) {
    edit({ ...rules, attributes: attrs.map((v, j) => (j === i ? { ...v, ...values } : v)) })
  }
  let table: DataTable | undefined,
    error = ''
  try {
    if (fields[0] || !kept.length) table = skus(fields[0], fields[1], fields[2], divider, rules)
  } catch (e) {
    error = (e as Error).message
  }
  // Keystrokes are draft edits. Only an explicit, valid generation is a run.
  const draft = table ? JSON.stringify(table) : ''
  const [generated, generate] = useState('')
  const input = useMemo(
    () => (generated && generated === draft && !demo ? asCsv(JSON.parse(draft)) : undefined),
    [generated, draft, demo],
  )
  const access = useResultAccess(input, demo)
  const output = table
  return (
    <div className="calc sku">
      <div className="inputs">
        <h2>{tr('Product variants')}</h2>
        <div className="fields">
          {[tr('Product code'), tr('Colors'), tr('Sizes')].map((title, i) => (
            <label key={i}>
              {title}
              <input
                maxLength={i === 0 ? 64 : 4000}
                value={fields[i]}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setFields(fields.map((v, j) => (i === j ? e.target.value : v)))}
              />
            </label>
          ))}
          <label>
            {' '}
            {tr('Separator')}{' '}
            <Dropdown
              label={tr('Separator')}
              value={divider}
              onChange={setDivider}
              options={[
                { value: '-', label: tr('Hyphen (−)') },
                { value: '_', label: tr('Underscore (_)') },
                { value: '.', label: tr('Dot (.)') },
                { value: '', label: tr('None') },
              ]}
            />
          </label>
        </div>
        {attrs.map((a, i) => (
          <div key={i} className="skuAttr">
            <label>
              {tr('Attribute')} {i + 1}
              <input
                value={a.name}
                maxLength={30}
                onChange={(e) => change(i, { name: e.target.value })}
              />
            </label>
            <label>
              {tr('Values')}
              <input
                value={a.values}
                maxLength={4000}
                onChange={(e) => change(i, { values: e.target.value })}
              />
            </label>
            <button
              className="link"
              onClick={() => edit({ ...rules, attributes: attrs.filter((_, j) => i !== j) })}
            >
              {tr('Remove')}
            </button>
          </div>
        ))}
        {attrs.length < 4 && (
          <button
            className="link"
            onClick={() =>
              edit({
                ...rules,
                attributes: [
                  ...attrs,
                  { name: tr('Attribute') + ' ' + (attrs.length + 1), values: '' },
                ],
              })
            }
          >
            + {tr('Add attribute')}
          </button>
        )}
        <details className="sellerSettings">
          <summary>{tr('Code rules')}</summary>
          <div className="fields">
            {(['productLength', 'optionLength'] as const).map((key) => (
              <label key={key}>
                {tr(key === 'productLength' ? 'Product characters' : 'Variant characters')}
                <Dropdown
                  label={tr(key === 'productLength' ? 'Product characters' : 'Variant characters')}
                  value={String(rules[key])}
                  options={[0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16].map((n) => ({
                    label: n ? String(n) : tr('All'),
                    value: String(n),
                  }))}
                  onChange={(value) => edit({ ...rules, [key]: Number(value) })}
                />
              </label>
            ))}
          </div>
          <label className="option">
            <input
              type="checkbox"
              checked={rules.productLast}
              onChange={(e) => edit({ ...rules, productLast: e.target.checked })}
            />
            {tr('Product code last')}
          </label>
        </details>
        <p className="fine">
          {tr('Separate colors and sizes with commas. Leave unused fields blank.')}
        </p>
        <button
          className="link"
          onClick={() => {
            edit(defaults)
            fail('')
            setFields(sample)
            setDivider('-')
          }}
        >
          <RotateCcw size={14} /> {tr('Reset example')}{' '}
        </button>
      </div>
      <div className="skuList" aria-live="polite">
        {output && !demo && !input ? (
          <div className="rowTop">
            <h2>
              {output.rows.length} {tr('SKUs')}
            </h2>
            <button className="btn" onClick={() => generate(draft)}>
              {tr('Generate SKUs')}
            </button>
          </div>
        ) : output ? (
          access.gate(
            <p>
              {output.rows.length} {tr('SKUs')} · {tr('Limited preview')}
            </p>,
          ) || (
            <>
              <div className="rowTop">
                <h2>
                  {output.rows.length} {output.rows.length === 1 ? 'SKU' : tr('SKUs')}
                </h2>
                <button
                  className="btn"
                  onClick={() => save('yepmix-skus.csv', asCsv(output), undefined, access.identity)}
                >
                  <Download /> {tr('Download CSV')}{' '}
                </button>
              </div>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>{tr('Color')}</th>
                      <th>{tr('Size')}</th>
                      {output.header.slice(4).map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {output.rows.map(([sku, , ...values]) => (
                      <tr key={sku}>
                        <td>{sku}</td>
                        {values.map((v, i) => (
                          <td key={i}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="skuActions">
                <button className="link" onClick={() => append(false)}>
                  {tr('Add and clear')}
                </button>
                <button className="link" onClick={() => append(true)}>
                  {tr('Add and retain')}
                </button>
              </div>
              <a className="link add" href={route('/bulk-barcode-generator')}>
                {tr('Print labels from your CSV')} →
              </a>
            </>
          )
        ) : error ? (
          <p className="alert" ref={toolAlert} role="alert">
            {errorText(error)}
          </p>
        ) : null}
        {problem && (
          <p className="alert" ref={toolAlert} role="alert">
            {problem}
          </p>
        )}
        {kept.length > 0 && (
          <div className="skuSaved">
            <h2>
              {tr('Saved list')} · {list.rows.length}
            </h2>
            {kept.map(({ table: t }, i) => (
              <div className="rowTop" key={t.rows[0][0]}>
                <span>
                  {t.rows[0][1]} · {t.rows.length}
                </span>
                <button
                  className="link"
                  onClick={() => {
                    keep(kept.filter((_, j) => i !== j))
                    fail('')
                  }}
                >
                  {tr('Remove')}
                </button>
              </div>
            ))}
            <button
              className="btn"
              onClick={() =>
                save('yepmix-catalog.csv', asCsv(list), undefined, {
                  included: true, // Only fully unlocked rows can be appended.
                })
              }
            >
              <Download />
              {tr('Download list')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
