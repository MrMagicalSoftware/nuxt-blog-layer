import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clientIp, createLoginLimiter, limitKey, normalizeIp, proxyRules, proxySettings } from '../server/lib/loginLimit.ts'

const silent = () => {}
const rules = proxyRules({ trustedProxies: '', cloudflare: true }, silent)
const MINUTES_15 = 15 * 60 * 1000

test('normalizeIp toglie porta, parentesi, zone id e prefisso IPv4-mapped', () => {
  assert.equal(normalizeIp('203.0.113.7:51234'), '203.0.113.7')
  assert.equal(normalizeIp('[2001:DB8::1]:443'), '2001:db8::1')
  assert.equal(normalizeIp('fe80::1%en0'), 'fe80::1')
  assert.equal(normalizeIp('::ffff:198.51.100.4'), '198.51.100.4')
  assert.equal(normalizeIp('non-un-ip'), null)
  assert.equal(normalizeIp(undefined), null)
})

test('limitKey: IPv4 così com\'è, IPv6 per rete /64', () => {
  assert.equal(limitKey('203.0.113.7'), '203.0.113.7')
  assert.equal(limitKey('2001:db8:1:2:aaaa::1'), '2001:0db8:0001:0002::/64')
  assert.equal(limitKey('2001:db8:1:2::ffff'), limitKey('2001:db8:1:2:aaaa::1'))
  assert.notEqual(limitKey('2001:db8:1:3::1'), limitKey('2001:db8:1:2::1'))
})

test('connessione diretta da Internet: X-Forwarded-For e CF-Connecting-IP non contano', () => {
  assert.equal(clientIp(rules, '203.0.113.7', '1.2.3.4', '5.6.7.8'), '203.0.113.7')
})

test('dietro nginx o Docker vale l\'ultimo indirizzo non fidato, non quello scritto dal client', () => {
  assert.equal(clientIp(rules, '172.18.0.1', '1.2.3.4, 203.0.113.7', undefined), '203.0.113.7')
  assert.equal(clientIp(rules, '::ffff:172.18.0.1', '9.9.9.9,203.0.113.7', undefined), '203.0.113.7')
  // Il client scrive anche indirizzi di proxy o voci non valide: non cambia niente
  assert.equal(clientIp(rules, '127.0.0.1', '1.2.3.4, 10.0.0.1, 203.0.113.7', undefined), '203.0.113.7')
  assert.equal(clientIp(rules, '127.0.0.1', 'non-un-ip, 203.0.113.7', undefined), '203.0.113.7')
})

test('dietro Cloudflare vale CF-Connecting-IP', () => {
  // Cloudflare collegato direttamente al container
  assert.equal(clientIp(rules, '172.64.0.1', '1.2.3.4, 203.0.113.9', '203.0.113.9'), '203.0.113.9')
  // Cloudflare, poi nginx
  assert.equal(clientIp(rules, '172.18.0.2', '1.2.3.4, 203.0.113.9, 172.64.0.1', '203.0.113.9'), '203.0.113.9')
  // Senza CF-Connecting-IP vale la catena
  assert.equal(clientIp(rules, '172.64.0.1', '1.2.3.4, 203.0.113.9', undefined), '203.0.113.9')
})

test('CF-Connecting-IP non conta se la richiesta non è passata da Cloudflare', () => {
  assert.equal(clientIp(rules, '172.18.0.1', '203.0.113.10', '1.2.3.4'), '203.0.113.10')
  assert.equal(clientIp(rules, '203.0.113.10', undefined, '1.2.3.4'), '203.0.113.10')
})

test('con NUXT_BLOG_CLOUDFLARE=false un indirizzo di Cloudflare è un client come gli altri', () => {
  const noCloudflare = proxyRules({ trustedProxies: '', cloudflare: false }, silent)
  assert.equal(clientIp(noCloudflare, '172.64.0.1', '1.2.3.4', '5.6.7.8'), '172.64.0.1')
})

test('proxy fidati in più (NUXT_BLOG_TRUSTED_PROXIES)', () => {
  const extra = proxyRules({ trustedProxies: '198.51.100.5, 2001:db8:ffff::/48', cloudflare: true }, silent)
  assert.equal(clientIp(extra, '198.51.100.5', '1.2.3.4, 203.0.113.7', undefined), '203.0.113.7')
  assert.equal(clientIp(extra, '2001:db8:ffff::1', '203.0.113.8', undefined), '203.0.113.8')
  // Senza quella voce lo stesso proxy è un client
  assert.equal(clientIp(rules, '198.51.100.5', '1.2.3.4, 203.0.113.7', undefined), '198.51.100.5')
})

