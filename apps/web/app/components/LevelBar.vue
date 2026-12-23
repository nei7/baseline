<script setup lang="ts">
import type { StressDay } from '@baseline/shared'

/**
 * The time of a day at each level of the stress of the body as one bar, the lowest level first, and
 * with `legend` the same as a list with the time at each. The levels have an order, so the bar and
 * the list keep it: where a part lies is the second sign next to its colour. Colour fills the marks
 * only; names and times are in the colours of text.
 */
const props = defineProps<{
  stress: Pick<StressDay, 'lowMin' | 'midMin' | 'highMin'>
  /** Left out where the bar stands under a number, as on the first screen. */
  legend?: boolean
}>()

const { t } = useI18n()

const parts = computed(() => stressParts(props.stress).map(part => ({ ...part, name: t(`signals.arousal.legend.${part.band}`), time: formatMinutes(part.minutes) })))
const drawn = computed(() => parts.value.filter(({ minutes }) => minutes > 0))
const label = computed(() => `${t('signals.arousal.title')}: ${parts.value.map(({ name, time }) => `${name}: ${time}`).join('; ')}`)
</script>

<template>
  <div>
    <!-- Two pixels of the surface between neighbours. -->
    <div
      role="img"
      :aria-label="label"
      class="flex gap-0.5"
      :class="legend ? 'h-3' : 'h-2'"
    >
      <span
        v-for="part in drawn"
        :key="part.band"
        class="h-full min-w-1 basis-0 rounded-sm"
        :style="{ flexGrow: part.minutes, background: levelColor(part.band) }"
      />
      <span
        v-if="drawn.length === 0"
        class="h-full grow rounded-sm bg-elevated"
      />
    </div>
    <ul
      v-if="legend"
      class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs"
    >
      <li
        v-for="part in parts"
        :key="part.band"
        class="flex items-center gap-1.5"
      >
        <span
          class="size-2.5 shrink-0 rounded-sm"
          :style="{ background: levelColor(part.band) }"
        />
        <span class="text-muted">{{ part.name }}</span>
        <span class="font-medium text-default tabular-nums">{{ part.time }}</span>
      </li>
    </ul>
  </div>
</template>
