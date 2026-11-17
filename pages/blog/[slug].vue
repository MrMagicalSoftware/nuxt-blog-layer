<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)

const { data: article } = await useBlogArticle(slug)
if (!article.value) {
  // fatal solo nel browser: serve a mostrare la pagina d'errore durante la navigazione,
  // sul server la mostra comunque (e così non finisce uno stack trace nel log).
  throw createError({ statusCode: 404, message: 'Articolo non trovato', fatal: import.meta.client })
}

useBlogArticleSeo(article)
const formatDate = useBlogDate()
</script>

<template>
  <article v-if="article" class="nb-root nb-container nb-container--narrow nb-page">
    <NuxtLink to="/blog" class="nb-link nb-back">← Tutti gli articoli</NuxtLink>
    <header class="nb-page__header">
      <div class="nb-meta">
        <span v-if="article.eyebrow" class="nb-eyebrow">{{ article.eyebrow }}</span>
        <time :datetime="article.createdAt">{{ formatDate(article.createdAt) }}</time>
      </div>
      <h1 class="nb-h1">{{ article.title }}</h1>
      <p v-if="article.description" class="nb-lead">{{ article.description }}</p>
    </header>
    <BlogArticleContent :html="article.contentHtml" />
  </article>
</template>
