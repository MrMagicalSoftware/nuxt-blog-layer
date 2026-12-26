import { randomBytes } from 'node:crypto'
import { join, resolve } from 'node:path'
import { proxySettings, type ProxyConfig } from '../lib/loginLimit'

let temporarySecret: string | null = null

/** Configurazione del blog risolta (percorsi assoluti, limiti in byte/secondi). */
export function useBlogConfig() {
  const runtime = useRuntimeConfig()
  const config = runtime.blog

  let sessionSecret = String(config.sessionSecret || '')
  if (!sessionSecret) {
    if (!temporarySecret) {
      temporarySecret = randomBytes(32).toString('hex')
      console.warn(
        '[nuxt-blog-layer] NUXT_BLOG_SESSION_SECRET non impostata: uso una chiave temporanea, ' +
          'le sessioni admin scadranno al prossimo riavvio del server.',
      )
    }
    sessionSecret = temporarySecret
  }

  // In produzione questa cartella va montata come volume persistente,
  // altrimenti articoli e media si perdono ad ogni nuovo deploy/container.
  const dataDir = resolve(process.cwd(), String(config.dataDir || './data'))

  return {
    adminPassword: String(config.adminPassword || ''),
    sessionSecret,
    dataDir,
    articlesFile: join(dataDir, 'articles.json'),
    mediaDir: join(dataDir, 'uploads'),
    maxUploadBytes: Number(config.maxUploadMb || 50) * 1024 * 1024,
    sessionMaxAge: Math.round(Number(config.sessionHours || 12) * 60 * 60),
    // Proxy davanti al sito, per l'IP di chi prova ad accedere. Senza valori propri valgono quelli di
    // nuxt-shield-layer, se il sito lo usa.
    proxies: proxySettings(config, (runtime as { shield?: ProxyConfig }).shield),
  }
}
