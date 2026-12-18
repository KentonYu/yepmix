import { sitePages, supportEmail } from './SitePages'
import { checkoutTest, price } from './mode'
import { monthlyAllowance } from './offers'
import { tr, locale, route, languages, type Locale } from './i18n'
import { renderToString, renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { workspace } from './workspace'
import { App, icons } from './App'
import { domain, tools, toolAt, tagline, categories } from './catalog'

const out = import.meta.env.VITE_CHECKOUT === 'test' ? 'dist-test' : 'dist'
// Keep the full directory in static HTML while sharing icon paths across locales.
if (locale === 'en') {
  const symbols = Object.entries(icons).map(([slug, Icon]) => {
    const paths = renderToStaticMarkup(<Icon />).replace(/^<svg[^>]*>|<\/svg>$/g, '')
    return '<symbol id="' + slug + '" viewBox="0 0 24 24">' + paths + '</symbol>'
  })
  writeFileSync(out + '/tool-icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join('') + '</svg>')
}
// Discover render-blocking styles before the module preload queue on cold loads.
const template = readFileSync('.render/template.html', 'utf8').replace(
  /(<script type="module"[^]*?)(<link rel="stylesheet"[^>]*>)/,
  '$2\n    $1',
)
type Asset = { file: string; css?: string[]; imports?: string[] }
const manifest: Record<string, Asset> = JSON.parse(
  readFileSync(out + '/.vite/manifest.json', 'utf8'),
)
// Discover only the initial screen, its static imports and the active locale.
// Workers and user-triggered exports remain lazy.
function hints(entry?: string, job?:string) {
  const seen = new Set<string>(),
    tags = new Set<string>()
  function add(file: string, css = false) {
    if (template.includes('"/' + file + '"')) return
    tags.add(
      '<link rel="' +
        (css ? 'stylesheet' : 'modulepreload') +
        '" crossorigin href="/' +
        file +
        '">',
    )
  }
  function visit(id: string) {
    if (seen.has(id)) return
    seen.add(id)
    const asset = manifest[id]
    if (!asset) throw Error('Missing client entry ' + id)
    asset.imports?.forEach(visit)
    asset.css?.forEach((f) => add(f, true))
    add(asset.file)
  }
  if (locale !== 'en') visit('src/locales/' + locale + '.json')
  if (entry) visit(entry)
  if (job) visit('src/jobs/'+job+'.ts')
  return Array.from(tags).join('\n')
}
const pages = [
  '/',
  ...tools.map((t) => '/' + t.slug),
  '/help',
  '/privacy',
  ...Object.keys(sitePages),
]
const escape = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
for (const path of [...pages, '/404']) {
  const tool = toolAt(path)
  const view = tool && workspace(tool)
  const View = await view?.load()
  const url = domain + route(path)
  const home = path === '/'
  const page = sitePages[path as keyof typeof sitePages]
  const name =
    page?.title ||
    tool?.title ||
    (home
      ? tr('PDF, Excel, CSV & Seller Tools')
      : path === '/help'
        ? tr('Help and Pricing')
        : path === '/privacy'
          ? tr('Privacy')
          : tr('Page Not Found'))
  const title = name + ' | YepMix'
  const summary = tool ? (tool.intro.length <= 155 ? tool.intro : tool.short) : tagline
  const detail =
    tool && ['data', 'images', 'pdf'].includes(tool.category)
      ? tr('Process files locally.')
      : tr('3 free full results per month')
  const description =
    page?.description ??
    (tool || home
      ? summary.length + detail.length < 160
        ? summary + ' ' + detail
        : summary
      : path === '/privacy'
        ? tr('How YepMix processes files locally and stores your tool preferences.')
        : tr('Get help with YepMix file formats, pricing and browser requirements.'))
  const graph: object[] = [
    {
      '@type': 'Organization',
      '@id': domain + '/#company',
      name: 'YepMix',
      url: domain + '/',
      logo: domain + '/mark.svg',
      email: supportEmail,
    },
    {
      '@type': 'WebSite',
      '@id': domain + '/#website',
      url: domain + '/',
      name: 'YepMix',
      inLanguage: Object.keys(languages),
      publisher: { '@id': domain + '/#company' },
    },
    {
      '@type': home ? 'CollectionPage' : 'WebPage',
      '@id': url + '#page',
      url,
      name: title,
      description,
      inLanguage: locale,
      isPartOf: { '@id': domain + '/#website' },
      ...((home || tool) && { mainEntity: { '@id': url + (home ? '#tools' : '#app') } }),
    },
  ]
  if (home)
    graph.push({
      '@type': 'ItemList',
      '@id': url + '#tools',
      numberOfItems: tools.length,
      name: tr('YepMix tools'),
      itemListElement: tools.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: domain + route('/' + t.slug),
      })),
    })
  if (tool)
    graph.push(
      {
        '@type': 'WebApplication',
        '@id': url + '#app',
        name: tool.name,
        inLanguage: locale,
        url,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Any',
        browserRequirements: 'JavaScript enabled',
        description: tool.intro,
        offers: [
          {
            '@type': 'Offer',
            name: tr('3 free full results per month'),
            price: 0,
            priceCurrency: 'USD',
            url: domain + route('/pricing'),
            description: tr(
              'This browser shares 3 free batches across all tools. Credits reset at local midnight on the first of each month.',
            ),
          },
          ...(['single', 'day', 'month'] as const).map((plan) => ({
            '@type': 'Offer',
            name: {
              single: tr('One batch'),
              day: tr('24-hour pass'),
              month: 'Pro ' + tr('/month'),
            }[plan],
            price: price(plan).slice(1),
            priceCurrency: 'USD',
            url: domain + route('/pricing'),
            ...(plan === 'month' && {
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                price: price(plan).slice(1),
                priceCurrency: 'USD',
                billingDuration: 'P1M',
              },
            }),
          })),
        ],
        publisher: { '@id': domain + '/#company' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: tr('All tools'), item: domain + route('/') },
          { '@type': 'ListItem', position: 2, name: tool.name, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': url + '#faq',
        isPartOf: { '@id': url + '#page' },
        inLanguage: locale,
        mainEntity: tool.questions.map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
    )
  const meta =
    checkoutTest || path === '/404'
      ? '<meta name="robots" content="noindex">'
      : [
          ...Object.keys(languages).map(
            (l) =>
              '<link rel="alternate" hreflang="' +
              l +
              '" href="' +
              domain +
              route(path, l as Locale) +
              '">',
          ),
          '<link rel="alternate" hreflang="x-default" href="' + domain + path + '">',
          '<link rel="canonical" href="' + url + '">',
          '<meta name="description" content="' + escape(description) + '">',
          '<meta name="twitter:card" content="summary_large_image">',
          ...Object.entries({
            title,
            description,
            url,
            type: 'website',
            site_name: 'YepMix',
            locale: { en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', ja: 'ja_JP', zh: 'zh_CN' }[locale],
            image: domain + '/site-card.png',
            'image:alt': 'YepMix',
            'image:width': '1200',
            'image:height': '630',
          }).map(([key, val]) => '<meta property="og:' + key + '" content="' + escape(val) + '">'),
          '<script type="application/ld+json">' +
            JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll(
              '<',
              '\\u003c',
            ) +
            '</script>',
        ].join('\n')
  const html = template
    .replace('</head>', () => hints(view?.entry, tool?.batch ? tool.slug : undefined) + '\n' + meta + '</head>')
    .replace('lang="en"', 'lang="' + locale + '"')
    .replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>')
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + renderToString(<App path={path} View={View} />) + '</div>',
    )
  if (locale !== 'en') mkdirSync(out + '/' + locale, { recursive: true })
  writeFileSync(out + (home && locale === 'en' ? '/index' : route(path)) + '.html', html)
}
if (locale === 'en')
  writeFileSync(
    out + '/sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      Object.keys(languages)
        .flatMap((l) =>
          pages.map((p) => '<url><loc>' + domain + route(p, l as Locale) + '</loc></url>'),
        )
        .join('\n') +
      '\n</urlset>\n',
  )

