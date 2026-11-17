<script setup lang="ts">
const { blog } = useAppConfig()
const { data: articles } = await useBlogArticles()

useSeoMeta({
  title: blog.title,
  description: blog.description || undefined,
  ogTitle: blog.title,
  ogDescription: blog.description || undefined,
})
</script>

<template>
  <div class="nb-root nb-container nb-page">
    <header class="nb-page__header">
      <h1 class="nb-h1">{{ blog.title }}</h1>
      <p v-if="blog.description" class="nb-lead">{{ blog.description }}</p>
    </header>
    <BlogArticleList :articles="articles || []" />
  </div>
</template>
