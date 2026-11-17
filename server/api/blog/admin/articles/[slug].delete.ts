import { requireBlogAdmin } from '../../../../utils/blogAuth'
import { deleteOrphanBlogMedia } from '../../../../utils/blogMedia'
import { blogStore, toBlogHttpError } from '../../../../utils/blogStore'

// Elimina l'articolo e i file media che usava solo lui.
export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  const slug = getRouterParam(event, 'slug') || ''
  try {
    const { removed, remaining } = await blogStore.remove(slug)
    const deletedMedia = await deleteOrphanBlogMedia(removed, remaining)
    return { ok: true, deletedMedia }
  } catch (err) {
    throw toBlogHttpError(err)
  }
})
