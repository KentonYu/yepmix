import { restore } from './pro.ts'
import { collect } from './usage.ts'
import { isTool, toolSlugs, isLegacy } from '../src/offers.ts'
import { deliver, order, dayOrder, monthlyOrder, type Env, type EventBody } from './orders.ts'

const returnCopy = {
  zh: [
    '返回 CSV 标签页',
    'YepMix 与 Creem 核实付款后即可下载 ZIP。你可以关闭此标签页。',
    '如果原标签页已关闭，请在此浏览器重新选择相同的 CSV 文件、分隔符和列来恢复订单。',
    '重新打开按列拆分 CSV',
  ],
  en: [
    'Return to your CSV tab',
    'YepMix checks payment with Creem before unlocking your ZIP. You can close this tab.',
    'Closed the original tab? Choose the same CSV, delimiter and column in this browser to recover your order.',
    'Reopen Split CSV by Column',
  ],
  de: [
    'Zurück zum CSV-Tab',
    'YepMix bestätigt die Zahlung bei Creem und gibt dann die ZIP-Datei frei. Sie können diesen Tab schließen.',
    'Tab geschlossen? Wählen Sie in diesem Browser dieselbe CSV, dasselbe Trennzeichen und dieselbe Spalte, um den Auftrag wiederherzustellen.',
    'CSV-Tool wieder öffnen',
  ],
  fr: [
    'Retournez à l’onglet CSV',
    'YepMix vérifie le paiement auprès de Creem avant de débloquer le ZIP. Vous pouvez fermer cet onglet.',
    'Onglet fermé ? Dans ce navigateur, sélectionnez le même fichier CSV, le même séparateur et la même colonne pour retrouver votre commande.',
    'Rouvrir l’outil CSV',
  ],
  es: [
    'Vuelve a la pestaña del CSV',
    'YepMix verifica el pago con Creem antes de desbloquear el ZIP. Puedes cerrar esta pestaña.',
    '¿Cerraste la pestaña original? Elige el mismo CSV, delimitador y columna en este navegador para recuperar tu pedido.',
    'Volver a dividir el CSV',
  ],
  ja: [
    'CSVのタブに戻ってください',
    'YepMixがCreemでの支払いを確認すると、ZIPをダウンロードできます。このタブは閉じてください。',
    '元のタブを閉じた場合は、このブラウザで同じCSV、区切り文字、列を選ぶと注文を復元できます。',
    'CSV分割ツールを開く',
  ],
}
const genericReturn = {
  zh: [
    '返回工具',
    'YepMix 与 Creem 核实付款后，完整结果会自动解锁。',
    '在此浏览器使用相同文件和设置即可恢复购买。',
    '重新打开工具',
  ],
  en: [
    'Return to your tool',
    'Your full result unlocks once YepMix verifies your payment with Creem.',
    'To recover a purchase, reopen the same files with the same settings in this browser.',
    'Reopen tool',
  ],
  de: [
    'Zurück zum Tool',
    'Nach der Zahlungsbestätigung durch Creem schaltet YepMix das vollständige Ergebnis frei.',
    'Öffnen Sie dieselben Dateien mit denselben Einstellungen in diesem Browser.',
    'Tool öffnen',
  ],
  fr: [
    'Revenez à votre outil',
    'YepMix débloque le résultat complet dès que Creem confirme le paiement.',
    'Rouvrez les mêmes fichiers avec les mêmes réglages dans ce navigateur.',
    'Rouvrir l’outil',
  ],
  es: [
    'Vuelve a la herramienta',
    'YepMix desbloquea el resultado completo cuando Creem confirma el pago.',
    'Abre los mismos archivos con los mismos ajustes en este navegador.',
    'Abrir herramienta',
  ],
  ja: [
    'ツールに戻る',
    'Creem で支払いを確認すると全結果が自動的に利用可能になります。',
    'このブラウザで同じファイルと設定を選択すると購入を復元できます。',
    'ツールを開く',
  ],
}
const dayReturn = {
  zh: ['付款确认后，此浏览器即可畅用全部工具 24 小时，不自动续费。', '全部工具'],
  en: [
    'After confirmation, all tools are unlocked for 24 hours in this browser. No automatic renewal.',
    'All tools',
  ],
  de: [
    'Nach Bestätigung sind alle Tools in diesem Browser 24 Stunden lang freigeschaltet. Keine automatische Verlängerung.',
    'Alle Tools',
  ],
  fr: [
    'Après confirmation, tous les outils sont accessibles pendant 24 h dans ce navigateur. Aucun renouvellement automatique.',
    'Tous les outils',
  ],
  es: [
    'Tras la confirmación, tendrás acceso a todas las herramientas durante 24 horas en este navegador. Sin renovación automática.',
    'Todas las herramientas',
  ],
  ja: [
    '支払い確認後、このブラウザですべてのツールを24時間利用できます。自動更新はありません。',
    'すべてのツール',
  ],
}
const proReturn = {
  zh: '付款确认后，Pro 每月自动续费，直至取消。使用购买邮箱登录 Creem 可管理账单或查找恢复密钥。',
  en: 'After confirmation, Pro renews monthly until canceled. Sign in to Creem with your purchase email to manage billing or find your recovery key.',
  de: 'Nach Bestätigung verlängert sich Pro monatlich bis zur Kündigung. Melden Sie sich mit Ihrer Kauf-E-Mail bei Creem an, um das Abo zu verwalten oder Ihren Lizenzschlüssel abzurufen.',
  fr: 'Après confirmation, Pro est renouvelé chaque mois jusqu’à résiliation. Connectez-vous à Creem avec votre e-mail d’achat pour gérer votre abonnement ou retrouver votre clé.',
  es: 'Tras la confirmación, Pro se renueva cada mes hasta que lo canceles. Entra en Creem con el correo de compra para gestionar la suscripción o recuperar la clave.',
  ja: '確認後、Pro は解約するまで毎月自動更新されます。購入時のメールアドレスで Creem にログインし、契約の管理やライセンスキーの確認ができます。',
}
function language(value: string | null) {
  return value && Object.hasOwn(returnCopy, value) ? (value as keyof typeof returnCopy) : 'en'
}
const prefix = (lang: string) => (lang === 'en' ? '' : '/' + lang)

