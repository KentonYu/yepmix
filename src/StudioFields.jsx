import { tr } from './i18n'
import { Dropdown } from './Dropdown'
const choices = (a, raw) => a.map((x) => ({ value: x, label: raw ? x : tr(x) }))
export function Select({ label, items, value, set, raw = false, labels = {}, placeholder }) {
  return (
    <div className="stField">
      <span>{tr(label)}</span>
      <Dropdown
        label={tr(label)}
        value={value}
        onChange={set}
        options={
          items
            ? [
                ...(placeholder ? [{ value: '', label: tr(placeholder), disabled: true }] : []),
                ...choices(items, raw),
              ]
            : Object.entries(labels).map(([value, label]) => ({ value, label: tr(label) }))
        }
      />
    </div>
  )
}
export function Field({ label, value, set, ...props }) {
  return (
    <label className="stField">
      <span>{tr(label)}</span>
      <input value={value} onChange={(e) => set(e.target.value)} {...props} />
    </label>
  )
}
export function Toggle({ label, on, set }) {
  return (
    <label className="stToggle">
      <input type="checkbox" checked={!!on} onChange={(e) => set(e.target.checked)} />
      {tr(label)}
    </label>
  )
}
export function Patch({ state, set, prop, label, items, labels, raw, ...rest }) {
  const props = { label, value: state[prop] ?? '', set: (x) => set({ ...state, [prop]: x }) }
  return items || labels ? (
    <Select {...props} {...{ items, labels, raw }} />
  ) : (
    <Field {...props} {...rest} />
  )
}
