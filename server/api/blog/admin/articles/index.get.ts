import { requireBlogAdmin } from '../../../../utils/blogAuth'
import { blogStore, toBlogHttpError } from '../../../../utils/blogStore'

// Elenco admin: anche le bozze, ordinate per ultima modifica, senza HTML.
export default defineEventHandler(async (event) => {
  requireBlogAdmin(event)
  try {
    const articles = await blogStore.list({ sortBy: 'updatedAt' })
    return articles.map(({ contentHtml: _content, ...summary }) => summary)
  } catch (err) {
    throw toBlogHttpError(err)
  }
})
