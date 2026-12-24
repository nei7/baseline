<script setup lang="ts">
/**
 * The time on the phone and the time coding of today so far, on the first screen, with the way to
 * the page „Czas”. Somebody whose phone sends nothing and who has not linked WakaTime has neither,
 * and no card. Nothing is said about how much it is.
 */
const props = defineProps<{ date: string }>()

const { t } = useI18n()
const store = useTimeStore()

const load = () => void store.loadDay(props.date)
onMounted(load)
watch(() => props.date, load)
// Both grow through the day.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') load()
})

/** Today is not over, so each says up to when it was read. */
const lines = computed(() =>
  todayLines(store.days[props.date] ?? null).map(({ kind, text, asOf }) => ({ kind, text: [t(`time.today.${kind}`, { time: text }), ...(asOf ? [t('time.today.asOf', { time: asOf })] : [])].join(' · ') }))
)
</script>

<template>
  <UCard v-if="lines.length > 0">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ t('time.title') }}
        </h2>
        <p
          v-for="line in lines"
          :key="line.kind"
          class="mt-0.5 text-sm text-muted tabular-nums"
        >
          {{ line.text }}
        </p>
      </div>
      <UButton
        to="/mind/time"
        :label="t('time.open')"
        :aria-label="t('time.openLabel')"
        color="neutral"
        variant="outline"
        class="shrink-0"
      />
    </div>
  </UCard>
</template>
