<script setup lang="ts">
import { pl } from '@nuxt/ui/locale'

// Toasts come in at the top: at the bottom they would cover the tab bar of a phone.
const toaster = { position: 'top-center' } as const
</script>

<template>
  <UApp
    :locale="pl"
    :toaster="toaster"
  >
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <AppUpdatePrompt />
  </UApp>
</template>
