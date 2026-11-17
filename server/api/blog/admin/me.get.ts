import { requireBlogAdmin } from '../../../utils/blogAuth'

// Risponde 200 se la sessione admin è valida, 401 altrimenti.
export default defineEventHandler((event) => {
  requireBlogAdmin(event)
  return { ok: true }
})
