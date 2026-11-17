import { endBlogAdminSession } from '../../../utils/blogAuth'

export default defineEventHandler((event) => {
  endBlogAdminSession(event)
  return { ok: true }
})
