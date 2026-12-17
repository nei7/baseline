<script setup lang="ts">
import type { AssistantAction, PlannerItemInput, ProposedFood } from '@baseline/shared'

/**
 * Something the assistant proposes, shown in full before anything happens: what exactly goes into
 * the app, and two buttons. After the decision the card stays and says what was decided.
 */
const props = defineProps<{ action: AssistantAction }>()

const { t, d } = useI18n()
const toast = useToast()
const store = useAssistantStore()

const proposal = computed(() => props.action.proposal)
const deciding = ref<'accept' | 'reject' | null>(null)

const day = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

function planLine(item: PlannerItemInput): string {
  return [item.date ? day(item.date) : t('assistant.action.noDay'), timeRange(item), item.time === null && item.durationMin !== null ? formatMinutes(item.durationMin) : null, item.repeat ? repeatText(item.repeat, t) : null].filter(Boolean).join(' · ')
}

function foodLine(food: ProposedFood): string {
  const numbers = `${formatDecimal(food.kcal, 0)} kcal · ${t('nutrition.entry.macros', { protein: formatDecimal(food.proteinG, 0), fat: formatDecimal(food.fatG, 0), carbs: formatDecimal(food.carbsG, 0) })}`
  return [food.grams !== null ? `${formatDecimal(food.grams, 0)} g` : null, numbers, food.foodId === null ? t('assistant.action.estimate') : null].filter(Boolean).join(' · ')
}

const habitLine = computed(() => {
  if (proposal.value.kind !== 'habit') return ''
  const { schedule, target, unit, kind } = proposal.value.habit
  const goal = target === null ? null : `${kind === 'limit' ? '≤ ' : ''}${formatDecimal(target)} ${unit ?? ''}`.trim()
  return [scheduleLabel(schedule, t), goal].filter(Boolean).join(' · ')
})

const title = computed(() => {
  const { value } = proposal
  if (value.kind === 'plan') return t('assistant.action.plan')
  if (value.kind === 'habit') return t('assistant.action.habit')
  return `${t(`meals.${value.meal}`)} · ${day(value.date)}`
})

async function decide(accept: boolean) {
  deciding.value = accept ? 'accept' : 'reject'
  try {
    await store.decide(props.action, accept)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    deciding.value = null
  }
}
</script>

<template>
  <UCard
    as="section"
    :aria-label="title"
    class="w-full"
  >
    <h3 class="font-medium text-highlighted">
      {{ title }}
    </h3>

    <ul
      v-if="proposal.kind === 'plan'"
      class="mt-2 grid gap-2"
    >
      <li
        v-for="(item, index) in proposal.items"
        :key="index"
      >
        <p class="text-default">
          {{ item.title }}
        </p>
        <p class="text-sm text-muted tabular-nums">
          {{ planLine(item) }}
        </p>
      </li>
    </ul>

    <div
      v-else-if="proposal.kind === 'habit'"
      class="mt-2"
    >
      <p class="text-default">
        {{ proposal.habit.name }}
      </p>
      <p class="text-sm text-muted tabular-nums">
        {{ habitLine }}
      </p>
      <p
        v-if="proposal.habit.cue"
        class="mt-1 text-sm text-muted"
      >
        {{ proposal.habit.cue }}
      </p>
      <p
        v-if="proposal.habit.minimalLabel"
        class="mt-1 text-sm text-muted"
      >
        {{ t('habits.row.minimal', { label: proposal.habit.minimalLabel }) }}
      </p>
    </div>

    <ul
      v-else
      class="mt-2 grid gap-2"
    >
      <li
        v-for="(food, index) in proposal.foods"
        :key="index"
      >
        <p class="text-default">
          {{ food.name }}
        </p>
        <p class="text-sm text-muted tabular-nums">
          {{ foodLine(food) }}
        </p>
      </li>
    </ul>

    <div
      v-if="action.status === 'pending'"
      class="mt-4 flex flex-wrap gap-2"
    >
      <UButton
        :label="t('assistant.action.accept')"
        icon="i-lucide-check"
        :loading="deciding === 'accept'"
        :disabled="deciding !== null"
        @click="decide(true)"
      />
      <UButton
        :label="t('assistant.action.reject')"
        color="neutral"
        variant="outline"
        :loading="deciding === 'reject'"
        :disabled="deciding !== null"
        @click="decide(false)"
      />
    </div>
    <p
      v-else
      class="mt-3 flex items-center gap-1.5 text-sm text-muted"
    >
      <UIcon
        :name="action.status === 'accepted' ? 'i-lucide-check' : 'i-lucide-x'"
        class="size-4"
      />
      {{ t(`assistant.action.${action.status}`) }}
    </p>
  </UCard>
</template>
