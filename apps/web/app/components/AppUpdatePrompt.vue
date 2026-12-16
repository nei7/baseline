<script setup lang="ts">
/**
 * Tells the person when a new version of the app is waiting, and applies it only when they ask.
 * Renders nothing itself; the message is a toast.
 */
const { t } = useI18n()
const toast = useToast()
const { $pwa } = useNuxtApp()

watch(
  () => $pwa?.needRefresh ?? false,
  (waiting) => {
    if (!waiting) return
    toast.add({
      id: 'pwa-update',
      title: t('pwa.updateTitle'),
      description: t('pwa.updateBody'),
      icon: 'i-lucide-refresh-cw',
      // Stays until it is answered.
      duration: 0,
      actions: [{ label: t('pwa.updateAction'), onClick: () => void $pwa?.updateServiceWorker(true) }]
    })
  },
  { immediate: true }
)
</script>

<template>
  <span hidden />
</template>
