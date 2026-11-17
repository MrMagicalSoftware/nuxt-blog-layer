<script setup lang="ts">
definePageMeta({ layout: 'blog-admin', middleware: 'blog-admin' })
useSeoMeta({ title: 'Articoli del blog', robots: 'noindex, nofollow' })

const admin = useBlogAdmin()
const formatDate = useBlogDate()

const { data: articles, refresh, error: loadError } = await useAsyncData(
  'blog-admin-articles',
  () => admin.list(),
  { default: () => [] },
)

const search = ref('')
const status = ref<'all' | 'published' | 'draft'>('all')
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (articles.value || []).filter(
    (a) =>
      (status.value === 'all' || (status.value === 'published') === a.published) &&
      (!q || a.title.toLowerCase().includes(q) || a.slug.includes(q)),
  )
})
const counts = computed(() => {
  const all = articles.value || []
  return { all: all.length, published: all.filter((a) => a.published).length }
})

const busy = ref<string | null>(null)
const error = ref('')

async function togglePublished(slug: string, published: boolean) {
  busy.value = slug
  error.value = ''
  try {
    await admin.update(slug, { published })
    await refresh()
  } catch (err) {
    error.value = blogErrorMessage(err, 'Aggiornamento non riuscito.')
  } finally {
    busy.value = null
  }
}

async function remove(slug: string, title: string) {
  if (!confirm(`Eliminare "${title}"? L’operazione non è reversibile.`)) return
  busy.value = slug
  error.value = ''
  try {
    await admin.remove(slug)
    await refresh()
  } catch (err) {
    error.value = blogErrorMessage(err, 'Eliminazione non riuscita.')
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="nb-stack">
    <div class="nb-toolbar">
      <div>
        <p class="nb-eyebrow">Gestione blog</p>
        <h1 class="nb-h2">Articoli</h1>
        <p class="nb-hint">{{ counts.all }} totali · {{ counts.published }} pubblicati · {{ counts.all - counts.published }} bozze</p>
      </div>
      <NuxtLink to="/admin/blog/new" class="nb-btn nb-btn--primary">+ Nuovo articolo</NuxtLink>
    </div>

    <div class="nb-filters">
      <input v-model="search" type="search" class="nb-input" placeholder="Cerca per titolo o slug…" />
      <select v-model="status" class="nb-input nb-input--auto">
        <option value="all">Tutti</option>
        <option value="published">Pubblicati</option>
        <option value="draft">Bozze</option>
      </select>
    </div>

    <p v-if="loadError" class="nb-alert nb-alert--danger">{{ blogErrorMessage(loadError, 'Impossibile caricare gli articoli.') }}</p>
    <p v-if="error" class="nb-alert nb-alert--danger" role="alert">{{ error }}</p>

    <div class="nb-table">
      <p v-if="!filtered.length" class="nb-empty">
        {{ articles?.length ? 'Nessun articolo corrisponde alla ricerca.' : 'Nessun articolo ancora. Crea il primo.' }}
      </p>
      <div v-for="a in filtered" :key="a.slug" class="nb-row">
        <div class="nb-row__main">
          <NuxtLink :to="`/admin/blog/edit/${a.slug}`" class="nb-row__title">{{ a.title }}</NuxtLink>
          <p class="nb-hint">
            <span :class="['nb-badge', a.published ? 'nb-badge--ok' : '']">
              {{ a.published ? 'Pubblicato' : 'Bozza' }}
            </span>
            /blog/{{ a.slug }} · modificato {{ formatDate(a.updatedAt, { dateStyle: 'medium', timeStyle: 'short' }) }}
          </p>
        </div>
        <div class="nb-row__actions">
          <NuxtLink :to="`/admin/blog/edit/${a.slug}`" class="nb-btn nb-btn--ghost nb-btn--sm">Modifica</NuxtLink>
          <button
            type="button"
            class="nb-btn nb-btn--ghost nb-btn--sm"
            :disabled="busy === a.slug"
            @click="togglePublished(a.slug, !a.published)"
          >
            {{ a.published ? 'Metti in bozza' : 'Pubblica' }}
          </button>
          <a v-if="a.published" :href="`/blog/${a.slug}`" target="_blank" rel="noopener" class="nb-btn nb-btn--ghost nb-btn--sm">Vedi ↗</a>
          <button
            type="button"
            class="nb-btn nb-btn--danger nb-btn--sm"
            :disabled="busy === a.slug"
            @click="remove(a.slug, a.title)"
          >
            Elimina
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
