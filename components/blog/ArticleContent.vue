<script setup lang="ts">
// Corpo HTML dell'articolo, con stile tipografico .nb-prose.
// Il contenuto arriva solo dall'area admin (utente fidato), per questo v-html.
defineProps<{ html: string }>()
</script>

<template>
  <div class="nb-prose" v-html="html" />
</template>
