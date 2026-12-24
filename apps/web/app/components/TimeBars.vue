<script setup lang="ts">
/**
 * What the time went on, as bars from the most to the least: apps, projects, languages. One colour,
 * because the bars compare amounts of the same thing; the names and the times stay in the text
 * colours. The few most used are shown, and the rest when asked for.
 */
const props = withDefaults(
  defineProps<{
    items: readonly { name: string, seconds: number }[]
    /** A CSS colour for the bars. */
    color: string
    /** How many are shown before the rest is asked for. */
    first?: number
  }>(),
  { first: 5 }
)

const { t } = useI18n()

const bars = computed(() => rankedBars(props.items))
const all = ref(false)
const shown = computed(() => (all.value ? bars.value : bars.value.slice(0, props.first)))
</script>

<template>
  <div>
    <ul class="grid gap-2">
      <!-- The same columns in every row, so that the bars start and end on the same lines. -->
      <li
        v-for="(bar, index) in shown"
        :key="index"
        class="grid grid-cols-[7rem_1fr_5.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_5.5rem]"
      >
        <span class="truncate text-default">{{ bar.name }}</span>
        <span
          class="h-2 rounded-full"
          :style="{ width: `${Math.max(2, Math.round(bar.share * 100))}%`, background: color }"
        />
        <span class="text-right whitespace-nowrap text-muted tabular-nums">{{ bar.text }}</span>
      </li>
    </ul>
    <UButton
      v-if="bars.length > first"
      :label="all ? t('common.showLess') : t('common.showAll', { n: bars.length })"
      color="neutral"
      variant="link"
      size="xs"
      class="mt-2 -ml-2"
      :aria-expanded="all"
      @click="all = !all"
    />
  </div>
</template>
