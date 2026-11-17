// Valori di default. Il progetto che usa il layer li sovrascrive
// nel proprio app.config.ts, ad esempio:
//
//   export default defineAppConfig({
//     blog: { title: 'Il nostro blog', publisherName: 'Acme S.r.l.' },
//   })
export default defineAppConfig({
  blog: {
    /** Titolo della pagina /blog */
    title: 'Blog',
    /** Sottotitolo / meta description della pagina /blog */
    description: '',
    /** Nome dell'organizzazione che pubblica (JSON-LD author/publisher) */
    publisherName: '',
    /** Locale per formattare le date */
    locale: 'it-IT',
    /** Fuso orario delle date (fisso, così server e browser mostrano la stessa data) */
    timeZone: 'Europe/Rome',
    /** Etichetta proposta per i nuovi articoli */
    defaultEyebrow: 'RISORSE',
    /** Lingua dell'interfaccia dell'editor: 'en-US' o 'zh-CN' */
    editorLocale: 'en-US' as 'en-US' | 'zh-CN',
    /** Altezza dell'editor nell'area admin */
    editorHeight: '640px',
  },
})
