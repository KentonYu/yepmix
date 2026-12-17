export const languages = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  ja: '日本語',
  zh: '简体中文',
}
export type Locale = keyof typeof languages
const segment = typeof window === 'undefined' ? process.argv[2] : location.pathname.split('/')[1]
export const locale: Locale = Object.hasOwn(languages, segment) ? (segment as Locale) : 'en'

type CatalogEntry = { name: string; short: string; how: string; example: string }
type Translation = { messages: Record<string, string>; tools: Record<string, CatalogEntry> }
const strings: Translation | undefined =
  locale === 'en' ? undefined : (await import(`./locales/${locale}.json`)).default
export const tr = (key: string) => strings?.messages[key] ?? key
export const translated = (slug: string) => strings?.tools[slug]

export function route(path: string, language: Locale = locale) {
  if (language === 'en') return path
  return '/' + language + (path === '/' ? '' : path.startsWith('/#') ? path.slice(1) : path)
}
export const pagePath = (url: string) =>
  locale === 'en' ? url : url.slice(locale.length + 1) || '/'

export function errorText(message: string) {
  if (locale === 'en') return message
  const m = /^Record (\d+)\. (.+)$/.exec(message)
  if (m) return tr('Record') + ' ' + m[1] + '. ' + tr(m[2])
  if (message.includes('sheet has a blank or repeated key'))
    return tr('Use a unique ID without empty values.')
  if (message.endsWith(' cannot exceed 100%.'))
    return tr(message.slice(0, -' cannot exceed 100%.'.length)) + ' ' + tr('cannot exceed 100%.')
  if (message.startsWith('Enter a non-negative number for ')) {
    const label = message.split(' for ')[1].split(' (up to')[0]
    const field = Object.keys(strings!.messages).find((k) => k.toLowerCase() === label)
    return (
      tr('Enter a non-negative number for') +
      ' ' +
      tr(field ?? label) +
      ' ' +
      tr('(up to 10 digits and 6 decimal places).')
    )
  }
  return tr(message)
}

// Keep calculations decimal and make grouping and decimal marks explicit at the UI boundary.
export function parseAmount(input: string) {
  if (!['de', 'es', 'fr'].includes(locale)) return input
  const raw = input.trim()
  if (locale === 'fr' && /^\d{1,3}([ \u202f\u00a0]\d{3})+(,\d+)?$/.test(raw))
    return raw.replace(/[ \u202f\u00a0]/g, '').replace(',', '.')
  if (locale !== 'fr' && /^\d{1,3}(\.\d{3})+,\d+$/.test(raw))
    return raw.replaceAll('.', '').replace(',', '.')
  if (raw.includes(',') && (raw.includes('.') || raw.split(',').length > 2)) return 'invalid'
  return raw.replace(',', '.')
}
export function showAmount(input: string) {
  const value = tr(input)
  return ['de', 'es', 'fr'].includes(locale) ? value.replace(/(\d)\.(\d)/, '$1,$2') : value
}
