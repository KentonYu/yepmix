export const joins = ['Full outer join', 'Left join', 'Inner join']
export const statuses = ['Added', 'Removed', 'Changed', 'Unchanged']
export const reports = ['Cell changes', 'Row summary', 'Side by side']
export const filters = ['Differences', 'All rows', ...statuses]
export function suggestDiff(left, right) {
  const lower = (s) => s.toLowerCase()
  const taken = new Set()
  const columns = left.map((name) => {
    if (right.includes(name)) {
      taken.add(name)
      return name
    }
    const matches = right.filter((h) => !left.includes(h) && lower(h) === lower(name))
    if (
      matches.length !== 1 ||
      taken.has(matches[0]) ||
      left.filter((h) => lower(h) === lower(name)).length !== 1
    )
      return ''
    taken.add(matches[0])
    return matches[0]
  })
  const paired = left.filter((_, i) => columns[i])
  const key =
    ['id', 'sku', 'uuid', 'email', 'key']
      .map((k) => paired.find((h) => lower(h) === k))
      .find(Boolean) ||
    paired.find((h) => /(?:^|[ _-])id$/i.test(h)) ||
    paired[0]
  return {
    columns,
    keys: key ? [key] : [],
    join: joins[0],
    full: false,
    fold: false,
    trim: false,
    nulls: false,
  }
}
