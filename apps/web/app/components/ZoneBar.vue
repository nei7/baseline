<script setup lang="ts">
import type { EffortZone } from '@baseline/shared'

/**
 * The minutes in the four zones of effort as one bar, the lightest effort first, and the same as a
 * list. The zones have an order, so the bar and the list keep it: where a part lies is the second
 * sign next to its colour. Colour fills the marks only; names and minutes are in the colours of text.
 */
const props = defineProps<{ zoneMin: Record<EffortZone, number> }>()

const { t } = useI18n()

const parts = computed(() => zoneParts(props.zoneMin).map(part => ({ ...part, name: t(`signals.load.zones.${part.zone}`), time: t('signals.load.zones.minutes', { n: amountText(part.minutes) }) })))
const drawn = computed(() => parts.value.filter(({ minutes }) => minutes > 0))
const label = computed(() => `${t('signals.load.zones.title')}: ${parts.value.map(({ name, time }) => `${name} ${time}`).join(', ')}`)
</script>

<template>
  <div>
    <p class="text-sm text-muted">
      {{ t('signals.load.zones.title') }}
    </p>
    <!-- Two pixels of the surface between neighbours. -->
    <div
      role="img"
      :aria-label="label"
      class="mt-2 flex h-3 gap-0.5"
    >
      <span
        v-for="part in drawn"
        :key="part.zone"
        class="h-full min-w-1 basis-0 rounded-sm"
        :style="{ flexGrow: part.minutes, background: zoneColor(part.zone) }"
      />
      <span
        v-if="drawn.length === 0"
        class="h-full grow rounded-sm bg-elevated"
      />
    </div>
    <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <li
        v-for="part in parts"
        :key="part.zone"
        class="flex items-center gap-1.5"
      >
        <span
          class="size-2.5 shrink-0 rounded-sm"
          :style="{ background: zoneColor(part.zone) }"
        />
        <span class="text-muted">{{ part.name }}</span>
        <span class="font-medium text-default tabular-nums">{{ part.time }}</span>
      </li>
    </ul>
  </div>
</template>
