<script setup lang="ts">
import type { BlogArticleSummary } from '../../types/blog'

defineProps<{
  articles: BlogArticleSummary[]
  emptyText?: string
}>()
</script>

<template>
  <div class="nb-list">
    <p v-if="!articles.length" class="nb-empty">{{ emptyText || 'Nessun articolo pubblicato.' }}</p>
    <template v-for="article in articles" :key="article.slug">
      <!-- slot "item" per personalizzare la card mantenendo l'elenco -->
      <slot name="item" :article="article">
        <BlogArticleCard :article="article" />
      </slot>
    </template>
  </div>
</template>
