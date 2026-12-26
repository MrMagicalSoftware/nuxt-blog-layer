import { BlockList, isIP } from 'node:net'

/*
 * Limite dei tentativi di accesso all'area admin. Nessuna dipendenza da Nuxt: si prova con `npm test`.
 *
 * L'IP del client si ricava come in nuxt-shield-layer (server/shield/ip.ts). X-Forwarded-For conta solo se la
 * connessione arriva da un proxy fidato, e la catena si legge da destra, perché le voci a sinistra le scrive il client.
 * Con getRequestIP(event, { xForwardedFor: true }), che prende la prima voce, bastava cambiarla a ogni richiesta per
 * non essere mai fermati.
 */

/** https://www.cloudflare.com/ips/ (come in nuxt-shield-layer, aggiornato al 2026-10-09) */
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]

/** Loopback e reti private: tipicamente nginx sulla stessa macchina o la rete di Docker. */
const LOCAL_RANGES = [
  '127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10',
  '::1/128', 'fc00::/7', 'fe80::/10',
]

const family = (ip: string) => (isIP(ip) === 6 ? 'ipv6' : 'ipv4')
const splitList = (value: unknown) => String(value ?? '').split(/[\s,]+/).filter(Boolean)
const unset = (value: unknown) => value === undefined || value === null || value === ''

/** Toglie porta, parentesi, zone id e prefisso IPv4-mapped. null se non è un IP valido. */
export function normalizeIp(raw: unknown): string | null {
  if (!raw) return null
  let ip = String(raw).trim().replace(/^"|"$/g, '')
  if (ip.startsWith('[')) ip = ip.slice(1, ip.indexOf(']'))
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(':'))
  ip = ip.replace(/%.*$/, '')
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(ip)) ip = ip.slice(7)
  return isIP(ip) ? ip.toLowerCase() : null
}