const encoder = new TextEncoder()
const json = (content: object, status = 200) => Response.json(content, { status })
const fail = (status: number) => json({ error: 'Request could not be completed.' }, status)
const day = 86400
const cookieName = '__Host-ym'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

async function key(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}
function hex(data: ArrayBuffer) {
  return Array.from(new Uint8Array(data), (v) => v.toString(16).padStart(2, '0')).join('')
}
async function verify(secret: string, data: Uint8Array<ArrayBuffer>, signature: string) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false
  const bytes = Uint8Array.from(signature.match(/../g)!, (v) => parseInt(v, 16))
  return crypto.subtle.verify('HMAC', await key(secret), bytes, data)
}
async function session(req: Request, env: Env) {
  const value = req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
  if (!value) return
  const [owner, until, sig] = value.split('.')
  if (
    uuid.test(owner) &&
    Number(until) > Date.now() &&
    (await verify(env.SESSION_SECRET, encoder.encode(owner + '.' + until), sig))
  )
    return owner
}
async function sessionCookie(env: Env, owner?: string) {
  const value = (owner || crypto.randomUUID()) + '.' + (Date.now() + day * 7000)
  const mac = hex(
    await crypto.subtle.sign('HMAC', await key(env.SESSION_SECRET), encoder.encode(value)),
  )
  return (
    cookieName +
    '=' +
    value +
    '.' +
    mac +
    '; Max-Age=' +
    7 * day +
    '; Path=/; HttpOnly; SameSite=Lax; Secure'
  )
}
async function enter(env: Env, owner?: string) {
  return new Response(null, {
    status: 303,
    headers: { location: '/split-csv-by-column', 'Set-Cookie': await sessionCookie(env, owner) },
  })
}
// Only issue a new session on a validated same-origin status request.
// Starting checkout requires a browser that sent the signed cookie back.
async function bootstrap(env: Env, plan: string) {
  const response = json({ state: 'new', plan })
  response.headers.set('Set-Cookie', await sessionCookie(env))
  return response
}
async function read(req: Request, limit: number) {
  if (Number(req.headers.get('content-length')) > limit) return
  const data = new Uint8Array(await req.arrayBuffer())
  if (data.length <= limit) return data
}
async function route(req: Request, env: Env) {
  const { pathname, origin } = new URL(req.url)
  const test = env.CREEM_MODE === 'test'
  if (pathname === '/api/usage') return collect(req, env)
  if (
    !env.SESSION_SECRET ||
    !env.CREEM_WEBHOOK_SECRET ||
    !env.CREEM_SINGLE_CSV ||
    !env.CREEM_API_KEY?.startsWith('creem_') ||
    env.CREEM_API_KEY.startsWith('creem_test_') !== test ||
    (!test && env.CREEM_MODE !== 'prod')
  )
    return fail(503)
  if (pathname === '/api/payments/webhook' && req.method === 'POST') {
    const sig = req.headers.get('creem-signature') || ''
    if (!sig) return fail(401)
    const bytes = await read(req, 262144)
    if (!bytes || !(await verify(env.CREEM_WEBHOOK_SECRET, bytes, sig))) return fail(401)
    const event = JSON.parse(new TextDecoder().decode(bytes)) as EventBody
    return (await deliver(env, event)) ? json({ received: true }) : fail(400)
  }
  const owner = await session(req, env)
  if (req.method === 'GET' && test && env.TEST_INVITE && pathname === '/try/' + env.TEST_INVITE)
    return enter(env, owner)
  if (pathname === '/robots.txt' && test) return new Response('User-agent: *\nDisallow: /\n')
  const returned = /^\/(?:(de|es|fr|ja|zh)\/)?checkout\/return(?:\/([a-z]+))?$/.exec(pathname)
  if (req.method === 'GET' && returned) {
    if (returned[2] && !isTool(returned[2]) && !['day', 'month'].includes(returned[2]))
      return fail(404)
    const lang = language(returned[1])
    const tool = isTool(returned[2]) ? returned[2] : 'csv'
    const monthly = returned[2] === 'month'
    const pass = returned[2] === 'day' || monthly
    const [defaultTitle, confirm, ...details] =
      !pass && tool === 'csv' ? returnCopy[lang] : genericReturn[lang]
    const passLabel = {
      en: '24-hour pass',
      de: '24-Stunden-Pass',
      fr: 'Pass 24 h',
      es: 'Pase de 24 horas',
      ja: '24時間パス',
      zh: '24 小时通行证',
    }[lang]
    const title = monthly ? 'YepMix Pro' : pass ? passLabel : defaultTitle
    const [recover, back] = monthly
      ? [proReturn[lang], 'YepMix Pro']
      : pass
        ? dayReturn[lang]
        : details
    const target = monthly
      ? prefix(lang) + '/help#pro'
      : pass
        ? prefix(lang) || '/'
        : prefix(lang) + '/' + toolSlugs[tool]
    // Never authorize a download based on a redirect. The original tab polls the API.
    return new Response(
      `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="icon" href="/mark.svg"><title>${title} | YepMix</title><link rel="stylesheet" href="/return.css">
    <main><img src="/mark.svg" alt="" width="40"><b>YepMix</b>
    <h1>${title}</h1><p>${confirm}</p><p>${recover}</p>
    <a href="${target}">${back}</a>${pass && !monthly ? '<p><a href="' + prefix(lang) + '/pricing#day-pass">' + passLabel + '</a></p>' : ''}</main></html>`,
      {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy':
            "default-src 'none'; style-src 'self'; img-src 'self'; frame-ancestors 'none'",
        },
      },
    )
  }
  if (!owner && test) return fail(403)
  if (pathname.startsWith('/api/')) {
    if (
      req.method !== 'POST' ||
      req.headers.get('origin') !== origin ||
      req.headers.get('content-type')?.split(';')[0] !== 'application/json'
    )
      return fail(403)
    const dayPass = pathname === '/api/payments/day'
    if (dayPass || (pathname === '/api/payments/pro' && env.CREEM_MONTH_PRODUCT_ID)) {
      const raw = await read(req, 512)
      if (!raw) return fail(400)
      let input
      try {
        input = JSON.parse(new TextDecoder().decode(raw))
      } catch {
        return fail(400)
      }
      if (dayPass) {
        if (!['status', 'start'].includes(input?.action) || Object.keys(input).length !== 1)
          return fail(400)
        if (!owner) return input.action === 'status' ? bootstrap(env, 'day') : fail(403)
        const pass = await dayOrder(
          env,
          owner,
          input.action === 'start',
          origin + prefix(language(req.headers.get('X-YepMix-Language'))),
        )
        const response = json(pass)
        if (pass.state !== 'new')
          response.headers.set('Set-Cookie', await sessionCookie(env, owner))
        return response
      }
      if (!owner) return input?.action === 'status' ? bootstrap(env, 'month') : fail(403)
      if (input?.action === 'restore') {
        if (!(await restore(env, owner, input.email, input.license))) return fail(403)
      } else if (input?.action === 'logout') {
        await env.DB.prepare('DELETE FROM pro_devices WHERE owner=?').bind(owner).run()
      } else if (input?.action !== 'status' && input?.action !== 'start') return fail(400)
      const member = await monthlyOrder(
        env,
        owner,
        input.action === 'start',
        origin + prefix(language(req.headers.get('X-YepMix-Language'))),
      )
      const response = json(member)
      if (member.state !== 'new')
        response.headers.set('Set-Cookie', await sessionCookie(env, owner))
      return response
    }
    if (!['/api/payments/start', '/api/payments/status', '/api/payments/access'].includes(pathname))
      return fail(404)
    const data = await read(req, 128)
    if (!data) return fail(400)
    let body
    try {
      body = JSON.parse(new TextDecoder().decode(data))
    } catch {
      return fail(400)
    }
    const plan = body?.plan === undefined ? 'single' : body.plan
    const tool = body?.tool === undefined ? 'csv' : body.tool
    if (
      (plan !== 'single' && plan !== 'day' && plan !== 'month') ||
      !isTool(tool) ||
      (test && !isLegacy(tool)) ||
      typeof body?.batch !== 'string' ||
      !uuid.test(body.batch) ||
      Object.keys(body).some((k) => k !== 'batch' && k !== 'tool' && k !== 'plan')
    )
      return fail(400)
    const start = pathname.endsWith('/start')
    // Looking up pre-existing access for a free export must not establish a checkout session.
    if (!owner && pathname.endsWith('/access')) return json({ state: 'new', plan })
    if (!owner) return start ? fail(403) : bootstrap(env, plan)
    const result = await order(
      env,
      owner,
      body.batch,
      start,
      origin + prefix(language(req.headers.get('X-YepMix-Language'))),
      tool,
      plan,
    )
    const response = json(result)
    // Keep active Pro devices signed in while the member is using the tools.
    if (start || (result.plan === 'month' && result.state === 'paid'))
      response.headers.set('Set-Cookie', await sessionCookie(env, owner))
    return response
  }
  return env.ASSETS.fetch(req)
}
export default {
  async fetch(req: Request, env: Env) {
    let response
    try {
      response = await route(req, env)
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      response = json(
        {
          error: /^(provider-[0-9]+|checkout|payment|url|parse|persist|connect|missing)$/.test(msg)
            ? msg
            : 'unavailable',
        },
        503,
      )
    }
    const r = new Response(response.body, response)
    r.headers.set('Referrer-Policy', 'no-referrer')
    r.headers.set('X-Content-Type-Options', 'nosniff')
    if (env.CREEM_MODE === 'test' || new URL(req.url).pathname.includes('/checkout/return'))
      r.headers.set('X-Robots-Tag', 'noindex, nofollow')
    r.headers.set('Cache-Control', 'private, no-store, no-transform')
    return r
  },
}
