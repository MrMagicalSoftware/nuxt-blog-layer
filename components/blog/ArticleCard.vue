<script setup lang="ts">
import type { BlogArticleSummary } from '../../types/blog'

const props = defineProps<{
  article: BlogArticleSummary
  /** Link alternativo (default /blog/<slug>) */
  to?: string
}>()

const formatDate = useBlogDate()
</script>

<template>
  <NuxtLink :to="props.to || `/blog/${article.slug}`" class="nb-card nb-card--link">
    <div class="nb-meta">
      <span v-if="article.eyebrow" class="nb-eyebrow">{{ article.eyebrow }}</span>
      <time :datetime="article.createdAt">{{ formatDate(article.createdAt) }}</time>
    </div>
    <h2 class="nb-card__title">{{ article.title }}</h2>
    <p v-if="article.description" class="nb-card__text">{{ article.description }}</p>
  </NuxtLink>
</template>
