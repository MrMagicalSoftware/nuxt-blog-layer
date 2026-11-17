import { fileURLToPath } from 'node:url'

// Progetto di prova: usa il layer esattamente come farebbe un sito reale.
export default defineNuxtConfig({
  extends: ['..'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  nitro: { preset: 'node-server' },
  runtimeConfig: {
    // Sempre .playground/data, sia con `npm run dev` sia con la build
    blog: { dataDir: fileURLToPath(new URL('./data', import.meta.url)) },
  },
})
