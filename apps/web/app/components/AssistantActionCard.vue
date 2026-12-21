<script setup lang="ts">
import { type AssistantAction, type PlannerItemInput, type ProposedFood, type ProposedProgram, kitchenName } from '@baseline/shared'

/**
 * Something the assistant proposes, shown in full before anything happens: what exactly goes into
 * the app, and two buttons. After the decision the card stays and says what was decided.
 */
const props = defineProps<{ action: AssistantAction }>()

const { t, d } = useI18n()
const toast = useToast()
const store = useAssistantStore()
const { amountText, timeText } = useKitchenText()
const offers = useOffersStore()

const proposal = computed(() => props.action.proposal)

// Things to buy and ingredients show what is on offer: the app's own offers, not the model's words.
onMounted(() => {
  if ((proposal.value.kind === 'shopping' || proposal.value.kind === 'recipe') && !offers.loaded) void offers.load()
})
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

const exerciseLine = computed(() => {
  if (proposal.value.kind !== 'exercise') return ''
  const { primaryMuscles, equipment, tracking } = proposal.value.exercise
  return [primaryMuscles.map(muscle => t(`muscles.${muscle}`)).join(', '), t(`equipment.${equipment}`), t(`training.tracking.${tracking}`)].join(' · ')
})

const dayLine = ({ name, weekdays }: ProposedProgram['days'][number]) => [name, [...weekdays].sort((a, b) => a - b).map(weekdayShort).join(', ')].filter(Boolean).join(' · ')

const recipeLine = computed(() => {
  if (proposal.value.kind !== 'recipe') return ''
  const { minutes, servings } = proposal.value.recipe
  return [minutes === null ? null : timeText(minutes), t('recipes.portions', { n: servings }, servings)].filter(Boolean).join(' · ')
})

const title = computed(() => {
  const { value } = proposal
  return value.kind === 'meal' ? `${t(`meals.${value.meal}`)} · ${day(value.date)}` : t(`assistant.action.${value.kind}`)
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

    <div
      v-else-if="proposal.kind === 'exercise'"
      class="mt-2"
    >
      <p class="text-default">
        {{ proposal.exercise.name }}
      </p>
      <p class="text-sm text-muted">
        {{ exerciseLine }}
      </p>
      <p
        v-if="proposal.exercise.secondaryMuscles.length > 0"
        class="mt-1 text-sm text-muted"
      >
        {{ t('assistant.action.secondary', { muscles: proposal.exercise.secondaryMuscles.map(muscle => t(`muscles.${muscle}`)).join(', ') }) }}
      </p>
    </div>

    <div
      v-else-if="proposal.kind === 'program'"
      class="mt-2 grid gap-4"
    >
      <div>
        <p class="text-default">
          {{ proposal.program.name }}
        </p>
        <p
          v-if="proposal.program.note"
          class="text-sm text-muted"
        >
          {{ proposal.program.note }}
        </p>
      </div>
      <div
        v-for="(planDay, dayIndex) in proposal.program.days"
        :key="dayIndex"
      >
        <h4 class="text-sm font-medium text-highlighted">
          {{ dayLine(planDay) }}
        </h4>
        <ul class="mt-1 grid gap-2">
          <li
            v-for="(exercise, index) in planDay.exercises"
            :key="index"
          >
            <p class="text-default">
              {{ exercise.name }}
            </p>
            <p class="text-sm text-muted tabular-nums">
              {{ prescriptionText(exercise, exercise.tracking, t) }}
            </p>
            <p
              v-if="exercise.note"
              class="text-sm text-muted"
            >
              {{ exercise.note }}
            </p>
          </li>
        </ul>
      </div>
      <p
        v-if="action.status === 'pending'"
        class="text-sm text-muted"
      >
        {{ t('assistant.action.programNote') }}
      </p>
    </div>

    <div
      v-else-if="proposal.kind === 'recipe'"
      class="mt-2 grid gap-4"
    >
      <div>
        <p class="text-default">
          {{ proposal.recipe.name }}
        </p>
        <p class="text-sm text-muted tabular-nums">
          {{ recipeLine }}
        </p>
        <p class="text-sm text-muted tabular-nums">
          {{ t('recipes.portion') }} {{ t('nutrition.add.portion', { kcal: formatDecimal(proposal.recipe.portion.kcal, 0), protein: formatDecimal(proposal.recipe.portion.proteinG, 0), fat: formatDecimal(proposal.recipe.portion.fatG, 0), carbs: formatDecimal(proposal.recipe.portion.carbsG, 0) }) }}
        </p>
      </div>
      <div>
        <h4 class="text-sm font-medium text-highlighted">
          {{ t('recipes.ingredients') }}
        </h4>
        <ul class="mt-1 grid gap-1">
          <li
            v-for="(ingredient, index) in proposal.recipe.ingredients"
            :key="index"
          >
            <div class="flex flex-wrap justify-between gap-x-3">
              <span class="text-default">{{ kitchenName(ingredient.name) }}</span>
              <span class="text-sm text-muted tabular-nums">{{ amountText(ingredient) }}</span>
            </div>
            <OfferMatches
              :name="ingredient.name"
              class="mt-1"
            />
          </li>
        </ul>
      </div>
      <div v-if="proposal.recipe.steps.length > 0">
        <h4 class="text-sm font-medium text-highlighted">
          {{ t('recipes.steps') }}
        </h4>
        <ol class="mt-1 grid list-decimal gap-1 pl-5">
          <li
            v-for="(step, index) in proposal.recipe.steps"
            :key="index"
          >
            {{ step.text }}
          </li>
        </ol>
      </div>
    </div>

    <ul
      v-else-if="proposal.kind === 'shopping'"
      class="mt-2 grid gap-2"
    >
      <li
        v-for="(item, index) in proposal.items"
        :key="index"
      >
        <p class="text-default">
          {{ item.name }}
        </p>
        <p
          v-if="item.grams !== null || item.measure"
          class="text-sm text-muted tabular-nums"
        >
          {{ amountText(item) }}
        </p>
        <OfferMatches
          :name="item.name"
          class="mt-1"
        />
      </li>
    </ul>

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
