<script setup lang="ts">
import type { AssistantSummary, SummaryKind } from '@baseline/shared'

/**
 * The summary of a day or a week. The numbers are the app's own count; only the sentences are the
 * model's, and the card says so. That of a week is the short form of its review, which has a page
 * of its own.
 */
const props = defineProps<{
  kind: SummaryKind
  summary: AssistantSummary | null
}>()

const { t } = useI18n()
const toast = useToast()
const store = useAssistantStore()

const writing = ref(false)

async function write() {
  writing.value = true
  try {
    await store.writeSummary(props.kind)
  } catch (error) {
    // Nothing recorded yet is not an error of anybody's.
    const nothing = error instanceof ApiProblem && error.code === 'conflict'
    toast.add(nothing ? { title: t('assistant.summary.nothing'), icon: 'i-lucide-info', color: 'neutral' } : { title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    writing.value = false
  }
}

const tiles = computed(() => {
  const facts = props.summary?.facts
  if (!facts) return []
  const list: { key: string, value: string }[] = []
  if (facts.habits && facts.habits.expected > 0) list.push({ key: 'habits', value: `${facts.habits.kept} / ${facts.habits.expected}` })
  if (facts.tasks) list.push({ key: 'tasks', value: String(facts.tasks.done) })
  if (facts.training) list.push({ key: 'workouts', value: String(facts.training.workouts) })
  if (facts.nutrition) {
    list.push({ key: props.kind === 'week' ? 'kcalAverage' : 'kcal', value: `${formatDecimal(facts.nutrition.kcal, 0)} kcal` })
    list.push({ key: props.kind === 'week' ? 'proteinAverage' : 'protein', value: `${formatDecimal(facts.nutrition.proteinG, 0)} g` })
  }
  if (facts.mood) list.push({ key: 'mood', value: `${formatDecimal(facts.mood.mood, 1)} / 5` })
  if (facts.mood?.sleepHours) list.push({ key: 'sleep', value: `${formatDecimal(facts.mood.sleepHours, 1)} h` })
  // What the person's devices measured: missing from summaries written before the app read it, and without the consent to it.
  if (facts.sleep) list.push({ key: props.kind === 'week' ? 'nightsAverage' : 'night', value: `${formatDecimal(facts.sleep.hours, 1)} h` })
  if (facts.steps) list.push({ key: props.kind === 'week' ? 'stepsAverage' : 'steps', value: formatDecimal(facts.steps.perDay, 0) })
  return list
})

/** Where the whole week is: the one of the card, or else the latest one that was reviewed. */
const whole = computed(() => {
  if (props.kind !== 'week') return null
  if (props.summary) return { to: `/assistant/week/${props.summary.facts.from}`, label: t('assistant.week.open') }
  const latest = store.weeks[0]
  return latest ? { to: `/assistant/week/${latest.monday}`, label: t('assistant.week.latest') } : null
})

const groups = ['good', 'noticed', 'suggestions'] as const
</script>

<template>
  <UCard
    as="section"
    :aria-label="t(`assistant.summary.title.${kind}`)"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-medium text-highlighted">
        {{ t(`assistant.summary.title.${kind}`) }}
      </h2>
      <UButton
        :label="summary ? t('assistant.summary.again') : t('assistant.summary.write')"
        :icon="summary ? 'i-lucide-refresh-cw' : 'i-lucide-sparkles'"
        color="neutral"
        :variant="summary ? 'ghost' : 'outline'"
        size="sm"
        :loading="writing"
        class="shrink-0"
        @click="write"
      />
    </div>

    <p
      v-if="!summary"
      class="mt-1 text-sm text-muted"
    >
      {{ t(`assistant.summary.lead.${kind}`) }}
    </p>
    <template v-else>
      <p class="mt-2 text-default">
        {{ summary.headline }}
      </p>
      <dl
        v-if="tiles.length > 0"
        class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div
          v-for="tile in tiles"
          :key="tile.key"
        >
          <dt class="text-sm text-muted">
            {{ t(`assistant.summary.tiles.${tile.key}`) }}
          </dt>
          <dd class="text-lg font-semibold text-highlighted tabular-nums">
            {{ tile.value }}
          </dd>
        </div>
      </dl>
      <template
        v-for="group in groups"
        :key="group"
      >
        <div
          v-if="summary[group].length > 0"
          class="mt-4"
        >
          <h3 class="text-sm font-medium text-highlighted">
            {{ t(`assistant.summary.groups.${group}`) }}
          </h3>
          <ul class="mt-1 grid list-disc gap-1 pl-5 text-default">
            <li
              v-for="line in summary[group]"
              :key="line"
            >
              {{ line }}
            </li>
          </ul>
        </div>
      </template>
      <p class="mt-4 text-xs text-muted">
        {{ t('assistant.summary.note') }}
      </p>
    </template>
    <UButton
      v-if="whole"
      :to="whole.to"
      :label="whole.label"
      trailing-icon="i-lucide-chevron-right"
      color="neutral"
      variant="outline"
      size="sm"
      class="mt-4"
    />
  </UCard>
</template>
