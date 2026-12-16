import { sitePages, supportEmail } from './SitePages'
import { batchPricing } from './paymentCopy'
import { tr, locale, route, languages, type Locale } from './i18n'
import { renderToString } from 'react-dom/server'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { App } from './App'
import { domain, tools, toolAt, tagline } from './catalog'

const out = import.meta.env.VITE_CHECKOUT === 'test' ? 'dist-test' : 'dist'
const template = readFileSync('.render/template.html', 'utf8')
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
  const url = domain + route(path)
  const home = path === '/'
  const page = sitePages[path as keyof typeof sitePages]
  const name =
    page?.title ||
    tool?.title ||
    (home
      ? tr('Free Spreadsheet, Pricing, E-commerce and Finance Tools')
      : path === '/help'
        ? tr('Help and Pricing')
        : path === '/privacy'
          ? tr('Privacy')
          : tr('Page Not Found'))
  const title = name + ' | YepMix'
  const description =
    page?.description ??
    (tool
      ? tool.intro +
        (tool.category === 'data'
          ? ' ' + tr('Process files locally.')
          : ' ' + tr('Free, no sign-up.'))
      : home
        ? tagline +
          ' ' +
          tr(
            'Compare Excel files, split CSVs, create SKUs and estimate fees, profit and sales tax locally.',
          )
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
      inLanguage: locale,
      publisher: { '@id': domain + '/#company' },
    },
  ]
  if (home)
    graph.push({
      '@type': 'ItemList',
      name: tr('YepMix tools'),
      itemListElement: tools.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: t.name,
        url: domain + route('/' + t.slug),
      })),
    })
  if (tool)
    graph.push(
      {
        '@type': 'WebApplication',
        name: tool.name,
        inLanguage: locale,
        url,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Any',
        browserRequirements: 'JavaScript enabled',
        description: tool.intro,
        offers: {
          '@type': 'Offer',
          price: 0,
          priceCurrency: 'USD',
          description:
            batchPricing(tool.slug) ||
            (tool.slug === 'split-csv-by-column'
              ? tr('Free ZIP for up to 3 groups')
              : tr('Free to use')),
        },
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
        mainEntity: tool.questions.map(([q, a]) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
    )
  const meta =
    path === '/404'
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
          ...Object.entries({ title, description, url, type: 'website', site_name: 'YepMix' }).map(
            ([key, val]) => '<meta property="og:' + key + '" content="' + escape(val) + '">',
          ),
          '<script type="application/ld+json">' +
            JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll(
              '<',
              '\\u003c',
            ) +
            '</script>',
        ].join('\n')
  const html = template
    .replace('lang="en"', 'lang="' + locale + '"')
    .replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>\n' + meta)
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + renderToString(<App path={path} />) + '</div>',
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

if (out === 'dist-test') {
  const headers = readFileSync(out + '/_headers', 'utf8')
  writeFileSync(out + '/_headers', headers.replace("connect-src 'none'", "connect-src 'self'"))
}
