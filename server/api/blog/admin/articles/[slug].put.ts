import type { BlogArticleUpdateInput } from '../../../../../types/blog'
import { requireBlogAdmin } from '../../../../utils/blogAuth'
import { blogStore, toBlogHttpError } from '../../../../utils/blogStore'

export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  const slug = getRouterParam(event, 'slug') || ''
  const body = await readBody<BlogArticleUpdateInput>(event)
  try {
    return await blogStore.update(slug, body)
  } catch (err) {
    throw toBlogHttpError(err)
  }
})
