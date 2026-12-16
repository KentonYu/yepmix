import Decimal from 'decimal.js'
import { doubleMetaphone } from 'double-metaphone'
import { getDomain } from 'tldts'
import { company } from './company.js'
import { dateValue } from './dateValue.js'
import { check } from './data.js'
import { methods, settings, phonetic, distances } from './duplicateOptions.js'

export function checkRules({ rules, keys, partial }) {
  check(
    Array.isArray(rules) &&
      rules.length === keys.length &&
      (partial === undefined || typeof partial === 'boolean'),
    'Invalid step',
  )
  rules.forEach((rule, j) => {
    check(rule && rule.key === keys[j] && methods.includes(rule.method), 'Invalid step')
    if (Object.hasOwn(rule, 'minimum')) {
      const n = rule.minimum
      check(
        distances.includes(rule.method) &&
          (typeof n === 'number' || (typeof n === 'string' && /^\d+$/.test(n))) &&
          Number.isInteger(Number(n)) &&
          Number(n) >= 50 &&
          Number(n) <= 100,
        'Check the matching thresholds.',
      )
    }
    const flags = settings(rule.method, keys.length > 1).map(([key]) => key)
    check(
      Object.keys(rule).every(
        (k) =>
          k === 'key' ||
          k === 'method' ||
          k === 'minimum' ||
          (flags.includes(k) && typeof rule[k] === 'boolean'),
      ),
      'Invalid step',
    )
  })
}

function mailbox(value) {
  let address = value.match(/<([^<>]+)>$/)?.[1]?.trim() ?? value
  if (/^mailto:/i.test(address)) {
    try {
      address = decodeURIComponent(address.slice(7).split('?')[0]).trim()
    } catch {
      return
    }
  }
  const parts = address.toLowerCase().split('@')
  if (parts.length !== 2 || /[\s,;<>]/.test(address)) return
  let [user, host] = parts
  user = user.split('+')[0]
  if (host === 'googlemail.com') host = 'gmail.com'
  if (host === 'gmail.com') user = user.replaceAll('.', '')
  if (user && host) return user + '@' + host
}
function website(value, rule) {
  if (
    /[\s\\]/.test(value) ||
    (/^[a-z][a-z\d+.-]*:\/\//i.test(value) && !/^https?:\/\//i.test(value))
  )
    return
  try {
    const url = new URL(
      /^https?:\/\//i.test(value) ? value : 'https://' + value.replace(/^\/\//, ''),
    )
    if (url.username || url.password || !url.hostname) return
    const host = rule.domain
      ? (getDomain(url.hostname, { allowPrivateDomains: true }) ?? url.hostname)
      : url.hostname
    return (
      host +
      (url.port ? ':' + url.port : '') +
      (rule.path ? '' : url.pathname.replace(/\/$/, '')) +
      (rule.query ? '' : url.search) +
      url.hash
    )
  } catch {
    return
  }
}
function stripCompany(s) {
  const text = company(s)
  // Only remove trailing qualifiers. Keep at least one identifying word.
  const parts = text.split(/[\s,]+/)
  while (
    parts.length > 1 &&
    /^(group|partners|holdings?|international|global|europe|uk|usa|asia|emea|apac)$/i.test(
      parts.at(-1),
    )
  )
    parts.pop()
  return company(parts.join(' '))
}
function words(s) {
  return s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]+/gu)
    ?.sort()
    .join('')
}
function single(v, r) {
  const s = v.trim()
  if (r.method === 'Checkbox') {
    if (/^(true|yes|1|checked|on|✓|☑)$/i.test(s)) return '1'
    if (/^(false|no|0|unchecked|off|☐|)$/i.test(s)) return '0'
    return
  }
  if (!s) return
  switch (r.method) {
    case 'Exact':
      return r.sensitive ? s : s.toLowerCase()
    case 'Smart text':
      return words(s)
    case 'Email':
      return mailbox(s)
    case 'URL':
      return website(s, r)
    case 'Phone':
      return /^[\d\s\p{P}\p{S}]+$/u.test(s) ? s.replace(/\D/g, '') : undefined
    case 'Number':
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? new Decimal(s).toString() : undefined
    case 'Date and time':
      return dateValue(s)?.toString()
    case 'Company name':
      return words(stripCompany(s))
    case phonetic:
      return words(r.company ? stripCompany(s) : s)
    default:
      return (r.company ? stripCompany(s) : s).normalize('NFKC').toLowerCase()
  }
}
const limit = 'Use fewer or shorter values for fuzzy matching.'
export function fieldValue(raw, rule, score) {
  if (score) check(raw.length <= 128, limit)
  // Null is invalid input, distinct from a genuinely missing secondary key.
  const tokens = rule.list ? raw.split(';').filter((x) => x.trim()) : [raw]
  if (rule.method !== 'Checkbox' && (!raw.trim() || !tokens.length)) return rule.empty ? [] : null
  if (rule.list) check(tokens.length <= 128, 'Too many values for matching.')
  const values = [...new Set(tokens.map((v) => single(v, rule)).filter(Boolean))]
  if (!values.length) return null
  if (score)
    check(
      values.every((x) => x.length <= 128),
      limit,
    )
  if (rule.method === phonetic && /^[a-z]+$/.test(values[0]))
    values.codes = doubleMetaphone(values[0]).filter(Boolean)
  return values
}

export function fieldScore(a, b, r, similarity) {
  if (!a.length || !b.length) return a.length === b.length ? 100 : 75
  if (a.some((x) => b.includes(x))) return 100
  if (distances.includes(r.method)) return similarity(a[0], b[0], r.method) * 100
  if (r.method === phonetic) {
    // Different spellings with a shared primary or secondary code require
    // review at the default threshold. Never match empty phonetic codes.
    return a.codes?.some((code) => b.codes?.includes(code)) ? 80 : 0
  }
  return 0
}
