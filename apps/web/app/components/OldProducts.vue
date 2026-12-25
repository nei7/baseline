<script setup lang="ts">
/**
 * Said above the products when not all of them came: what is there is the copy on the device. It is
 * good enough to look at in a shop, so it is said quietly, and not at all where the app has said
 * already that there is no connection.
 */
const props = defineProps<{
  /** Why they did not come, as the key of a text; null when they did. */
  problem: string | null
  /** Asks for them again. */
  refresh: () => Promise<void>
}>()

const { t } = useI18n()
const session = useSessionStore()

const asking = ref(false)
async function again() {
  asking.value = true
  await props.refresh()
  asking.value = false
}
</script>

<template>
  <UAlert
    v-if="problem && !session.stale"
    color="neutral"
    variant="subtle"
    icon="i-lucide-wifi-off"
    :title="t('products.old')"
    :description="t('products.oldWhy')"
    :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', loading: asking, onClick: again }]"
  />
</template>
