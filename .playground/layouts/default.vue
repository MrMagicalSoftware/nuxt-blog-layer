<template>
  <div>
    <nav style="display: flex; gap: 1rem; padding: 1rem 1.25rem; border-bottom: 1px solid #e4e4e7">
      <NuxtLink to="/">Home</NuxtLink>
      <NuxtLink to="/blog">Blog</NuxtLink>
      <NuxtLink to="/admin/blog">Admin</NuxtLink>
    </nav>
    <slot />
  </div>
</template>
