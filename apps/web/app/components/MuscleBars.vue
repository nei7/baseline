<script setup lang="ts">
import type { Muscle, MusclePart } from '@baseline/shared'

/**
 * Hard sets per muscle in a week, as bars from most to least. One hue, because the bars compare
 * amounts of the same thing; the names and the numbers stay in the text colours. Where in a muscle the
 * work went stands under it in words: the parts do not add up to the muscle, so they get no bars.
 */
const props = defineProps<{
  muscles: { muscle: Muscle, sets: number, parts?: { part: MusclePart, sets: number }[] }[]
}>()

const { t } = useI18n()

const most = computed(() => Math.max(1, ...props.muscles.map(row => row.sets)))
const width = (sets: number) => `${Math.max(2, Math.round((sets / most.value) * 100))}%`
</script>

<template>
  <ul class="grid gap-3">
    <li
      v-for="row in muscles"
      :key="row.muscle"
      class="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-x-3 gap-y-0.5 text-sm"
    >
      <span class="truncate text-default">{{ t(`muscles.${row.muscle}`) }}</span>
      <span
        class="h-2 rounded-full"
        :style="{ width: width(row.sets), background: areaColor('strength') }"
        :title="t('training.week.setsOf', { n: formatDecimal(row.sets, 1), muscle: t(`muscles.${row.muscle}`) })"
      />
      <span class="text-right text-muted tabular-nums">{{ formatDecimal(row.sets, 1) }}</span>
      <span
        v-if="row.parts?.length"
        class="col-span-full text-muted"
      >{{ row.parts.map(({ part, sets }) => t('training.week.setsOf', { n: formatDecimal(sets, 1), muscle: t(`muscleParts.${part}`) })).join(' · ') }}</span>
    </li>
  </ul>
</template>
