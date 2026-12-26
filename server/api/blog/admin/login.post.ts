import { checkBlogAdminPassword, countBlogLoginAttempt, startBlogAdminSession } from '../../../utils/blogAuth'
import { useBlogConfig } from '../../../utils/blogConfig'

export default defineEventHandler(async (event) => {
  if (!useBlogConfig().adminPassword) {
    throw createError({
      statusCode: 500,
      message: 'NUXT_BLOG_ADMIN_PASSWORD non configurata sul server',
    })
  }

  // Contato prima di leggere la password: vale anche per le richieste mandate tutte insieme
  const attempt = countBlogLoginAttempt(event)

  const body = await readBody<{ password?: unknown }>(event).catch(() => null)
  if (!checkBlogAdminPassword(body?.password)) {
    throw createError({ statusCode: 401, message: 'Password non corretta' })
  }

  attempt.succeeded()
  startBlogAdminSession(event)
  return { ok: true }
})
