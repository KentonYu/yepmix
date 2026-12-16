import { deliver, order, type Env, type EventBody } from './orders.ts'

const returnCopy = {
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
async function enter(env: Env, owner?: string) {
  const value = (owner || crypto.randomUUID()) + '.' + (Date.now() + day * 7000)
  const mac = hex(
    await crypto.subtle.sign('HMAC', await key(env.SESSION_SECRET), encoder.encode(value)),
  )
  return new Response(null, {
    status: 303,
    headers: {
      location: '/split-csv-by-column',
      'Set-Cookie':
        cookieName +
        '=' +
        value +
        '.' +
        mac +
        '; Max-Age=' +
        7 * day +
        '; Path=/; HttpOnly; SameSite=Lax; Secure',
    },
  })
}
async function read(req: Request, limit: number) {
  if (Number(req.headers.get('content-length')) > limit) return
  const data = new Uint8Array(await req.arrayBuffer())
  if (data.length <= limit) return data
}
async function route(req: Request, env: Env) {
  const { pathname, origin } = new URL(req.url)
  const test = env.CREEM_MODE === 'test'
  if (
    !env.SESSION_SECRET ||
    !env.CREEM_WEBHOOK_SECRET ||
    !env.CREEM_PRODUCT_ID ||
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
  const returned = /^\/(?:(de|es|fr|ja)\/)?checkout\/return$/.exec(pathname)
  if (req.method === 'GET' && returned) {
    const lang = language(returned[1])
    const [title, confirm, recover, back] = returnCopy[lang]
    // Never authorize a download based on a redirect. The original tab polls the API.
    return new Response(
      `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="icon" href="/mark.svg"><title>${title} | YepMix</title><link rel="stylesheet" href="/return.css">
    <main><img src="/mark.svg" alt="" width="40"><b>YepMix</b>
    <h1>${title}</h1><p>${confirm}</p><p>${recover}</p>
    <a href="${prefix(lang)}/split-csv-by-column">${back}</a></main></html>`,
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
      !owner ||
      req.method !== 'POST' ||
      req.headers.get('origin') !== origin ||
      req.headers.get('content-type')?.split(';')[0] !== 'application/json'
    )
      return fail(403)
    if (!['/api/payments/start', '/api/payments/status'].includes(pathname)) return fail(404)
    const data = await read(req, 128)
    if (!data) return fail(400)
    let body
    try {
      body = JSON.parse(new TextDecoder().decode(data))
    } catch {
      return fail(400)
    }
    if (!uuid.test(body?.batch) || Object.keys(body).length !== 1) return fail(400)
    return json(
      await order(
        env,
        owner,
        body.batch,
        pathname.endsWith('/start'),
        origin + prefix(language(req.headers.get('X-YepMix-Language'))),
      ),
    )
  }
  if (!test && !owner && pathname === '/split-csv-by-column' && req.method === 'GET')
    return enter(env)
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
    if (env.CREEM_MODE === 'test' || new URL(req.url).pathname.endsWith('/checkout/return'))
      r.headers.set('X-Robots-Tag', 'noindex, nofollow')
    r.headers.set('Cache-Control', 'private, no-store, no-transform')
    return r
  },
}
