<script setup lang="ts">
import type { Habit } from '@baseline/shared'

/**
 * The rule of a habit in words: a sentence for each condition, and under them what has to be
 * known to read them right (the week, hours over midnight, when "at most" is said).
 */
const props = defineProps<{
  habit: Pick<Habit, 'kind' | 'target' | 'rule'>
  /** The names of apps by their ids, for a condition narrowed to some of them. */
  apps?: Readonly<Record<string, string>>
}>()

const { t } = useI18n()

const lines = computed(() => ruleWords(props.habit, props.apps).map(words => wordsText(words, t)))
const notes = computed(() => ruleNotes(props.habit))
</script>

<template>
  <div class="grid gap-1.5 text-sm">
    <ul class="grid gap-1 text-default">
      <li
        v-for="(line, index) in lines"
        :key="index"
      >
        {{ line }}
      </li>
    </ul>
    <p
      v-if="lines.length > 1"
      class="text-muted"
    >
      {{ t('habits.rule.allMust') }}
    </p>
    <p
      v-for="note in notes"
      :key="note"
      class="text-muted"
    >
      {{ t(`habits.rule.notes.${note}`) }}
    </p>
  </div>
</template>
