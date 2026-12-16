// Target IDs stay stable when a shared destination is renamed.
const normalized = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
export function draftMapping(tables) {
  const fields = []
  const maps = tables.map(({ head, guesses }) => {
    const available = fields.slice()
    const existing = available.map((f) => normalized(f.name))
    const keys = head.map(normalized)
    return head.map((name, j) => {
      const exact = available.findIndex((f) => f.name === name)
      if (exact >= 0) return exact
      const key = keys[j]
      const matches = existing.map((n, i) => (n === key ? i : -1)).filter((i) => i >= 0)
      if (key && matches.length === 1 && keys.indexOf(key) === keys.lastIndexOf(key))
        return matches[0]
      return fields.push({ name, type: guesses?.[j] || 'Text' }) - 1
    })
  })
  return { fields, maps, reject: false, source: false }
}

export function activeFields({ maps }) {
  return [...new Set(maps.flat())].filter((i) => i !== -1).sort((a, b) => a - b)
}
export function mappingIssue(opts) {
  const ids = activeFields(opts)
  const names = ids.map((i) => opts.fields[i]?.name.trim())
  if (
    !names.length ||
    names.length + Number(opts.source) > 100 ||
    names.some((n) => !n) ||
    new Set(names).size !== names.length
  )
    return 'Use 1–100 unique, non-empty column headers.'
  for (const map of opts.maps) {
    const used = map.filter((j) => j !== -1)
    if (!used.length) return 'Choose at least one column per file.'
    if (new Set(used).size !== used.length) return 'Check columns'
  }
}
