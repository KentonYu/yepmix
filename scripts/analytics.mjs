// Owner-only reporting. No public endpoint and no credentials in generated reports.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { toolSlugs } from '../src/offers.ts'
import { pages, stages } from '../src/usageEvents.ts'
const account = process.env.CLOUDFLARE_ACCOUNT_ID
const token = process.env.YEPMIX_ANALYTICS_TOKEN || process.env.CLOUDFLARE_API_TOKEN
const days = Number(process.argv[2] || 7)
if (!/^\w{32}$/.test(account || '') || !token)
  throw Error('Set CLOUDFLARE_ACCOUNT_ID and YEPMIX_ANALYTICS_TOKEN (Account Analytics Read).')
if (!Number.isInteger(days) || days < 1 || days > 90)
  throw Error('Choose a number of days between 1 and 90.')
const sql = `SELECT blob1 AS stage, blob2 AS page, blob3 AS lang, blob4 AS screen, blob5 AS plan, SUM(_sample_interval) AS total
FROM yepmix_usage WHERE timestamp >= NOW() - INTERVAL '${days}' DAY
GROUP BY blob1, blob2, blob3, blob4, blob5 FORMAT JSON`
const response = await fetch(
  'https://api.cloudflare.com/client/v4/accounts/' + account + '/analytics_engine/sql',
  {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    body: sql,
    signal: AbortSignal.timeout(30000),
  },
)
if (!response.ok)
  throw Error(
    'Analytics Engine SQL returned ' +
      response.status +
      '. Check Account Analytics Read and that yepmix_usage has received its first event.',
  )
const { data } = await response.json()
const names = {
  view: '访问',
  search: '搜索',
  tool_start: '使用',
  calculation: '单项计算',
  process_error: '工具报错',
  result_ready: '生成结果',
  free_unlock: '免费解锁',
  repeat: '重复处理',
  paid_access: '已有权益',
  paywall: '额度用尽',
  unlock_click: '点击解锁',
  checkout: '发起结算',
  checkout_error: '结算异常',
  access_error: '权限异常',
  download: '下载',
  purchase: '确认购买',
}
const counts = {}
for (const { stage, page, lang, screen, plan, total } of data) {
  if (
    ![...stages, 'purchase'].includes(stage) ||
    ![...pages, ...Object.values(toolSlugs), 'all'].includes(page) ||
    !['en', 'zh', 'de', 'fr', 'ja', 'es', ''].includes(lang) ||
    !['small', 'large', ''].includes(screen) ||
    !['single', 'day', 'month', ''].includes(plan) ||
    !Number.isFinite(Number(total))
  )
    throw Error('Unexpected analytics dimension')
  for (const group of ['total', page, lang, screen, plan].filter(Boolean)) {
    const row = (counts[group] ??= {})
    row[stage] = (row[stage] || 0) + Number(total)
  }
}
const rows = (groups, keys) =>
  groups.map((g) =>
    Object.fromEntries([['范围', g], ...keys.map((k) => [names[k], counts[g]?.[k] || 0])]),
  )
const summary = [
  'view',
  'tool_start',
  'calculation',
  'result_ready',
  'process_error',
  'free_unlock',
  'paywall',
  'unlock_click',
  'checkout',
  'download',
  'purchase',
]
const tools = Object.values(toolSlugs)
  .filter((p) => counts[p])
  .sort(
    (a, b) =>
      (counts[b].tool_start || 0) - (counts[a].tool_start || 0) ||
      (counts[b].view || 0) - (counts[a].view || 0),
  )
const sections = [
  ['全站事件', Object.keys(names).map((k) => ({ 事件: names[k], 计数: counts.total?.[k] || 0 }))],
  [
    '按套餐',
    ['single', 'day', 'month'].map(
      (plan) => rows([plan], ['checkout', 'checkout_error', 'paid_access', 'purchase'])[0],
    ),
  ],
  ['工具', rows(tools, summary)],
  ['其他页面', rows(pages, ['view', 'search', 'checkout'])],
  [
    '语言和屏幕',
    rows(['en', 'zh', 'de', 'es', 'fr', 'ja', 'small', 'large'], summary.slice(0, -1)),
  ],
]
const title =
  'YepMix · 近 ' +
  days +
  ' 天 · ' +
  new Date().toISOString().slice(0, 16).replace('T', ' ') +
  ' UTC'
console.log(title)
let html =
  '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
  title +
  '</title><style>body{font:15px system-ui;color:#192632;margin:3% auto;width:93%;max-width:1350px}h1{font-size:22px}h2{font-size:18px;margin:28px 0 8px}div{overflow:auto}table{border-collapse:collapse;min-width:320px;width:100%;text-align:right;font-variant-numeric:tabular-nums}td,th{padding:8px;white-space:nowrap;border-bottom:1px solid #e2e8ed}th{background:#eef6ff;color:#185491}td:first-child,th:first-child{text-align:left}tr:hover{background:#f5f9fc}p{color:#536274}</style><h1>' +
  title +
  '</h1><p>同一页面每种操作只计一次。确认购买来自服务端，日卡和月订阅仅按套餐汇总。统计可能抽样，不代表独立用户或净收入。</p>'
for (const [name, table] of sections) {
  console.log(name)
  console.table(table.slice(0, 15))
  html += '<h2>' + name + '</h2><div>'
  if (!table.length) {
    html += '暂无数据</div>'
    continue
  }
  html +=
    '<table><tr>' +
    Object.keys(table[0])
      .map((k) => '<th>' + k + '</th>')
      .join('') +
    '</tr>'
  for (const row of table)
    html +=
      '<tr>' +
      Object.values(row)
        .map((v) => '<td>' + v + '</td>')
        .join('') +
      '</tr>'
  html += '</table></div>'
}
mkdirSync('reports', { recursive: true, mode: 0o700 })
const path = resolve('reports/usage-' + days + 'd.html')
writeFileSync(path, html + '</html>', { mode: 0o600 })
console.log(path)
