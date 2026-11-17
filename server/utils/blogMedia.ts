import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { BlogArticle } from '../../types/blog'
import { useBlogConfig } from './blogConfig'

/** URL pubblico sotto cui vengono serviti i file caricati. */
export const BLOG_MEDIA_PREFIX = '/blog-media'

interface MediaType {
  mime: string
  /** false = il browser lo scarica invece di aprirlo. */
  inline: boolean
}

// Estensioni accettate in upload. SVG e HTML sono esclusi di proposito:
// serviti dallo stesso dominio potrebbero eseguire script (XSS).
export const BLOG_MEDIA_TYPES: Record<string, MediaType> = {
  '.png': { mime: 'image/png', inline: true },
  '.jpg': { mime: 'image/jpeg', inline: true },
  '.jpeg': { mime: 'image/jpeg', inline: true },
  '.webp': { mime: 'image/webp', inline: true },
  '.gif': { mime: 'image/gif', inline: true },
  '.avif': { mime: 'image/avif', inline: true },
  '.mp4': { mime: 'video/mp4', inline: true },
  '.webm': { mime: 'video/webm', inline: true },
  '.mov': { mime: 'video/quicktime', inline: true },
  '.mp3': { mime: 'audio/mpeg', inline: true },
  '.m4a': { mime: 'audio/mp4', inline: true },
  '.ogg': { mime: 'audio/ogg', inline: true },
  '.wav': { mime: 'audio/wav', inline: true },
  '.pdf': { mime: 'application/pdf', inline: true },
  '.txt': { mime: 'text/plain; charset=utf-8', inline: false },
  '.csv': { mime: 'text/csv; charset=utf-8', inline: false },
  '.zip': { mime: 'application/zip', inline: false },
  '.doc': { mime: 'application/msword', inline: false },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', inline: false },
  '.xls': { mime: 'application/vnd.ms-excel', inline: false },
  '.xlsx': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', inline: false },
  '.ppt': { mime: 'application/vnd.ms-powerpoint', inline: false },
  '.pptx': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', inline: false },
}

/** Nomi generati dall'upload: <uuid>.<estensione>. Tutto il resto è rifiutato. */
const MEDIA_NAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,5}$/

export function isBlogMediaName(name: string) {
  return MEDIA_NAME_RE.test(name)
}

export function blogMediaPath(name: string) {
  return join(useBlogConfig().mediaDir, name)
}

/** Nomi dei file media referenziati in un HTML (anche col vecchio prefisso /uploads/). */
export function extractBlogMediaNames(html: string): Set<string> {
  const names = new Set<string>()
  const re = /\/(?:blog-media|uploads)\/([0-9a-f-]{36}\.[a-z0-9]{1,5})/g
  for (const match of html.matchAll(re)) if (match[1]) names.add(match[1])
  return names
}

/**
 * Cancella i file usati solo dall'articolo eliminato.
 * I file ancora citati da altri articoli vengono lasciati.
 */
export async function deleteOrphanBlogMedia(removed: BlogArticle, remaining: BlogArticle[]) {
  const stillUsed = new Set<string>()
  for (const a of remaining) for (const n of extractBlogMediaNames(a.contentHtml)) stillUsed.add(n)

  let deleted = 0
  for (const name of extractBlogMediaNames(removed.contentHtml)) {
    if (stillUsed.has(name)) continue
    try {
      await fs.unlink(blogMediaPath(name))
      deleted++
    } catch {
      // file già assente
    }
  }
  return deleted
}
