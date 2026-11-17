<script setup lang="ts">
definePageMeta({ layout: 'blog-admin' })
useSeoMeta({ title: 'Accesso area admin', robots: 'noindex, nofollow' })

const route = useRoute()
const admin = useBlogAdmin()
const password = ref('')
const error = ref('')
const loading = ref(false)

// Torna alla pagina richiesta prima del login (solo pagine admin del blog).
function target() {
  const r = String(route.query.redirect || '')
  return r.startsWith('/admin/blog') && !r.startsWith('/admin/blog/login') ? r : '/admin/blog'
}

onMounted(async () => {
  if (await admin.isLoggedIn()) await navigateTo(target(), { replace: true })
})

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await admin.login(password.value)
    await navigateTo(target(), { replace: true })
  } catch (err) {
    error.value = blogErrorMessage(err, 'Accesso non riuscito.')
    password.value = ''
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="nb-center">
    <form class="nb-card nb-login" @submit.prevent="submit">
      <p class="nb-eyebrow">Area riservata</p>
      <h1 class="nb-h2">Accedi alla gestione del blog</h1>
      <label class="nb-field">
        <span class="nb-label">Password</span>
        <input
          v-model="password"
          type="password"
          class="nb-input"
          autocomplete="current-password"
          required
          autofocus
        />
      </label>
      <p v-if="error" class="nb-alert nb-alert--danger" role="alert">{{ error }}</p>
      <button type="submit" class="nb-btn nb-btn--primary nb-btn--block" :disabled="loading">
        {{ loading ? 'Accesso in corso…' : 'Accedi' }}
      </button>
    </form>
  </div>
</template>
