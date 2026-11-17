import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import type {
  BlogArticle,
  BlogArticleCreateInput,
  BlogArticleUpdateInput,
} from '../../types/blog'
import { blogSlugify } from '../../utils/blogSlugify'
import { useBlogConfig } from './blogConfig'

/** Errore applicativo con lo status HTTP da restituire al client. */
export class BlogError extends Error {
  constructor(message: string, public statusCode: number) {
    super(message)
  }
}

/** Converte qualsiasi errore in un errore H3 con messaggio leggibile. */
export function toBlogHttpError(err: unknown) {
  if (err instanceof BlogError) {
    return createError({ statusCode: err.statusCode, message: err.message })
  }
  console.error('[nuxt-blog-layer]', err)
  return createError({ statusCode: 500, message: 'Errore interno del blog' })
}

const LIMITS = { title: 300, description: 1000, eyebrow: 80, slug: 200 }
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function slugify(text: string) {
  return blogSlugify(text, LIMITS.slug)
}

function text(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new BlogError(`Il campo "${field}" deve essere un testo`, 400)
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new BlogError(`Il campo "${field}" supera i ${max} caratteri`, 400)
  }
  return trimmed
}

function html(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new BlogError('Il contenuto deve essere HTML', 400)
  return value
}

function isEmptyHtml(value: string) {
  // Un editor vuoto produce di solito "<p></p>": consideriamo vuoto ciò che non ha
  // né testo né media.
  if (/<(img|video|audio|iframe|table|hr)\b/i.test(value)) return false
  return value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() === ''
}

function bool(value: unknown, field: string): boolean | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw new BlogError(`Il campo "${field}" deve essere true/false`, 400)
  return value
}

// ---- Accesso al file JSON -------------------------------------------------

// Tutte le scritture passano da questa coda: due salvataggi contemporanei
// non possono sovrascriversi a vicenda.
let queue: Promise<unknown> = Promise.resolve()
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => undefined)
  return run
}

async function readAll(): Promise<BlogArticle[]> {
  const { articlesFile } = useBlogConfig()
  let raw: string
  try {
    raw = await fs.readFile(articlesFile, 'utf-8')
  } catch (err: any) {
    if (err?.code === 'ENOENT') return []
    throw err
  }
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    // Non restituiamo [] di proposito: il salvataggio successivo
    // cancellerebbe tutti gli articoli esistenti.
    throw new Error(`File articoli non leggibile (JSON non valido): ${articlesFile}`)
  }
}

async function writeAll(articles: BlogArticle[]) {
  const { articlesFile } = useBlogConfig()
  await fs.mkdir(dirname(articlesFile), { recursive: true })
  // Scrittura atomica: file temporaneo + rename, così un crash a metà
  // non lascia mai un articles.json troncato.
  const tmp = `${articlesFile}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmp, JSON.stringify(articles, null, 2), 'utf-8')
  await fs.rename(tmp, articlesFile)
}

// ---- API pubblica dello store --------------------------------------------

export interface BlogListOptions {
  /** Solo articoli pubblicati (default false). */
  publishedOnly?: boolean
  /** Campo di ordinamento, sempre decrescente (default createdAt). */
  sortBy?: 'createdAt' | 'updatedAt'
}

async function list(options: BlogListOptions = {}): Promise<BlogArticle[]> {
  const sortBy = options.sortBy || 'createdAt'
  const articles = await readAll()
  return articles
    .filter((a) => !options.publishedOnly || a.published)
    .sort((a, b) => (a[sortBy] < b[sortBy] ? 1 : a[sortBy] > b[sortBy] ? -1 : 0))
}

async function get(slug: string): Promise<BlogArticle | null> {
  const articles = await readAll()
  return articles.find((a) => a.slug === slug) || null
}

function create(input: BlogArticleCreateInput): Promise<BlogArticle> {
  const title = text(input?.title, 'title', LIMITS.title)
  const contentHtml = html(input?.contentHtml)
  if (!title) throw new BlogError('Il titolo è obbligatorio', 400)
  if (!contentHtml || isEmptyHtml(contentHtml)) {
    throw new BlogError('Il contenuto è obbligatorio', 400)
  }

  const slug = slugify(text(input.slug, 'slug', LIMITS.slug) || title)
  if (!slug || !SLUG_RE.test(slug)) throw new BlogError('Slug non valido', 400)

  const now = new Date().toISOString()
  const article: BlogArticle = {
    slug,
    title,
    description: text(input.description, 'description', LIMITS.description) || '',
    eyebrow: text(input.eyebrow, 'eyebrow', LIMITS.eyebrow) || '',
    contentHtml,
    published: bool(input.published, 'published') ?? false,
    createdAt: now,
    updatedAt: now,
  }

  return withLock(async () => {
    const articles = await readAll()
    if (articles.some((a) => a.slug === slug)) {
      throw new BlogError(`Esiste già un articolo con slug "${slug}"`, 409)
    }
    articles.unshift(article)
    await writeAll(articles)
    return article
  })
}

function update(slug: string, input: BlogArticleUpdateInput): Promise<BlogArticle> {
  const patch: Partial<BlogArticle> = {}
  const title = text(input?.title, 'title', LIMITS.title)
  if (title !== undefined) {
    if (!title) throw new BlogError('Il titolo non può essere vuoto', 400)
    patch.title = title
  }
  const description = text(input?.description, 'description', LIMITS.description)
  if (description !== undefined) patch.description = description
  const eyebrow = text(input?.eyebrow, 'eyebrow', LIMITS.eyebrow)
  if (eyebrow !== undefined) patch.eyebrow = eyebrow
  const contentHtml = html(input?.contentHtml)
  if (contentHtml !== undefined) {
    if (isEmptyHtml(contentHtml)) throw new BlogError('Il contenuto non può essere vuoto', 400)
    patch.contentHtml = contentHtml
  }
  const published = bool(input?.published, 'published')
  if (published !== undefined) patch.published = published

  return withLock(async () => {
    const articles = await readAll()
    const idx = articles.findIndex((a) => a.slug === slug)
    const current = articles[idx]
    if (!current) throw new BlogError('Articolo non trovato', 404)
    const updated: BlogArticle = { ...current, ...patch, slug, updatedAt: new Date().toISOString() }
    articles[idx] = updated
    await writeAll(articles)
    return updated
  })
}

/** Elimina l'articolo e restituisce l'articolo eliminato più quelli rimasti. */
function remove(slug: string): Promise<{ removed: BlogArticle; remaining: BlogArticle[] }> {
  return withLock(async () => {
    const articles = await readAll()
    const removed = articles.find((a) => a.slug === slug)
    if (!removed) throw new BlogError('Articolo non trovato', 404)
    const remaining = articles.filter((a) => a.slug !== slug)
    await writeAll(remaining)
    return { removed, remaining }
  })
}

/**
 * Store degli articoli, disponibile in tutte le route server del progetto
 * (auto-import di Nitro). Utile ad esempio per generare la sitemap:
 *
 *   const articles = await blogStore.list({ publishedOnly: true })
 */
export const blogStore = { list, get, create, update, remove, slugify }
