export const algorithms = ['Exact', 'Levenshtein', 'Jaro-Winkler', 'Per column']
export const distances = ['Levenshtein', 'Jaro-Winkler']
export const phonetic = 'Double Metaphone'
export const listMethods = ['Exact', 'Smart text', 'Email', 'Company name', 'URL', 'Phone']
export const methods = [
  ...listMethods,
  'Number',
  'Date and time',
  'Checkbox',
  phonetic,
  ...distances,
]

export function usesScores(step) {
  if (step.algorithm !== 'Per column') return step.algorithm !== 'Exact'
  return (
    step.partial ||
    step.rules.some((r) => r.empty || r.method === phonetic || distances.includes(r.method))
  )
}
export function settings(method, multiple) {
  const flags = []
  if (method === 'Exact') flags.push(['sensitive', 'Case sensitive'])
  if (method === 'URL')
    flags.push(['domain', 'Ignore subdomains'], ['path', 'Ignore path'], ['query', 'Ignore query'])
  if (listMethods.includes(method)) flags.push(['list', 'Multiple values (;)'])
  if (method === phonetic || distances.includes(method)) flags.push(['company', 'Company name'])
  if (multiple && method !== 'Exact' && method !== 'Checkbox')
    flags.push(['empty', 'Allow missing values'])
  return flags
}

export const fieldRules = [
  'Needs review',
  'Keep selected',
  'Combine values',
  'Longest',
  'Shortest',
  'Most frequent',
  'Highest',
  'Lowest',
  'Newest',
  'Oldest',
]
export const destinations = [
  'Most complete',
  'Keep first',
  'Keep last',
  'Highest',
  'Lowest',
  'Newest',
  'Oldest',
  'Matching value',
]

export function rowSpecific(step) {
  return (
    step.op === 'Review duplicates' &&
    (!!step.omit?.length || Object.keys(step.decisions ?? {}).length > 0)
  )
}
