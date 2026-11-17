export interface BlogArticle {
  slug: string
  title: string
  description: string
  eyebrow: string
  contentHtml: string
  published: boolean
  createdAt: string
  updatedAt: string
}

/** Articolo senza contenuto, usato negli elenchi. */
export type BlogArticleSummary = Omit<BlogArticle, 'contentHtml'>

/** Campi che si possono inviare in creazione. */
export interface BlogArticleCreateInput {
  title: string
  contentHtml: string
  slug?: string
  description?: string
  eyebrow?: string
  published?: boolean
}

/** Campi che si possono inviare in modifica (lo slug non cambia). */
export type BlogArticleUpdateInput = Partial<Omit<BlogArticleCreateInput, 'slug'>>

export interface BlogUploadResult {
  id: string
  url: string
}
