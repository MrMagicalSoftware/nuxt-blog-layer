import { blogStore, toBlogHttpError } from '../../../utils/blogStore'

// Elenco pubblico: solo articoli pubblicati, senza il contenuto HTML.
export default defineEventHandler(async () => {
  try {
    const articles = await blogStore.list({ publishedOnly: true })
    return articles.map(({ contentHtml: _content, ...summary }) => summary)
  } catch (err) {
    throw toBlogHttpError(err)
  }
})
