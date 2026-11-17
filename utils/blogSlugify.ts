/**
 * Trasforma un testo in uno slug URL: "Città & Sicurezza!" -> "citta-sicurezza".
 * Usata sia dall'editor (anteprima) sia dal server (valore definitivo).
 */
export function blogSlugify(text: string, maxLength = 200) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, maxLength)
    .replace(/-+$/, '')
}
