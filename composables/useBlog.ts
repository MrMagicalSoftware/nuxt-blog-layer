import type { Ref } from 'vue'
import type {
  BlogArticle,
  BlogArticleCreateInput,
  BlogArticleSummary,
  BlogArticleUpdateInput,
  BlogUploadResult,
} from '../types/blog'

export type {
  BlogArticle,
  BlogArticleCreateInput,
  BlogArticleSummary,
  BlogArticleUpdateInput,
  BlogUploadResult,
}

// ---- Lato pubblico --------------------------------------------------------

/** Elenco degli articoli pubblicati (senza contenuto). */
export function useBlogArticles() {
  return useFetch<BlogArticleSummary[]>('/api/blog/articles', {
    key: 'blog-articles',
    default: () => [],
  })
}

/** Un articolo pubblicato. `data` è null se non esiste o è una bozza. */
export function useBlogArticle(slug: string) {
  return useFetch<BlogArticle>(`/api/blog/articles/${encodeURIComponent(slug)}`, {
    key: `blog-article-${slug}`,
  })
}

/** Formattazione date con locale e fuso orario presi da app.config. */
export function useBlogDate() {
  const { blog } = useAppConfig()
  return (iso: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'long' }) =>
    new Date(iso).toLocaleString(blog.locale, { timeZone: blog.timeZone, ...options })
}

/** Meta tag SEO + dati strutturati schema.org per la pagina di un articolo. */
export function useBlogArticleSeo(article: Ref<BlogArticle | null | undefined>) {
  const { blog } = useAppConfig()
  const siteUrl = String(useRuntimeConfig().public.blog?.siteUrl || '').replace(/\/$/, '')
  const a = article.value
  if (!a) return

  const url = siteUrl ? `${siteUrl}/blog/${a.slug}` : undefined
  const org = blog.publisherName ? { '@type': 'Organization', name: blog.publisherName } : undefined

  useSeoMeta({
    title: a.title,
    description: a.description || undefined,
    ogTitle: a.title,
    ogDescription: a.description || undefined,
    ogType: 'article',
    ogUrl: url,
    articlePublishedTime: a.createdAt,
    articleModifiedTime: a.updatedAt,
  })

  useHead({
    link: url ? [{ rel: 'canonical', href: url }] : [],
    script: [
      {
        type: 'application/ld+json',
        innerHTML: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: a.title,
          description: a.description || undefined,
          datePublished: a.createdAt,
          dateModified: a.updatedAt,
          author: org,
          publisher: org,
          url,
        }),
      },
    ],
  })
}

// ---- Area admin -----------------------------------------------------------

/** Messaggio d'errore leggibile da un errore di $fetch. */
export function blogErrorMessage(err: unknown, fallback = 'Si è verificato un errore.') {
  const e = err as { data?: { message?: string; statusMessage?: string } }
  return e?.data?.message || e?.data?.statusMessage || fallback
}

/** Tutte le chiamate all'API admin del blog. */
export function useBlogAdmin() {
  const base = '/api/blog/admin'
  // Inoltra i cookie anche quando la chiamata parte dal server (SSR).
  const request = useRequestFetch()

  return {
    async isLoggedIn() {
      try {
        await request(`${base}/me`)
        return true
      } catch {
        return false
      }
    },
    login: (password: string) =>
      $fetch(`${base}/login`, { method: 'POST', body: { password } }),
    logout: () => $fetch(`${base}/logout`, { method: 'POST' }),

    list: () => request<BlogArticleSummary[]>(`${base}/articles`),
    get: (slug: string) => request<BlogArticle>(`${base}/articles/${encodeURIComponent(slug)}`),
    create: (input: BlogArticleCreateInput) =>
      $fetch<BlogArticle>(`${base}/articles`, { method: 'POST', body: input }),
    update: (slug: string, input: BlogArticleUpdateInput) =>
      $fetch<BlogArticle>(`${base}/articles/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        body: input,
      }),
    remove: (slug: string) =>
      $fetch<{ ok: true; deletedMedia: number }>(`${base}/articles/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      }),

    uploadMedia(file: File) {
      const body = new FormData()
      body.append('file', file)
      return $fetch<BlogUploadResult>(`${base}/media`, { method: 'POST', body })
    },
    deleteMedia: (url: string) =>
      $fetch<{ ok: true; deleted: boolean }>(`${base}/media`, { method: 'DELETE', body: { url } }),
  }
}
