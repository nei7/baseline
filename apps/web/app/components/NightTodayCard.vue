<script setup lang="ts">
/**
 * Last night on the first screen, when a strap measured one. The number stands next to what is
 * usual for the same person; the app does not say whether it is good.
 */
const props = defineProps<{ date: string }>()

const { t } = useI18n()
const store = useNightsStore()

const night = computed(() => store.nightOf(props.date))
const usual = computed(() => night.value && usualOf(store.nights, night.value, 'asleep', store.trackers))
const rest = computed(() => {
  const { restingHr = null, hrvMs = null } = night.value ?? {}
  return [
    ...(restingHr === null ? [] : [`${t('nights.metrics.restingHr')} ${nightText('restingHr', restingHr)}`]),
    ...(hrvMs === null ? [] : [`${t('nights.short.hrv')} ${nightText('hrv', hrvMs)}`])
  ]
})
</script>

<template>
  <UCard v-if="night">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ t('nights.last') }}: {{ nightText('asleep', night.asleepMin) }}
        </h2>
        <p
          v-if="usual"
          class="mt-0.5 text-sm text-muted"
        >
          {{ t('nights.usual', { range: usualText('asleep', usual) }) }}
        </p>
        <p
          v-if="rest.length > 0"
          class="mt-0.5 text-sm text-muted"
        >
          {{ rest.join(' · ') }}
        </p>
      </div>
      <UButton
        to="/mind/sleep"
        :label="t('nights.open')"
        :aria-label="t('nights.openLabel')"
        color="neutral"
        variant="outline"
        class="shrink-0"
      />
    </div>
  </UCard>
</template>
