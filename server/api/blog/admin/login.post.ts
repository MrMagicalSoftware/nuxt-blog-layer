import {
  assertBlogLoginAllowed,
  checkBlogAdminPassword,
  registerBlogLoginFailure,
  resetBlogLoginFailures,
  startBlogAdminSession,
} from '../../../utils/blogAuth'
import { useBlogConfig } from '../../../utils/blogConfig'

export default defineEventHandler(async (event) => {
  if (!useBlogConfig().adminPassword) {
    throw createError({
      statusCode: 500,
      message: 'NUXT_BLOG_ADMIN_PASSWORD non configurata sul server',
    })
  }

  assertBlogLoginAllowed(event)

  const body = await readBody<{ password?: unknown }>(event).catch(() => null)
  if (!checkBlogAdminPassword(body?.password)) {
    registerBlogLoginFailure(event)
    throw createError({ statusCode: 401, message: 'Password non corretta' })
  }

  resetBlogLoginFailures(event)
  startBlogAdminSession(event)
  return { ok: true }
})
