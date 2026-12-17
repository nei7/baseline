<script setup lang="ts">
import type { Progress } from '@baseline/shared'

/**
 * The level and the four areas. One big number, one meter under it, then a list of meters with
 * aligned bars. Colour only fills the bars; names and numbers stay in the text colours.
 */
const props = defineProps<{
  progress: Progress
  /** Offer the way to the progress screen. */
  link?: boolean
}>()

const { t } = useI18n()

const overall = computed(() => props.progress.overall)
const rows = computed(() => AREA_ORDER.map(area => ({ area, ...props.progress.areas[area] })))

const width = (fraction: number) => `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`
/** The empty part of a meter is a lighter step of the same hue, so the whole bar reads as one thing. */
const track = (color: string) => `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <UCard>
    <div class="flex items-end justify-between gap-4">
      <div>
        <p class="text-sm text-muted">
          {{ t('progress.levelLabel') }}
        </p>
        <p class="text-5xl leading-none font-semibold text-highlighted">
          {{ overall.level }}
        </p>
      </div>
      <p class="text-right text-sm text-muted">
        {{ t('progress.total', { xp: overall.xp }) }}
      </p>
    </div>

    <div
      role="meter"
      aria-valuemin="0"
      :aria-valuemax="overall.levelSpan"
      :aria-valuenow="overall.intoLevel"
      :aria-label="t('progress.levelLabel')"
      class="mt-4 h-2 rounded-full bg-primary/20"
    >
      <div
        class="h-full rounded-full bg-primary transition-[width] duration-500"
        :style="{ width: width(overall.fraction) }"
      />
    </div>
    <p class="mt-2 text-sm text-muted">
      {{ t('progress.toNext', { xp: overall.levelSpan - overall.intoLevel, level: overall.level + 1 }) }}
    </p>

    <h2 class="mt-6 text-sm font-medium text-highlighted">
      {{ t('progress.areasTitle') }}
    </h2>
    <ul class="mt-3 grid gap-3">
      <li
        v-for="row in rows"
        :key="row.area"
        class="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[9rem_1fr_auto]"
        :title="t('progress.total', { xp: row.xp })"
      >
        <span class="flex items-center gap-2 text-sm text-default">
          <UIcon
            :name="AREA_ICONS[row.area]"
            class="size-4 shrink-0 text-muted"
          />
          {{ t(`areas.${row.area}`) }}
        </span>
        <!-- On a narrow screen the bar drops under the name and spans the row. -->
        <span
          role="meter"
          aria-valuemin="0"
          :aria-valuemax="row.levelSpan"
          :aria-valuenow="row.intoLevel"
          :aria-label="t(`areas.${row.area}`)"
          class="order-last col-span-2 block h-2 rounded-full sm:order-0 sm:col-span-1"
          :style="{ background: track(areaColor(row.area)) }"
        >
          <span
            class="block h-full rounded-full transition-[width] duration-500"
            :style="{ width: width(row.fraction), background: areaColor(row.area) }"
          />
        </span>
        <span class="text-sm text-muted tabular-nums">
          {{ t('progress.areaLevel', { level: row.level }) }}
        </span>
      </li>
    </ul>
    <UButton
      v-if="link"
      to="/progress"
      :label="t('progress.open')"
      color="neutral"
      variant="link"
      size="sm"
      class="mt-3 -ml-2.5"
    />
  </UCard>
</template>
