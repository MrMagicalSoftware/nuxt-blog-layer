import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { extname } from 'node:path'
import type { BlogUploadResult } from '../../../../types/blog'
import { requireBlogAdmin } from '../../../utils/blogAuth'
import { useBlogConfig } from '../../../utils/blogConfig'
import { BLOG_MEDIA_PREFIX, BLOG_MEDIA_TYPES, blogMediaPath } from '../../../utils/blogMedia'

export default defineEventHandler(async (event): Promise<BlogUploadResult> => {
  requireBlogAdmin(event)
  const { maxUploadBytes, mediaDir } = useBlogConfig()
  const tooLarge = () =>
    createError({
      statusCode: 413,
      message: `File troppo grande (massimo ${Math.round(maxUploadBytes / 1024 / 1024)} MB)`,
    })

  // Controllo preventivo prima di leggere tutto il corpo in memoria.
  const declared = Number(getRequestHeader(event, 'content-length') || 0)
  if (declared > maxUploadBytes + 64 * 1024) throw tooLarge()

  const parts = await readMultipartFormData(event)
  const file = parts?.find((p) => p.name === 'file')
  if (!file?.data?.length) {
    throw createError({ statusCode: 400, message: 'Nessun file ricevuto' })
  }
  if (file.data.length > maxUploadBytes) throw tooLarge()

  const ext = extname(file.filename || '').toLowerCase()
  if (!BLOG_MEDIA_TYPES[ext]) {
    throw createError({
      statusCode: 415,
      message: `Tipo di file non consentito (${ext || 'senza estensione'})`,
    })
  }

  const id = randomUUID()
  const name = `${id}${ext}`
  await fs.mkdir(mediaDir, { recursive: true })
  await fs.writeFile(blogMediaPath(name), file.data)

  return { id, url: `${BLOG_MEDIA_PREFIX}/${name}` }
})
