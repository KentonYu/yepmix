import { renderToString } from 'react-dom/server'
import { readFileSync, writeFileSync } from 'node:fs'
import { App } from './App'
import { domain, tools, toolAt, tagline } from './catalog'

const out = import.meta.env.VITE_CHECKOUT === 'test' ? 'dist-test' : 'dist'
const template = readFileSync(out+'/index.html', 'utf8')
const pages = ['/', ...tools.map((t) => '/' + t.slug), '/help', '/privacy']
const escape = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
for (const path of [...pages, '/404']) {
  const tool = toolAt(path)
  const url = domain + path
  const home = path === '/'
  const name =
    tool?.title ||
    (home
      ? 'Free Spreadsheet, Pricing, E-commerce and Finance Tools'
      : path === '/help'
        ? 'Help and Pricing'
        : path === '/privacy'
          ? 'Privacy'
          : 'Page Not Found')
  const title = name + ' | YepMix'
  const description = tool
    ? tool.intro + (tool.category === 'data' ? ' Process files locally.' : ' Free, no sign-up.')
    : home
      ? tagline +
        ' Compare Excel files, split CSVs, create SKUs and estimate fees, profit and sales tax locally.'
      : path === '/privacy'
        ? 'How YepMix processes files locally and stores your tool preferences.'
        : 'Get help with YepMix file formats, pricing and browser requirements.'
  const graph: object[] = [
    {
      '@type': 'Organization',
      '@id': domain + '/#company',
      name: 'YepMix',
      url: domain + '/',
      logo: domain + '/mark.svg',
    },
    {
      '@type': 'WebSite',
      '@id': domain + '/#website',
      url: domain + '/',
      name: 'YepMix',
      inLanguage: 'en',
      publisher: { '@id': domain + '/#company' },
    },
  ]
  if (home)
    graph.push({
      '@type': 'ItemList',
      name: 'YepMix tools',
      itemListElement: tools.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: t.name,
        url: domain + '/' + t.slug,
      })),
    })
  if (tool)
    graph.push(
      {
        '@type': 'WebApplication',
        name: tool.name,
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
            tool.slug === 'split-csv-by-column' ? 'Free ZIP for up to 3 groups' : 'Free to use',
        },
        publisher: { '@id': domain + '/#company' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'All tools', item: domain + '/' },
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
    .replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>\n' + meta)
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + renderToString(<App path={path} />) + '</div>',
    )
  writeFileSync(out + (home ? '/index' : path) + '.html', html)
}
writeFileSync(
  out+'/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((p) => '<url><loc>' + domain + p + '</loc></url>').join('\n') +
    '\n</urlset>\n',
)

if(out==='dist-test'){
  const headers=readFileSync(out+'/_headers','utf8')
  writeFileSync(out+'/_headers',headers.replace("connect-src 'none'", "connect-src 'self'"))
}
