<script setup lang="ts">
/** The timers of the kitchen, above the tab bar on every screen. The one place that counts them down and rings. */
const { t } = useI18n()
const kitchen = useKitchenTimers()

const now = useTimestamp({ interval: 250 })
const rows = computed(() =>
  kitchen.timers.value
    .map(timer => ({ ...timer, left: Math.max(0, Math.ceil((timer.endsAt - now.value) / 1000)) }))
    .sort((a, b) => a.endsAt - b.endsAt)
)

/** Rings when a timer runs out, and again every few seconds for a while: a pot is louder than a phone. */
const REPEAT_MS = 5000
const REPEATS = 12
const over = computed(() => rows.value.filter(row => row.left === 0).map(row => row.id).join())
let ringsLeft = 0
const ringing = useIntervalFn(() => {
  if (ringsLeft-- > 0) kitchen.ring()
  else ringing.pause()
}, REPEAT_MS, { immediate: false })

watch(over, (ids, before = '') => {
  if (ids === '') return ringing.pause()
  // One was switched off and nothing new ran out: the others keep their own pace.
  if (ids.split(',').every(id => before.split(',').includes(id))) return
  kitchen.ring()
  ringsLeft = REPEATS
  ringing.resume()
}, { immediate: true })
</script>

<template>
  <section
    v-if="rows.length > 0"
    :aria-label="t('recipes.timers.label')"
    class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:bottom-4 lg:left-60"
  >
    <ul class="mx-auto max-h-[40dvh] max-w-3xl divide-y divide-default overflow-y-auto rounded-lg border border-default bg-default/95 px-4 shadow-lg backdrop-blur">
      <li
        v-for="row in rows"
        :key="row.id"
        class="flex items-center gap-2 py-2"
      >
        <NuxtLink
          :to="row.to"
          class="min-w-0 flex-1 focus-visible:outline-3 focus-visible:outline-primary/40"
        >
          <span class="block truncate text-xs text-muted">{{ row.label }}</span>
          <span
            class="block text-xl leading-tight font-semibold text-highlighted tabular-nums"
            :role="row.left === 0 ? 'alert' : 'timer'"
          >{{ row.left === 0 ? t('recipes.timers.over') : formatClock(row.left) }}</span>
        </NuxtLink>
        <UButton
          :label="t('recipes.timers.more')"
          :aria-label="t('recipes.timers.moreLabel', { name: row.label })"
          color="neutral"
          variant="soft"
          @click="kitchen.add(row.id, 60)"
        />
        <UButton
          :label="t('recipes.timers.stop')"
          :aria-label="t('recipes.timers.stopLabel', { name: row.label })"
          :color="row.left === 0 ? 'primary' : 'neutral'"
          :variant="row.left === 0 ? 'solid' : 'ghost'"
          @click="kitchen.stop(row.id)"
        />
      </li>
    </ul>
  </section>
</template>
