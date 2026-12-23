<script setup lang="ts">
/**
 * The parts a score is put together from: each from 0 to 100 as a small bar, with its number and a
 * line on what it is. A part that cannot be told yet has the line alone. All of them have one
 * colour, because a part has no band of its own; names and numbers are in the colours of text.
 */
export interface ScorePart {
  key: string
  name: string
  /** From 0 to 100. null: not known yet. */
  value: number | null
  /** The number in words of its own, where "x out of 100" would not do. */
  text?: string
  /** What the part is, or what it was measured as. */
  note?: string
}

defineProps<{ parts: ScorePart[] }>()

const { t } = useI18n()

const color = areaColor('mind')
/** The empty part of a bar is a lighter step of the same hue, as in LevelCard. */
const track = `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <ul class="grid gap-3.5">
    <li
      v-for="part in parts"
      :key="part.key"
    >
      <p class="flex items-baseline justify-between gap-3 text-sm">
        <span class="text-default">{{ part.name }}</span>
        <span
          v-if="part.value !== null"
          class="font-medium text-highlighted tabular-nums"
        >{{ part.text ?? t('scores.outOf', { value: part.value, most: 100 }) }}</span>
      </p>
      <div
        v-if="part.value !== null"
        role="meter"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="part.value"
        :aria-label="part.name"
        class="mt-1.5 h-2 rounded-full"
        :style="{ background: track }"
      >
        <div
          class="h-full rounded-full"
          :style="{ width: `${part.value}%`, background: color }"
        />
      </div>
      <p
        v-if="part.note"
        class="mt-1 text-sm text-muted tabular-nums"
      >
        {{ part.note }}
      </p>
    </li>
  </ul>
</template>
