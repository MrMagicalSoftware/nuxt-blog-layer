<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { BlogArticle } from '../../types/blog'

// Form completo di creazione/modifica articolo.
// Senza `article` crea un nuovo articolo, con `article` lo modifica.

const props = defineProps<{ article?: BlogArticle | null }>()
const emit = defineEmits<{ saved: [article: BlogArticle]; deleted: [slug: string] }>()

const { blog } = useAppConfig()
const admin = useBlogAdmin()
const formatDate = useBlogDate()

const current = ref<BlogArticle | null>(props.article ?? null)
const isEdit = !!current.value

const form = reactive({
  title: current.value?.title ?? '',
  slug: current.value?.slug ?? '',
  eyebrow: current.value?.eyebrow ?? blog.defaultEyebrow,
  description: current.value?.description ?? '',
  published: current.value?.published ?? false,
})

// In creazione lo slug segue il titolo finché l'utente non lo modifica a mano.
const slugEdited = ref(false)
watch(
  () => form.title,
  (title) => {
    if (!isEdit && !slugEdited.value) form.slug = blogSlugify(title)
  },
)
function onSlugInput() {
  slugEdited.value = form.slug !== ''
}

const editor = ref<{ getHTML: () => string; markSaved: () => Promise<void> } | null>(null)
const saving = ref(false)
const deleting = ref(false)
const error = ref('')
const savedAt = ref<string | null>(null)

// File tolti dal testo: li cancelliamo solo dopo un salvataggio riuscito,
// così annullare le modifiche non lascia immagini rotte.
const removedMedia = new Set<string>()
async function cleanupRemovedMedia(savedHtml: string) {
  const urls = [...removedMedia]
  removedMedia.clear()
  await Promise.all(
    urls
      .filter((url) => !savedHtml.includes(url.split('/').pop() || url))
      .map((url) => admin.deleteMedia(url).catch(() => undefined)),
  )
}

async function save() {
  if (saving.value || deleting.value) return
  error.value = ''

  if (!form.title.trim()) {
    error.value = 'Il titolo è obbligatorio.'
    return
  }
  const contentHtml = editor.value?.getHTML() || ''
  if (!contentHtml) {
    error.value = 'L’editor non è ancora pronto, riprova tra un istante.'
    return
  }

  saving.value = true
  try {
    const fields = {
      title: form.title,
      eyebrow: form.eyebrow,
      description: form.description,
      published: form.published,
      contentHtml,
    }

    const saved = isEdit
      ? await admin.update(current.value!.slug, fields)
      : await admin.create({ ...fields, slug: form.slug || undefined })

    await editor.value?.markSaved()
    await cleanupRemovedMedia(saved.contentHtml)
    current.value = saved
    savedAt.value = formatDate(saved.updatedAt, { timeStyle: 'short' })
    emit('saved', saved)

    if (!isEdit) {
      await navigateTo(`/admin/blog/edit/${saved.slug}`, { replace: true })
    }
  } catch (err) {
    error.value = blogErrorMessage(err, 'Errore durante il salvataggio.')
  } finally {
    saving.value = false
  }
}

async function removeArticle() {
  if (!current.value) return
  if (!confirm(`Eliminare "${current.value.title}"? L’operazione non è reversibile.`)) return
  deleting.value = true
  error.value = ''
  try {
    await admin.remove(current.value.slug)
    emit('deleted', current.value.slug)
    await navigateTo('/admin/blog')
  } catch (err) {
    error.value = blogErrorMessage(err, 'Errore durante l’eliminazione.')
    deleting.value = false
  }
}

// Ctrl/Cmd+S salva anche quando il cursore è fuori dall'editor.
function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    save()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="nb-stack">
    <div class="nb-toolbar">
      <div>
        <p class="nb-eyebrow">{{ isEdit ? 'Modifica articolo' : 'Nuovo articolo' }}</p>
        <h1 class="nb-h2">{{ isEdit ? form.title || 'Senza titolo' : 'Scrivi un nuovo articolo' }}</h1>
      </div>
      <NuxtLink to="/admin/blog" class="nb-btn nb-btn--ghost">← Elenco articoli</NuxtLink>
    </div>

    <div class="nb-grid-2">
      <label class="nb-field">
        <span class="nb-label">Titolo</span>
        <input v-model="form.title" type="text" class="nb-input" maxlength="300" required />
      </label>

      <label class="nb-field">
        <span class="nb-label">
          Indirizzo (slug){{ isEdit ? ' — non modificabile' : '' }}
        </span>
        <input
          v-model="form.slug"
          type="text"
          class="nb-input"
          :disabled="isEdit"
          placeholder="generato dal titolo"
          @input="onSlugInput"
        />
        <span class="nb-hint">/blog/{{ (isEdit ? form.slug : blogSlugify(form.slug)) || '…' }}</span>
      </label>

      <label class="nb-field">
        <span class="nb-label">Etichetta (categoria)</span>
        <input v-model="form.eyebrow" type="text" class="nb-input" maxlength="80" placeholder="es. GUIDE" />
      </label>

      <label class="nb-check">
        <input v-model="form.published" type="checkbox" />
        <span>Pubblicato (visibile sul sito)</span>
      </label>
    </div>

    <label class="nb-field">
      <span class="nb-label">
        Descrizione breve — usata nell’elenco e come meta description
        <span class="nb-hint">({{ form.description.length }}/160 consigliati)</span>
      </span>
      <textarea v-model="form.description" rows="2" class="nb-input" maxlength="1000" />
    </label>

    <div class="nb-field">
      <span class="nb-label">Contenuto</span>
      <BlogRichEditor
        ref="editor"
        :editor-key="current?.slug || 'new'"
        :content="current?.contentHtml || ''"
        @save="save"
        @file-delete="(url) => removedMedia.add(url)"
      />
    </div>

    <p v-if="error" class="nb-alert nb-alert--danger" role="alert">{{ error }}</p>

    <div class="nb-actions">
      <button type="button" class="nb-btn nb-btn--primary" :disabled="saving || deleting" @click="save">
        {{ saving ? 'Salvataggio…' : 'Salva' }}
      </button>
      <span v-if="savedAt && !saving" class="nb-hint">Salvato alle {{ savedAt }}</span>
      <span class="nb-spacer" />
      <a
        v-if="current?.published"
        :href="`/blog/${current.slug}`"
        target="_blank"
        rel="noopener"
        class="nb-btn nb-btn--ghost"
      >
        Vedi pagina ↗
      </a>
      <button
        v-if="isEdit"
        type="button"
        class="nb-btn nb-btn--danger"
        :disabled="saving || deleting"
        @click="removeArticle"
      >
        {{ deleting ? 'Eliminazione…' : 'Elimina' }}
      </button>
    </div>
  </div>
</template>
