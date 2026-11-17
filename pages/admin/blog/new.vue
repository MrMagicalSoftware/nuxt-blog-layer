<script setup lang="ts">
definePageMeta({ layout: 'blog-admin', middleware: 'blog-admin' })
useSeoMeta({ title: 'Nuovo articolo', robots: 'noindex, nofollow' })
</script>

<template>
  <BlogArticleEditorForm />
</template>
