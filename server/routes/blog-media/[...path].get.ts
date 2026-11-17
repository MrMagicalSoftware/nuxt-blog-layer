import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { BLOG_MEDIA_TYPES, blogMediaPath, isBlogMediaName } from '../../utils/blogMedia'

// Serve i file caricati dall'editor. Supporta le richieste "Range",
// necessarie perché Safari/iOS riproducano i video.
export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'path') || ''
  const type = BLOG_MEDIA_TYPES[extname(name).toLowerCase()]
  if (!isBlogMediaName(name) || !type) {
    throw createError({ statusCode: 404, message: 'File non trovato' })
  }

  const filePath = blogMediaPath(name)
  let size: number
  try {
    const info = await stat(filePath)
    if (!info.isFile()) throw new Error('not a file')
    size = info.size
  } catch {
    throw createError({ statusCode: 404, message: 'File non trovato' })
  }

  setResponseHeaders(event, {
    'Content-Type': type.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': type.inline ? 'inline' : `attachment; filename="${name}"`,
  })

  const range = getRequestHeader(event, 'range')
  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim())
  if (match && (match[1] || match[2])) {
    let start: number
    let end: number
    if (match[1]) {
      start = Number(match[1])
      end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
    } else {
      // "bytes=-500" = ultimi 500 byte
      start = Math.max(size - Number(match[2]), 0)
      end = size - 1
    }
    if (start > end || start >= size) {
      setResponseStatus(event, 416)
      setResponseHeader(event, 'Content-Range', `bytes */${size}`)
      return ''
    }
    setResponseStatus(event, 206)
    setResponseHeaders(event, {
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
    })
    if (event.method === 'HEAD') return ''
    return sendStream(event, createReadStream(filePath, { start, end }))
  }

  setResponseHeader(event, 'Content-Length', size)
  if (event.method === 'HEAD') return ''
  return sendStream(event, createReadStream(filePath))
})
