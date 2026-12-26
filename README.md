# nuxt-blog-layer

Blog completo per qualsiasi progetto Nuxt 3 / 4, da aggiungere con una riga di configurazione:

- **Sito pubblico**: `/blog` (elenco) e `/blog/<slug>` (articolo), con rendering lato server,
  meta tag SEO, Open Graph, canonical e dati strutturati schema.org `Article`.
- **Area admin** su `/admin/blog`: login con password, elenco con ricerca e filtro
  bozze/pubblicati, creazione, modifica, pubblicazione/bozza ed eliminazione.
- **Editor visuale** ([Umo Editor](https://github.com/umodoc/editor)) con upload di immagini,
  video, audio e documenti.
- Gli articoli vengono salvati in un file JSON, quindi non serve un database.

Funziona su Nuxt 3.13 e successivi (anche Nuxt 4), con o senza Tailwind.

---

## 1. Installazione

### Opzione A: da GitHub (consigliata per più progetti)

```bash
npm install github:MrMagicalSoftware/nuxt-blog-layer
```

### Opzione B: cartella locale (sviluppo)

```bash
npm install ../nuxt-blog-layer
```

Poi, in entrambi i casi, nel `nuxt.config.ts` del progetto:

```ts
export default defineNuxtConfig({
  extends: ['nuxt-blog-layer'],
  nitro: { preset: 'node-server' }, // il blog ha bisogno del server Node
})
```

> **Non funziona con `nuxt generate` (hosting statico).** Login, salvataggio e upload
> sono API server: il sito va avviato con `node .output/server/index.mjs` (o Docker).

## 2. Configurazione

### Variabili d'ambiente

| Variabile | Obbligatoria | Default | Descrizione |
|---|---|---|---|
| `NUXT_BLOG_ADMIN_PASSWORD` | **sì** | — | Password dell'area admin |
| `NUXT_BLOG_SESSION_SECRET` | consigliata | casuale | Chiave che firma il cookie di sessione. Se manca, ad ogni riavvio bisogna rifare il login |
| `NUXT_BLOG_DATA_DIR` | no | `./data` | Cartella di articoli (`articles.json`) e media (`uploads/`) |
| `NUXT_BLOG_MAX_UPLOAD_MB` | no | `50` | Dimensione massima di un file caricato |
| `NUXT_BLOG_SESSION_HOURS` | no | `12` | Durata della sessione admin |
| `NUXT_BLOG_TRUSTED_PROXIES` | no | — | Proxy fidati oltre a loopback, reti private e Cloudflare (IP o reti CIDR separati da virgola): servono a ricavare l'IP di chi prova ad accedere (punto 6). Se manca, vale `NUXT_SHIELD_TRUSTED_PROXIES` di nuxt-shield-layer |
| `NUXT_BLOG_CLOUDFLARE` | no | `true` | `false` se il sito non è dietro Cloudflare. Se manca, vale `NUXT_SHIELD_CLOUDFLARE` |
| `NUXT_PUBLIC_BLOG_SITE_URL` | consigliata | — | Es. `https://www.miosito.it`: serve per canonical e JSON-LD |

Generare un secret robusto:

```bash
openssl rand -base64 32
```

### Testi e opzioni (`app.config.ts` del progetto)

```ts
export default defineAppConfig({
  blog: {
    title: 'Approfondimenti',
    description: 'Guide e notizie dal nostro team.',
    publisherName: 'Acme S.r.l.',   // autore/editore nei dati strutturati
    locale: 'it-IT',
    timeZone: 'Europe/Rome',
    defaultEyebrow: 'RISORSE',      // etichetta proposta ai nuovi articoli
    editorLocale: 'en-US',          // interfaccia editor: 'en-US' | 'zh-CN'
    editorHeight: '640px',
  },
})
```

### Grafica

Il layer non usa Tailwind: ha un suo CSS con classi `.nb-*` a specificità zero,
quindi qualsiasi regola del progetto lo sovrascrive. Per adattarlo al brand basta
ridefinire le variabili nel CSS globale del progetto:

```css
:root {
  --nb-bg: #0a0d12;
  --nb-surface: #11161d;
  --nb-text: #e6edf3;
  --nb-muted: #9aa7b4;
  --nb-dim: #6b7785;
  --nb-border: #1f2731;
  --nb-border-strong: #2d3845;
  --nb-accent: #f5a524;
  --nb-accent-text: #0a0d12;
  --nb-danger: #f87171;
  --nb-success: #4ade80;
  --nb-radius: 12px;
  --nb-font-display: 'Space Grotesk', sans-serif;
  --nb-font-body: 'Inter', sans-serif;
  --nb-font-mono: 'JetBrains Mono', monospace;
}
```

## 3. Persistenza dei dati (importante)

Tutto è salvato in `NUXT_BLOG_DATA_DIR` (default `./data` rispetto alla cartella da cui
parte il server):

```
data/
  articles.json   ← articoli
  uploads/        ← immagini, video e file caricati dall'editor
```

Questa cartella **non va nel repository** e in produzione deve sopravvivere ai deploy.
Con Docker va montata come volume:

```yaml
services:
  sito:
    build: .
    environment:
      - NUXT_BLOG_ADMIN_PASSWORD=${NUXT_BLOG_ADMIN_PASSWORD}
      - NUXT_BLOG_SESSION_SECRET=${NUXT_BLOG_SESSION_SECRET}
      - NUXT_PUBLIC_BLOG_SITE_URL=https://www.miosito.it
    volumes:
      - ./data:/app/data
```

Per il backup basta copiare la cartella `data/`.

## 4. Personalizzare pagine e componenti

Qualsiasi file del layer si sostituisce creando **lo stesso percorso** nel progetto.
Ad esempio, per usare l'header e i banner del sito nella pagina articolo, crea
`pages/blog/[slug].vue` nel progetto:

```vue
<script setup lang="ts">
const slug = String(useRoute().params.slug)
const { data: article } = await useBlogArticle(slug)
if (!article.value) throw createError({ statusCode: 404, message: 'Articolo non trovato' })
useBlogArticleSeo(article)
</script>

<template>
  <div v-if="article">
    <MioHero :title="article.title" :description="article.description" />
    <BlogArticleContent :html="article.contentHtml" class="container mx-auto" />
    <MioBannerContatti />
  </div>
</template>
```

Per unire articoli statici e articoli dell'editor in `/blog`:

```vue
<script setup lang="ts">
const { data: articles } = await useBlogArticles()
</script>

<template>
  <BlogArticleList :articles="articles">
    <!-- opzionale: card personalizzata -->
    <template #item="{ article }">
      <MiaCard :to="`/blog/${article.slug}`" :title="article.title" />
    </template>
  </BlogArticleList>
</template>
```

### Cosa mette a disposizione il layer

**Pagine:** `/blog`, `/blog/[slug]`, `/admin/blog`, `/admin/blog/login`,
`/admin/blog/new`, `/admin/blog/edit/[slug]`

**Componenti:**

| Componente | Uso |
|---|---|
| `<BlogArticleList :articles>` | Elenco di card (slot `#item` per personalizzarle) |
| `<BlogArticleCard :article>` | Card singola |
| `<BlogArticleContent :html>` | Corpo dell'articolo con stile tipografico |
| `<BlogArticleEditorForm :article?>` | Form completo di creazione/modifica |
| `<BlogRichEditor>` | Solo l'editor, con upload già collegato |

**Composable (lato app):**

| Composable | Restituisce |
|---|---|
| `useBlogArticles()` | `useFetch` degli articoli pubblicati (senza contenuto) |
| `useBlogArticle(slug)` | `useFetch` di un articolo pubblicato (`data` = null se assente) |
| `useBlogArticleSeo(articleRef)` | Imposta meta tag, canonical e JSON-LD |
| `useBlogDate()` | Funzione per formattare le date (locale e fuso da app.config) |
| `useBlogAdmin()` | `login`, `logout`, `isLoggedIn`, `list`, `get`, `create`, `update`, `remove`, `uploadMedia`, `deleteMedia` |
| `blogSlugify(testo)` | Genera uno slug |

**Middleware:** `blog-admin`, che protegge pagine admin aggiuntive:
`definePageMeta({ middleware: 'blog-admin' })`.

**Lato server** (auto-import nelle route Nitro del progetto):

```ts
// server/routes/sitemap-blog.xml.ts: esempio di sitemap degli articoli
export default defineEventHandler(async (event) => {
  const articles = await blogStore.list({ publishedOnly: true })
  const site = useRuntimeConfig().public.blog.siteUrl
  setHeader(event, 'Content-Type', 'application/xml')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${articles.map((a) => `  <url><loc>${site}/blog/${a.slug}</loc><lastmod>${a.updatedAt}</lastmod></url>`).join('\n')}
</urlset>`
})
```

Disponibili anche `requireBlogAdmin(event)` e `isBlogAdmin(event)`, che proteggono
eventuali API admin aggiuntive del progetto.

## 5. API HTTP

| Metodo | Percorso | Auth | Descrizione |
|---|---|---|---|
| GET | `/api/blog/articles` | — | Articoli pubblicati (senza `contentHtml`) |
| GET | `/api/blog/articles/:slug` | — | Articolo pubblicato |
| POST | `/api/blog/admin/login` | — | `{ password }` → cookie di sessione |
| POST | `/api/blog/admin/logout` | — | Chiude la sessione |
| GET | `/api/blog/admin/me` | admin | 200 se la sessione è valida |
| GET | `/api/blog/admin/articles` | admin | Tutti gli articoli, bozze comprese |
| POST | `/api/blog/admin/articles` | admin | Crea `{ title, contentHtml, slug?, description?, eyebrow?, published? }` |
| GET | `/api/blog/admin/articles/:slug` | admin | Articolo (anche bozza) |
| PUT | `/api/blog/admin/articles/:slug` | admin | Modifica (solo i campi inviati) |
| DELETE | `/api/blog/admin/articles/:slug` | admin | Elimina articolo e media non più usati |
| POST | `/api/blog/admin/media` | admin | Upload `multipart/form-data` campo `file` |
| DELETE | `/api/blog/admin/media` | admin | `{ url }`: elimina un file se nessun articolo lo usa |
| GET | `/blog-media/:file` | — | File caricati (con supporto Range per i video) |

## 6. Sicurezza

- Password confrontata a tempo costante.
- Limite dei tentativi di accesso, in memoria (un riavvio lo azzera):
  - 10 ogni 15 minuti per indirizzo; per l'IPv6 conta la rete /64, dentro la quale si può cambiare indirizzo
    a piacere;
  - 50 in tutto da tutti gli indirizzi insieme, contro chi ne ha tanti. Oltre, l'accesso resta chiuso fino alla
    fine dei 15 minuti, tranne che dagli indirizzi da cui l'admin è entrato negli ultimi 30 giorni, e il server lo
    scrive nel log;
  - il tentativo si conta prima di leggere la password, così valgono anche le richieste mandate tutte insieme.
- L'IP di chi prova ad accedere è quello della connessione. Se la connessione arriva da un proxy fidato
  (loopback, reti private come quella di Docker, Cloudflare, `NUXT_BLOG_TRUSTED_PROXIES`), `X-Forwarded-For` si
  legge da destra: le voci che il client aggiunge a sinistra non contano. Il proxy davanti al sito deve quindi
  **aggiungere** l'indirizzo del client a `X-Forwarded-For`: con nginx
  `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Nginx Proxy Manager e Cloudflare lo fanno già.
  Dietro Cloudflare vale `CF-Connecting-IP`, ma solo se la richiesta è passata davvero da Cloudflare.
- Cookie di sessione firmato HMAC, `HttpOnly`, `SameSite=Strict`, e `Secure` quando il sito è in https.
- Ogni API admin verifica la sessione al suo interno, non con un controllo sul percorso.
- Upload limitato a una lista di estensioni (niente SVG/HTML, che potrebbero eseguire
  script). I file vengono rinominati con un UUID e serviti con `nosniff`.
- `articles.json` viene scritto in modo atomico, con un salvataggio alla volta.
  Se il file è corrotto il server dà errore invece di sovrascriverlo con una lista vuota.
- Le pagine admin rispondono con `X-Robots-Tag: noindex`.
- Il contenuto HTML degli articoli viene mostrato così com'è: l'area admin è pensata
  per autori fidati.

## 7. Sviluppo del layer

```bash
npm install
cp .playground/.env.example .playground/.env   # imposta la password
npm run dev        # playground su http://localhost:3000
npm run build      # build di prova
npm run typecheck
npm test           # prove del limite di accesso (Node 22.18 o più recente)
```

La cartella `.playground/` è un sito Nuxt minimo che estende il layer, come farebbe un progetto reale.

## Licenza

[MIT](LICENSE)
