import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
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

// ---- Limite tentativi di login (in memoria, per IP) ----------------------

const MAX_ATTEMPTS = 10
const WINDOW_MS = 15 * 60 * 1000
const attempts = new Map<string, { count: number; resetAt: number }>()

function clientKey(event: H3Event) {
  return getRequestIP(event, { xForwardedFor: true }) || 'unknown'
}

export function assertBlogLoginAllowed(event: H3Event) {
  const entry = attempts.get(clientKey(event))
  if (entry && entry.resetAt > Date.now() && entry.count >= MAX_ATTEMPTS) {
    const minutes = Math.ceil((entry.resetAt - Date.now()) / 60000)
    throw createError({
      statusCode: 429,
      message: `Troppi tentativi di accesso. Riprova tra ${minutes} minuti.`,
    })
  }
}

export function registerBlogLoginFailure(event: H3Event) {
  const key = clientKey(event)
  const now = Date.now()
  const entry = attempts.get(key)
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS })
  } else {
    entry.count++
  }
  // Pulizia occasionale per non far crescere la mappa all'infinito.
  if (attempts.size > 1000) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k)
  }
}

export function resetBlogLoginFailures(event: H3Event) {
  attempts.delete(clientKey(event))
}
