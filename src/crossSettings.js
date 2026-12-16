// Only suggest a semantic alias when it identifies a single possible column.
const simple = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
function family(k) {
  const name = simple(k)
  if (/^(work|business|personal|contact)?email(address)?$/.test(name)) return 'email'
  if (/^(url|domain|website|companywebsite|site|webaddress)$/.test(name)) return 'url'
  if (/^(mobile|telephone|phone|workphone)(number)?$/.test(name)) return 'phone'
  if (/^(company|companyname|organization|organisation)$/.test(name)) return 'company'
}
export function suggestion(key, headers) {
  if (headers.includes(key)) return key
  const exact = headers.filter((h) => simple(h) === simple(key))
  if (exact.length === 1) return exact[0]
  const name = family(key)
  const similar = name ? headers.filter((h) => family(h) === name) : []
  return similar.length === 1 ? similar[0] : ''
}
export function mapping(tables, keys, prior) {
  const before = prior?.keys ?? []
  const maps = tables.map(({ head }, i) => {
    if (!i) return keys
    const kept = keys.map((k) => (before.includes(k) ? prior.maps[i][before.indexOf(k)] : ''))
    return keys.map((k, j) => {
      if (!before.includes(k)) {
        const guess = suggestion(k, head)
        if (guess && !kept.includes(guess)) kept[j] = guess
      }
      return kept[j]
    })
  })
  const rules = keys.map((key) => {
    const r = { ...(prior?.rules.find((r) => r.key === key) ?? { key, method: 'Exact' }) }
    if (keys.length === 1) delete r.empty
    return r
  })
  return {
    algorithm: 'Per column',
    threshold: '80',
    auto: '95',
    ...prior,
    keys,
    maps,
    rules,
    omit: [],
    partial: keys.length > 1 && !!prior?.partial,
  }
}
