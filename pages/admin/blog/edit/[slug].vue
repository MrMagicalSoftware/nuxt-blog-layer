<script setup lang="ts">
definePageMeta({ layout: 'blog-admin', middleware: 'blog-admin' })

const route = useRoute()
const slug = String(route.params.slug)
const admin = useBlogAdmin()

const { data: article, error } = await useAsyncData(`blog-admin-article-${slug}`, () => admin.get(slug))

useSeoMeta({
  title: () => (article.value ? `Modifica: ${article.value.title}` : 'Modifica articolo'),
  robots: 'noindex, nofollow',
})
</script>

<template>
  <div v-if="error || !article" class="nb-stack">
    <p class="nb-alert nb-alert--danger">{{ blogErrorMessage(error, 'Articolo non trovato.') }}</p>
    <NuxtLink to="/admin/blog" class="nb-btn nb-btn--ghost">← Elenco articoli</NuxtLink>
  </div>
  <!-- key: un nuovo form (e un nuovo editor) per ogni articolo -->
  <BlogArticleEditorForm v-else :key="article.slug" :article="article" />
</template>
