import { blogStore, toBlogHttpError } from '../../../utils/blogStore'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || ''
  let article
  try {
    article = await blogStore.get(slug)
  } catch (err) {
    throw toBlogHttpError(err)
  }
  if (!article || !article.published) {
    throw createError({ statusCode: 404, message: 'Articolo non trovato' })
  }
  return article
})