/** Gli 8 gruppi esadecimali di un IPv6 valido (`::` e IPv4 incorporato compresi). */
function expandIpv6(ip: string) {
  let address = ip
  const v4 = address.match(/(\d+\.\d+\.\d+\.\d+)$/)?.[1]
  if (v4) {
    const [a = 0, b = 0, c = 0, d = 0] = v4.split('.').map(Number)
    address = address.slice(0, -v4.length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head, tail] = address.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const fill = tail === undefined ? [] : Array<string>(8 - h.length - t.length).fill('0')
  return [...h, ...fill, ...t].map(group => group.padStart(4, '0'))
}

/**
 * Chiave del limite: l'IPv4 così com'è, per l'IPv6 la rete /64. A un cliente viene assegnato un /64 intero, e
 * dentro può cambiare indirizzo quante volte vuole.
 */
export function limitKey(ip: string) {
  if (isIP(ip) !== 6) return ip
  return `${expandIpv6(ip).slice(0, 4).join(':')}::/64`
}

export interface ProxyConfig { trustedProxies?: unknown, cloudflare?: unknown }
export interface ProxySettings { trustedProxies: string, cloudflare: boolean }

/**
 * Proxy fidati e Cloudflare, da NUXT_BLOG_TRUSTED_PROXIES e NUXT_BLOG_CLOUDFLARE. Se una delle due non è impostata e
 * il sito usa anche nuxt-shield-layer, vale quella dello shield: davanti al sito ci sono gli stessi proxy.
 */
export function proxySettings(blog: ProxyConfig = {}, shield: ProxyConfig = {}): ProxySettings {
  const trusted = unset(blog.trustedProxies) ? shield.trustedProxies : blog.trustedProxies
  const cloudflare = unset(blog.cloudflare) ? shield.cloudflare : blog.cloudflare
  return {
    trustedProxies: unset(trusted) ? '' : String(trusted),
    // Come nello shield: Cloudflare è fidato salvo un false esplicito
    cloudflare: String(cloudflare) !== 'false',
  }
}

export interface ProxyRules { trusted: BlockList, cloudflare: BlockList }

/** Le liste di indirizzi dei proxy fidati: quelli non validi si saltano, con un avviso. */
export function proxyRules(settings: ProxySettings, warn: (message: string) => void = console.warn): ProxyRules {
  const list = (entries: string[]) => {
    const blocks = new BlockList()
    for (const entry of entries) {
      const [address, bits] = entry.split('/')
      const ip = normalizeIp(address)
      const max = ip && isIP(ip) === 6 ? 128 : 32
      if (!ip || (bits !== undefined && !(/^\d+$/.test(bits) && Number(bits) <= max))) {
        warn(`[nuxt-blog-layer] Proxy fidati: indirizzo non valido ignorato "${entry}"`)
        continue
      }
      if (bits === undefined) blocks.addAddress(ip, family(ip))
      else blocks.addSubnet(ip, Number(bits), family(ip))
    }
    return blocks
  }
  return {
    trusted: list([...LOCAL_RANGES, ...splitList(settings.trustedProxies)]),
    cloudflare: list(settings.cloudflare ? CLOUDFLARE_RANGES : []),
  }
}

const isTrustedProxy = (rules: ProxyRules, ip: string) =>
  rules.trusted.check(ip, family(ip)) || rules.cloudflare.check(ip, family(ip))

/**
 * IP reale del client, o null se non si può stabilire.
 * @param peer indirizzo della connessione (socket.remoteAddress)
 * @param forwardedFor intestazione X-Forwarded-For
 * @param cfConnectingIp intestazione CF-Connecting-IP: conta solo se la richiesta è passata davvero da Cloudflare
 */
export function clientIp(rules: ProxyRules, peer: unknown, forwardedFor: unknown, cfConnectingIp: unknown): string | null {
  const direct = normalizeIp(peer)
  // Connessione diretta, non da un proxy: le intestazioni le ha scritte il client e non contano
  if (!direct || !isTrustedProxy(rules, direct)) return direct

  const chain = splitList(forwardedFor).map(normalizeIp).filter((ip): ip is string => ip !== null)
  const fromCloudflare = () => normalizeIp(cfConnectingIp)
  // Da destra: [client, proxy1, proxy2, ...] e poi la connessione. Il primo indirizzo non fidato è il client.
  let viaCloudflare = rules.cloudflare.check(direct, family(direct))
  for (let i = chain.length - 1; i >= 0; i--) {
    const hop = chain[i]!
    if (!isTrustedProxy(rules, hop)) return (viaCloudflare && fromCloudflare()) || hop
    viaCloudflare ||= rules.cloudflare.check(hop, family(hop))
  }
  if (viaCloudflare) return fromCloudflare() ?? chain[0] ?? direct
  // Solo proxy fidati (es. una richiesta dalla stessa macchina): vale il primo della catena
  return chain[0] ?? direct
}

export interface LoginLimiterOptions {
  /** Tentativi per indirizzo (per l'IPv6 la rete /64) in una finestra. */
  perClient?: number
  /** Tentativi da tutti gli indirizzi insieme in una finestra: ferma anche chi ne ha tanti. */
  total?: number
  windowMs?: number
  /** Per quanto l'indirizzo da cui l'admin è entrato resta ammesso quando scatta il limite complessivo. */
  knownMs?: number
  /** Chiamata una volta per finestra, quando scatta il limite complessivo, con l'ora in cui finisce. */
  onTotalLimit?: (until: number) => void
  now?: () => number
}

export type LoginAttempt = { allowed: true } | { allowed: false, retryAfterMs: number }

/** Conteggio in memoria dei tentativi di login (un riavvio lo azzera). */
export function createLoginLimiter(options: LoginLimiterOptions = {}) {
  const perClient = options.perClient ?? 10
  const total = options.total ?? 50
  const windowMs = options.windowMs ?? 15 * 60 * 1000
  const knownMs = options.knownMs ?? 30 * 24 * 60 * 60 * 1000
  const now = options.now ?? Date.now
  const clients = new Map<string, { count: number, resetAt: number }>()
  const known = new Map<string, number>()
  let all = { count: 0, resetAt: 0, reported: false }

  return {
    /**
     * Conta un tentativo prima del controllo della password: contato subito, il limite vale anche per le richieste
     * che arrivano tutte insieme. Oltre il limite il tentativo non si conta e si sa quanto aspettare.
     */
    attempt(key: string): LoginAttempt {
      const t = now()
      if (all.resetAt <= t) {
        all = { count: 0, resetAt: t + windowMs, reported: false }
        for (const [k, entry] of clients) if (entry.resetAt <= t) clients.delete(k)
        for (const [k, until] of known) if (until <= t) known.delete(k)
      }
      let entry = clients.get(key)
      if (entry && entry.resetAt <= t) entry = undefined
      if (entry && entry.count >= perClient) return { allowed: false, retryAfterMs: entry.resetAt - t }
      if (all.count >= total && !((known.get(key) ?? 0) > t)) {
        if (!all.reported) {
          all.reported = true
          options.onTotalLimit?.(all.resetAt)
        }
        return { allowed: false, retryAfterMs: all.resetAt - t }
      }
      if (!entry) {
        entry = { count: 0, resetAt: t + windowMs }
        clients.set(key, entry)
      }
      entry.count++
      all.count++
      return { allowed: true }
    },

    /** La password era giusta: il tentativo esce dal conto e l'indirizzo resta ammesso anche col limite complessivo. */
    succeeded(key: string) {
      clients.delete(key)
      all.count = Math.max(0, all.count - 1)
      known.delete(key)
      known.set(key, now() + knownMs)
      // Al massimo 100 indirizzi conosciuti: si tengono i più recenti
      if (known.size > 100) known.delete(known.keys().next().value as string)
    },
  }
}
