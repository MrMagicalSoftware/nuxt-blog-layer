import { promises as fs } from 'node:fs'
import { basename } from 'node:path'
import { requireBlogAdmin } from '../../../utils/blogAuth'
import { blogMediaPath, extractBlogMediaNames, isBlogMediaName } from '../../../utils/blogMedia'
import { blogStore, toBlogHttpError } from '../../../utils/blogStore'

// Chiamata dall'editor dopo il salvataggio, per i file tolti dal testo.
// Il file non viene cancellato se un articolo salvato lo usa ancora.
export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  const body = await readBody<{ url?: unknown }>(event).catch(() => null)
  const name = typeof body?.url === 'string' ? basename(body.url.split('?')[0] ?? '') : ''
  if (!isBlogMediaName(name)) return { ok: true, deleted: false }

  try {
    const articles = await blogStore.list()
    if (articles.some((a) => extractBlogMediaNames(a.contentHtml).has(name))) {
      return { ok: true, deleted: false, reason: 'in-use' }
    }
  } catch (err) {
    throw toBlogHttpError(err)
  }

  try {
    await fs.unlink(blogMediaPath(name))
    return { ok: true, deleted: true }
  } catch {
    return { ok: true, deleted: false }
  }
})
