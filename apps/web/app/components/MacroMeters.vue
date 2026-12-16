<script setup lang="ts">
import type { Macros, NutritionTargets } from '@baseline/shared'

/**
 * What a day adds up to, against the day's targets when there are any. One big number for
 * energy, three meters under it. One hue: the meters show how full, not good or bad. Going over
 * a target fills the bar and changes nothing else; the numbers say the rest.
 */
const props = defineProps<{
  totals: Macros
  targets: NutritionTargets | null
}>()

const { t } = useI18n()

const color = areaColor('nutrition')
/** The empty part of a meter is a lighter step of the same hue, so the whole bar reads as one thing. */
const track = `color-mix(in oklab, ${color} 22%, transparent)`
const width = (value: number, target: number | undefined) => (target ? `${Math.round(Math.min(1, Math.max(0, value / target)) * 100)}%` : '0%')

const rows = computed(() => [
  { key: 'protein', value: props.totals.proteinG, target: props.targets?.proteinG },
  { key: 'fat', value: props.totals.fatG, target: props.targets?.fatG },
  { key: 'carbs', value: props.totals.carbsG, target: props.targets?.carbsG }
])
</script>

<template>
  <div>
    <p class="text-sm text-muted">
      {{ t('nutrition.energy') }}
    </p>
    <p class="text-4xl leading-tight font-semibold text-highlighted tabular-nums">
      {{ formatDecimal(totals.kcal, 0) }}
      <span class="text-base font-normal text-muted">
        <template v-if="targets">{{ t('nutrition.ofKcal', { target: targets.kcal }) }}</template>
        <template v-else>kcal</template>
      </span>
    </p>
    <div
      v-if="targets"
      role="meter"
      aria-valuemin="0"
      :aria-valuemax="targets.kcal"
      :aria-valuenow="Math.round(totals.kcal)"
      :aria-label="t('nutrition.energy')"
      class="mt-3 h-2 rounded-full"
      :style="{ background: track }"
    >
      <div
        class="h-full rounded-full transition-[width] duration-500"
        :style="{ width: width(totals.kcal, targets.kcal), background: color }"
      />
    </div>

    <ul class="mt-5 grid gap-3 sm:grid-cols-3">
      <li
        v-for="row in rows"
        :key="row.key"
      >
        <div class="flex items-baseline justify-between gap-2 text-sm">
          <span class="text-default">{{ t(`nutrition.macros.${row.key}`) }}</span>
          <span class="text-muted tabular-nums">
            <template v-if="row.target !== undefined">{{ t('nutrition.ofGrams', { value: formatDecimal(row.value, 0), target: row.target }) }}</template>
            <template v-else>{{ formatDecimal(row.value, 0) }} g</template>
          </span>
        </div>
        <div
          v-if="row.target !== undefined"
          role="meter"
          aria-valuemin="0"
          :aria-valuemax="row.target"
          :aria-valuenow="Math.round(row.value)"
          :aria-label="t(`nutrition.macros.${row.key}`)"
          class="mt-1.5 h-1.5 rounded-full"
          :style="{ background: track }"
        >
          <div
            class="h-full rounded-full transition-[width] duration-500"
            :style="{ width: width(row.value, row.target), background: color }"
          />
        </div>
      </li>
    </ul>
  </div>
</template>