if (locale === 'en' && !checkoutTest) {
  // Keep the optional machine-readable directory in sync with the public catalog.
  const links = Object.entries(categories).flatMap(([key, heading]) => [
    '## ' + heading,
    '',
    ...tools
      .filter((t) => t.category === key)
      .map((t) => '- [' + t.name + '](' + domain + '/' + t.slug + ') — ' + t.short),
    '',
  ])
  writeFileSync(
    out + '/llms.txt',
    [
      '# YepMix',
      '',
      '> ' + tagline,
      '',
      'Files are processed locally. No account is required. Samples, templates and individual calculations are free.',
      'Each browser gets ' +
        monthlyAllowance +
        ' free full results per month across all tools. Successful batches unlock automatically while credits remain. Repeat the same batch within 24 hours at no extra cost. Additional access costs ' +
        price() +
        ' per batch, ' +
        price('day') +
        ' for 24 hours or ' +
        price('month') +
        ' per month (USD).',
      '',
      ...links,
      '## Policies and help',
      '',
      ...['Pricing', 'Privacy', 'Terms', 'Refunds', 'Help', 'Contact'].map(
        (name) => '- [' + name + '](' + domain + '/' + name.toLowerCase() + ')',
      ),
      '',
      '## Languages',
      '',
      ...Object.entries(languages).map(
        ([code, name]) => '- [' + name + '](' + domain + route('/', code as Locale) + ')',
      ),
      '',
    ].join('\n'),
  )
}
