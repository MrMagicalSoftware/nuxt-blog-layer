import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const currentDir = dirname(fileURLToPath(import.meta.url))

// Configurazione del layer. Il progetto che lo estende può sovrascrivere
// qualsiasi valore nel proprio nuxt.config.ts, oppure tramite variabili d'ambiente:
//
//   NUXT_BLOG_ADMIN_PASSWORD      password dell'area admin (obbligatoria)
//   NUXT_BLOG_SESSION_SECRET      chiave per firmare il cookie di sessione
//   NUXT_BLOG_DATA_DIR            cartella dati (articoli + media), default ./data
//   NUXT_BLOG_MAX_UPLOAD_MB       dimensione massima di un file caricato
//   NUXT_BLOG_SESSION_HOURS       durata della sessione admin
//   NUXT_PUBLIC_BLOG_SITE_URL     URL pubblico del sito (per SEO / JSON-LD)
export default defineNuxtConfig({
  css: [join(currentDir, './assets/blog.css')],

  runtimeConfig: {
    blog: {
      adminPassword: '',
      sessionSecret: '',
      dataDir: './data',
      maxUploadMb: 50,
      sessionHours: 12,
    },
    public: {
      blog: {
        siteUrl: '',
      },
    },
  },

  // L'area admin è una SPA: niente SSR (l'editor gira solo nel browser)
  // e non deve essere indicizzata.
  routeRules: {
    '/admin/blog': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    '/admin/blog/**': { ssr: false, headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    '/api/blog/admin/**': { headers: { 'Cache-Control': 'no-store' } },
  },

  vite: {
    optimizeDeps: {
      include: ['@umoteam/editor'],
    },
  },

  // I tipi del blog (types/blog.ts) si importano da soli nei progetti che estendono il layer. Nuxt 4.6+ legge già
  // types/ per conto suo, Nuxt 3 no: la riga serve a quello. Non vanno riesportati anche da composables/, altrimenti
  // Nuxt trova due volte gli stessi nomi e avvisa "Duplicated imports".
  imports: {
    dirs: ['types'],
  },

  // types/ non è tra le cartelle che il progetto che estende il layer controlla con TypeScript:
  // senza questo riferimento il suo typecheck non trova le dichiarazioni di @umoteam/editor
  hooks: {
    'prepare:types'({ references }) {
      references.push({ path: join(currentDir, './types/umo-editor.d.ts') })
    },
  },
})
