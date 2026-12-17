<script setup lang="ts">
import type { Challenge } from '@baseline/shared'

/** The challenges of the week. One not reached simply ends with the week; nothing says it was missed. */
defineProps<{ challenges: Challenge[] }>()

const { t } = useI18n()

const width = (challenge: Challenge) => `${Math.round(Math.min(1, challenge.done / challenge.target) * 100)}%`
const track = (color: string) => `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <ul class="grid gap-4">
    <li
      v-for="challenge in challenges"
      :key="challenge.key"
    >
      <div class="flex items-baseline justify-between gap-3">
        <span class="text-default">{{ t(`progress.challenges.kinds.${challenge.key}`, { n: challenge.target }, challenge.target) }}</span>
        <span class="flex shrink-0 items-center gap-1 text-sm text-muted tabular-nums">
          <UIcon
            v-if="challenge.done >= challenge.target"
            name="i-lucide-check"
            class="size-4 text-primary"
          />
          {{ challenge.done }} / {{ challenge.target }}
        </span>
      </div>
      <div
        role="meter"
        aria-valuemin="0"
        :aria-valuemax="challenge.target"
        :aria-valuenow="Math.min(challenge.done, challenge.target)"
        :aria-label="t(`progress.challenges.kinds.${challenge.key}`, { n: challenge.target }, challenge.target)"
        class="mt-2 h-2 rounded-full"
        :style="{ background: track(areaColor(challenge.area)) }"
      >
        <div
          class="h-full rounded-full transition-[width] duration-500"
          :style="{ width: width(challenge), background: areaColor(challenge.area) }"
        />
      </div>
    </li>
  </ul>
</template>
