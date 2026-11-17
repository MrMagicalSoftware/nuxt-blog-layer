// Protegge le pagine admin: usare con definePageMeta({ middleware: 'blog-admin' }).
export default defineNuxtRouteMiddleware(async (to) => {
  const loggedIn = await useBlogAdmin().isLoggedIn()
  if (!loggedIn) {
    return navigateTo({ path: '/admin/blog/login', query: { redirect: to.fullPath } })
  }
})
