<script setup lang="ts">
import { NUTRIENT_UNITS, type ReferenceKey } from '@baseline/shared'

/** How much of a vitamin or a mineral a day brings, next to what is enough for a day. Under it, what the screen has to say about it. */
const props = defineProps<{ of: ReferenceKey, amount: number, reference: number }>()

const { t } = useI18n()

const color = areaColor('nutrition')
const track = `color-mix(in oklab, ${color} 22%, transparent)`
const percent = computed(() => Math.min(100, Math.round((props.amount / props.reference) * 100)))
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between gap-3">
      <span class="text-default">{{ t(`nutrients.names.${of}`) }}</span>
      <span class="shrink-0 text-sm text-muted tabular-nums">{{ t('nutrients.ofReference', { value: formatNutrient(amount), reference: formatNutrient(reference), unit: NUTRIENT_UNITS[of] }) }}</span>
    </div>
    <div
      role="meter"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="percent"
      :aria-label="t(`nutrients.names.${of}`)"
      class="mt-1.5 h-1.5 rounded-full"
      :style="{ background: track }"
    >
      <div
        class="h-full rounded-full"
        :style="{ width: `${percent}%`, background: color }"
      />
    </div>
    <slot />
  </div>
</template>
