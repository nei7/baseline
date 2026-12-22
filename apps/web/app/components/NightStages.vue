<script setup lang="ts">
/**
 * The stages of one night as parts of one bar, from awake to deep, and under it the minutes and the
 * share of each next to what is usual for the person. No stage has a goal: nothing here says that
 * one of them is too short or too long.
 */
const props = defineProps<{
  /** In the order of the stages. `usual` is the usual range of its minutes in words, when there is one. */
  parts: { key: StageKey, minutes: number, usual: string | null }[]
}>()

const { t } = useI18n()

const bar = ref<HTMLElement | null>(null)
const { width } = useElementSize(bar)

/** What is written on each step of the hue: white or nearly black, whichever is easier to read on it in the light and in the dark. */
const INK: Record<StageKey, string> = {
  awake: 'text-neutral-950 dark:text-white',
  rem: 'text-neutral-950',
  light: 'text-white dark:text-neutral-950',
  deep: 'text-white dark:text-neutral-950'
}
/** A share is written on a part that is at least this wide, in pixels. On a narrower one it stays in the list below. */
const ROOM = 44

const shown = computed(() => {
  const whole = props.parts.reduce((sum, part) => sum + part.minutes, 0)
  return props.parts.map((part) => {
    const share = whole > 0 ? part.minutes / whole : 0
    return { ...part, name: t(`nights.stages.${part.key}`), length: formatMinutes(Math.round(part.minutes)), share, percent: `${Math.round(share * 100)}%` }
  })
})
const summary = computed(() => shown.value.map(part => `${part.name} ${part.length}`).join(', '))
</script>

<template>
  <div>
    <div
      ref="bar"
      class="flex h-7 gap-0.5"
      role="img"
      :aria-label="summary"
    >
      <template
        v-for="part in shown"
        :key="part.key"
      >
        <div
          v-if="part.minutes > 0"
          class="flex min-w-0 basis-0 items-center rounded-sm text-xs font-medium tabular-nums"
          :class="INK[part.key]"
          :style="{ flexGrow: part.minutes, background: stageColor(part.key) }"
        >
          <span
            v-if="part.share * width >= ROOM"
            class="pl-1.5"
          >{{ part.percent }}</span>
        </div>
      </template>
    </div>

    <dl class="mt-3 grid gap-2.5">
      <div
        v-for="part in shown"
        :key="part.key"
        class="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-baseline gap-x-3"
      >
        <dt class="flex items-center gap-2 text-sm text-default">
          <span
            class="size-2.5 shrink-0 rounded-sm"
            :style="{ background: stageColor(part.key) }"
          />
          {{ part.name }}
        </dt>
        <dd class="contents">
          <span class="text-right font-medium text-highlighted tabular-nums">{{ part.length }}</span>
          <span class="text-right text-sm text-muted tabular-nums">{{ part.percent }}</span>
          <span
            v-if="part.usual"
            class="col-span-3 pl-4.5 text-sm text-muted tabular-nums"
          >{{ t('nights.usual', { range: part.usual }) }}</span>
        </dd>
      </div>
    </dl>
  </div>
</template>
