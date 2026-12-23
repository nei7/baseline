<script setup lang="ts">
/** The steps of today on the first screen, when something counts them. Nothing is said about how many there are: an aim the person set for them stands in AimsTodayCard. */
const props = defineProps<{ date: string }>()

const { t } = useI18n()
const store = useSignalsStore()
const { trackers } = storeToRefs(useNightsStore())
const momentText = useMomentText()

const steps = computed(() => store.stepsOf(props.date))
const from = computed(() => namesOf(trackers.value, steps.value?.trackers ?? []).join(', '))
/** Today is not over, so it matters up to when they are counted. */
const asOf = computed(() => trackers.value.filter(({ id }) => steps.value?.trackers.includes(id)).flatMap(({ syncedAt }) => syncedAt ?? []).sort().at(-1) ?? null)
</script>

<template>
  <UCard v-if="steps">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted tabular-nums">
          {{ t('signals.steps.title') }}: {{ formatDecimal(steps.total, 0) }}
        </h2>
        <p
          v-if="from"
          class="mt-0.5 text-sm wrap-anywhere text-muted"
        >
          {{ from }}
        </p>
        <p
          v-if="asOf"
          class="mt-0.5 text-sm text-muted"
        >
          {{ t('signals.asOf', { when: momentText(asOf) }) }}
        </p>
      </div>
      <UButton
        to="/mind/signals"
        :label="t('signals.open')"
        :aria-label="t('signals.openLabel')"
        color="neutral"
        variant="outline"
        class="shrink-0"
      />
    </div>
  </UCard>
</template>