test('solo proxy fidati nella catena, nessuna catena, nessun indirizzo', () => {
  assert.equal(clientIp(rules, '127.0.0.1', undefined, undefined), '127.0.0.1')
  assert.equal(clientIp(rules, '127.0.0.1', '10.0.0.5', undefined), '10.0.0.5')
  assert.equal(clientIp(rules, undefined, '1.2.3.4', undefined), null)
})

test('i proxy fidati non validi si saltano con un avviso', () => {
  const warnings = []
  const list = proxyRules({ trustedProxies: 'boh, 10.0.0.0/99, 198.51.100.0/24', cloudflare: false }, m => warnings.push(m))
  assert.equal(warnings.length, 2)
  assert.equal(clientIp(list, '198.51.100.9', '203.0.113.7', undefined), '203.0.113.7')
})

test('impostazioni: quelle del blog, poi quelle dello shield, poi solo proxy locali e Cloudflare', () => {
  assert.deepEqual(proxySettings({}, undefined), { trustedProxies: '', cloudflare: true })
  assert.deepEqual(
    proxySettings({ trustedProxies: '', cloudflare: '' }, { trustedProxies: '198.51.100.5', cloudflare: false }),
    { trustedProxies: '198.51.100.5', cloudflare: false },
  )
  assert.deepEqual(
    proxySettings({ trustedProxies: '10.1.1.1', cloudflare: true }, { trustedProxies: '198.51.100.5', cloudflare: false }),
    { trustedProxies: '10.1.1.1', cloudflare: true },
  )
  assert.deepEqual(proxySettings({ cloudflare: 'false' }), { trustedProxies: '', cloudflare: false })
})

test('10 tentativi per indirizzo, contati subito, poi si aspetta la fine dei 15 minuti', () => {
  let t = 0
  const limiter = createLoginLimiter({ now: () => t })
  // 30 richieste arrivate insieme, prima che si sappia se la password è giusta: ne passano 10
  const results = Array.from({ length: 30 }, () => limiter.attempt('203.0.113.7'))
  assert.equal(results.filter(r => r.allowed).length, 10)
  assert.deepEqual(results[10], { allowed: false, retryAfterMs: MINUTES_15 })
  assert.equal(limiter.attempt('203.0.113.8').allowed, true)
  t += MINUTES_15
  assert.equal(limiter.attempt('203.0.113.7').allowed, true)
})

test('la password giusta toglie i tentativi dal conto', () => {
  const limiter = createLoginLimiter({ now: () => 0 })
  for (let i = 0; i < 10; i++) limiter.attempt('203.0.113.7')
  limiter.succeeded('203.0.113.7')
  assert.equal(limiter.attempt('203.0.113.7').allowed, true)
})

test('50 tentativi in tutto: poi chiuso per tutti, tranne per chi è entrato di recente', () => {
  let t = 0
  const reported = []
  const limiter = createLoginLimiter({ now: () => t, onTotalLimit: until => reported.push(until) })
  assert.equal(limiter.attempt('192.0.2.50').allowed, true)
  limiter.succeeded('192.0.2.50')
  for (let i = 0; i < 50; i++) assert.equal(limiter.attempt(`198.51.100.${i}`).allowed, true)
  assert.deepEqual(limiter.attempt('198.51.100.200'), { allowed: false, retryAfterMs: MINUTES_15 })
  assert.equal(limiter.attempt('198.51.100.201').allowed, false)
  assert.deepEqual(reported, [MINUTES_15])
  // Chi è entrato di recente passa, ma con il suo limite di 10
  for (let i = 0; i < 10; i++) assert.equal(limiter.attempt('192.0.2.50').allowed, true)
  assert.equal(limiter.attempt('192.0.2.50').allowed, false)
  t += MINUTES_15
  assert.equal(limiter.attempt('198.51.100.200').allowed, true)
})

test('l\'indirizzo da cui l\'admin è entrato resta ammesso per 30 giorni', () => {
  let t = 0
  const limiter = createLoginLimiter({ now: () => t, total: 1 })
  limiter.attempt('192.0.2.50')
  limiter.succeeded('192.0.2.50')
  t += 29 * 24 * 60 * 60 * 1000
  limiter.attempt('198.51.100.1')
  assert.equal(limiter.attempt('192.0.2.50').allowed, true)
  t += 24 * 60 * 60 * 1000
  limiter.attempt('198.51.100.2')
  assert.equal(limiter.attempt('192.0.2.50').allowed, false)
})
