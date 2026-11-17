import { requireBlogAdmin } from '../../../../utils/blogAuth'
import { blogStore, toBlogHttpError } from '../../../../utils/blogStore'

export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  const slug = getRouterParam(event, 'slug') || ''
  let article
  try {
    article = await blogStore.get(slug)
  } catch (err) {
    throw toBlogHttpError(err)
  }
  if (!article) throw createError({ statusCode: 404, message: 'Articolo non trovato' })
  return article
})
