<script setup lang="ts">
import { defineAsyncComponent, h, shallowRef } from 'vue'

// Wrapper di Umo Editor. L'editor (JS + CSS, qualche MB) viene scaricato
// solo quando questo componente viene mostrato, non nel resto del sito.

const props = withDefaults(
  defineProps<{
    /** HTML iniziale */
    content?: string
    /** Chiave univoca (es. slug): Umo la usa per le sue preferenze locali */
    editorKey: string
    placeholder?: string
    height?: string
  }>(),
  { content: '', placeholder: 'Scrivi qui il contenuto dell’articolo…', height: undefined },
)

const emit = defineEmits<{
  /** Ctrl/Cmd+S o pulsante "salva" dell'editor */
  save: []
  /** Un file è stato tolto dal testo (va cancellato solo dopo il salvataggio) */
  'file-delete': [url: string]
}>()

const UmoEditor = defineAsyncComponent({
  loader: async () => {
    const [mod] = await Promise.all([import('@umoteam/editor'), import('@umoteam/editor/style')])
    return mod.UmoEditor
  },
  loadingComponent: { render: () => h('div', { class: 'nb-editor__loading' }, 'Caricamento editor…') },
  errorComponent: {
    render: () => h('div', { class: 'nb-editor__loading nb-text-danger' }, 'Impossibile caricare l’editor.'),
  },
  delay: 0,
})

const { blog } = useAppConfig()
const admin = useBlogAdmin()
const editorRef = shallowRef<any>(null)
let silentSave = false

const editorKey = `nuxt-blog-${props.editorKey}`
const smallScreen = window.matchMedia('(max-width: 767px)').matches

// Sul telefono la pagina A4 (21 cm) non entra e il testo resta tagliato: si parte dalla vista "web",
// che occupa la larghezza disponibile. Umo legge la vista da localStorage (se manca usa sempre "page"),
// quindi la si imposta lì, solo se l'utente non ne ha già scelta una.
try {
  const layoutKey = `umo-editor:${editorKey}:layout`
  if (smallScreen && localStorage.getItem(layoutKey) === null) {
    localStorage.setItem(layoutKey, 'web')
  }
} catch {
  // localStorage non disponibile: resta la vista predefinita
}

const options = {
  editorKey,
  locale: blog.editorLocale,
  document: {
    content: props.content,
    placeholder: props.placeholder,
    // Il salvataggio automatico di Umo chiamerebbe onSave ogni 5 minuti:
    // non vogliamo salvare (e magari pubblicare) modifiche non confermate.
    autoSave: { enabled: false },
  },
  toolbar: {
    defaultMode: 'ribbon',
    menus: ['base', 'insert', 'table', 'tools'],
  },
  // Margini da documento Word (3,18 cm per lato): sul telefono lascerebbero al testo pochi centimetri.
  // Riguardano solo la visualizzazione nell'editor, non l'HTML salvato.
  ...(smallScreen && {
    page: { defaultMargin: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5 } },
  }),
  async onSave() {
    if (!silentSave) emit('save')
    return true
  },
  async onFileUpload(file: File) {
    const res = await admin.uploadMedia(file)
    return { id: res.id, url: res.url }
  },
  onFileDelete(_id: string, url: string) {
    if (url) emit('file-delete', url)
  },
}

defineExpose({
  /** HTML attuale dell'editor ('' se non è ancora pronto). */
  getHTML(): string {
    try {
      return editorRef.value?.getHTML?.() ?? ''
    } catch {
      return ''
    }
  },
  /** Da chiamare dopo un salvataggio riuscito: azzera l'avviso "modifiche non salvate". */
  async markSaved() {
    if (!editorRef.value?.saveContent) return
    silentSave = true
    try {
      await editorRef.value.saveContent(false)
    } catch {
      // non bloccante
    } finally {
      silentSave = false
    }
  },
})
</script>

<template>
  <div class="nb-editor" :style="{ height: height || blog.editorHeight }">
    <UmoEditor ref="editorRef" v-bind="options" />
  </div>
</template>
