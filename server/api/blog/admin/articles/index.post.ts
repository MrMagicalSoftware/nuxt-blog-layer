import type { BlogArticleCreateInput } from '../../../../../types/blog'
import { requireBlogAdmin } from '../../../../utils/blogAuth'
import { blogStore, toBlogHttpError } from '../../../../utils/blogStore'

export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  const body = await readBody<BlogArticleCreateInput>(event)
  try {
    const article = await blogStore.create(body)
    setResponseStatus(event, 201)
    return article
  } catch (err) {
    throw toBlogHttpError(err)
  }
})
