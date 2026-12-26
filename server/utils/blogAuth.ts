import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { clientIp, createLoginLimiter, limitKey, proxyRules, type ProxyRules } from '../lib/loginLimit'
import { useBlogConfig } from './blogConfig'

export const BLOG_SESSION_COOKIE = 'blog_admin_session'

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function safeEqual(a: string, b: string) {
  // Confronto a tempo costante anche con lunghezze diverse.
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

function createToken(secret: string, maxAgeSec: number) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + maxAgeSec * 1000 })).toString('base64url')
  return `${payload}.${sign(payload, secret)}`
}

function verifyToken(token: string | undefined, secret: string): boolean {
  if (!token) return false
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return false
  if (!safeEqual(signature, sign(payload, secret))) return false
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'))
    return typeof data.exp === 'number' && data.exp > Date.now()
  } catch {
    return false
  }
}

export function checkBlogAdminPassword(input: unknown): boolean {
  const { adminPassword } = useBlogConfig()
  if (!adminPassword || typeof input !== 'string' || !input) return false
  return safeEqual(input, adminPassword)
}

export function isBlogAdmin(event: H3Event): boolean {
  const { sessionSecret } = useBlogConfig()
  return verifyToken(getCookie(event, BLOG_SESSION_COOKIE), sessionSecret)
}

/** Da chiamare all'inizio di ogni route admin: lancia 401 se non autenticati. */
export function requireBlogAdmin(event: H3Event) {
  if (!isBlogAdmin(event)) {
    throw createError({ statusCode: 401, message: 'Non autenticato' })
  }
}

export function startBlogAdminSession(event: H3Event) {
  const { sessionSecret, sessionMaxAge } = useBlogConfig()
  setCookie(event, BLOG_SESSION_COOKIE, createToken(sessionSecret, sessionMaxAge), {
    httpOnly: true,
    sameSite: 'strict',
    // "secure" solo se la richiesta arriva in https (anche dietro un proxy):
    // con un valore fisso il login non funzionerebbe in http locale.
    secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https',
    path: '/',
    maxAge: sessionMaxAge,
  })
}

export function endBlogAdminSession(event: H3Event) {
  deleteCookie(event, BLOG_SESSION_COOKIE, { path: '/' })
}

// ---- Limite dei tentativi di login (in memoria) ---------------------------
//
// Al massimo 10 tentativi ogni 15 minuti per indirizzo (per l'IPv6 la rete /64), e 50 da tutti gli indirizzi
// insieme. Superati i 50, l'accesso resta chiuso fino alla fine dei 15 minuti, tranne che dagli indirizzi da cui
// l'admin è entrato negli ultimi 30 giorni. Il limite complessivo ferma anche chi ha a disposizione tanti indirizzi,
// e tiene anche quando il proxy davanti al sito non aggiunge X-Forwarded-For. Come si ricava l'IP è spiegato in
// server/lib/loginLimit.ts.

const loginLimiter = createLoginLimiter({
  onTotalLimit: until => console.warn(
    `[nuxt-blog-layer] Login admin: troppi tentativi falliti da più indirizzi. Accesso sospeso fino a `
    + `${new Date(until).toISOString()}, tranne che dagli indirizzi da cui l'admin è entrato di recente.`,
  ),
})

let loginProxyRules: ProxyRules | undefined

/** L'IP reale di chi prova ad accedere (per l'IPv6 la rete /64); "unknown" se non si può stabilire, es. con nuxi dev. */
function loginKey(event: H3Event) {
  loginProxyRules ??= proxyRules(useBlogConfig().proxies)
  const ip = clientIp(
    loginProxyRules,
    event.node.req.socket?.remoteAddress,
    getRequestHeader(event, 'x-forwarded-for'),
    getRequestHeader(event, 'cf-connecting-ip'),
  )
  return ip ? limitKey(ip) : 'unknown'
}

/**
 * Va chiamata prima di leggere la password. Conta subito il tentativo, così il limite vale anche per le richieste
 * che arrivano tutte insieme, e lancia 429 se ce ne sono stati troppi. Con la password giusta si chiama
 * `succeeded()`, che toglie il tentativo dal conto.
 */
export function countBlogLoginAttempt(event: H3Event) {
  const key = loginKey(event)
  const result = loginLimiter.attempt(key)
  if (!result.allowed) {
    const minutes = Math.max(1, Math.ceil(result.retryAfterMs / 60000))
    setResponseHeader(event, 'Retry-After', Math.ceil(result.retryAfterMs / 1000))
    throw createError({
      statusCode: 429,
      message: `Troppi tentativi di accesso. Riprova tra ${minutes} ${minutes === 1 ? 'minuto' : 'minuti'}.`,
    })
  }
  return { succeeded: () => loginLimiter.succeeded(key) }
}
