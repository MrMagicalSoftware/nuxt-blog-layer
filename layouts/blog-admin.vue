<script setup lang="ts">
const route = useRoute()
const admin = useBlogAdmin()
const isLogin = computed(() => route.path.startsWith('/admin/blog/login'))

async function logout() {
  await admin.logout().catch(() => undefined)
  await navigateTo('/admin/blog/login')
}
</script>

<template>
  <div class="nb-root nb-admin">
    <header v-if="!isLogin" class="nb-admin__bar">
      <NuxtLink to="/admin/blog" class="nb-admin__brand">Blog · area admin</NuxtLink>
      <nav class="nb-admin__nav">
        <a href="/blog" target="_blank" rel="noopener" class="nb-link">Vedi blog ↗</a>
        <button type="button" class="nb-btn nb-btn--ghost nb-btn--sm" @click="logout">Esci</button>
      </nav>
    </header>
    <main class="nb-admin__main">
      <slot />
    </main>
  </div>
</template>
