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

/** For a recipe: portions, time, and one portion in numbers worked out by the app. */
const recipeLines = computed(() => {
  if (proposal.value.kind !== 'recipe') return []
  const { recipe, perServing } = proposal.value.recipe
  const portions = t('assistant.action.portions', { n: recipe.servings }, recipe.servings)
  return [
    [portions, recipe.minutes === null ? null : timeText(recipe.minutes)].filter(Boolean).join(' · '),
    t('assistant.action.perServing', { kcal: formatDecimal(perServing.kcal, 0), macros: t('nutrition.entry.macros', { protein: formatDecimal(perServing.proteinG, 0), fat: formatDecimal(perServing.fatG, 0), carbs: formatDecimal(perServing.carbsG, 0) }) })
  ]
})

const title = computed(() => {
  const { value } = proposal
  if (value.kind === 'plan') return t('assistant.action.plan')
  if (value.kind === 'habit') return t('assistant.action.habit')
  if (value.kind === 'shopping') return t('assistant.action.shopping')
  if (value.kind === 'recipe') return t('assistant.action.recipe', { name: value.recipe.recipe.name })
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

    <div
      v-else-if="proposal.kind === 'recipe'"
      class="mt-2 grid gap-3"
    >
      <div>
        <p
          v-for="line in recipeLines"
          :key="line"
          class="text-sm text-muted tabular-nums"
        >
          {{ line }}
        </p>
      </div>
      <ul class="grid gap-2">
        <li
          v-for="(ingredient, index) in proposal.recipe.recipe.ingredients"
          :key="index"
        >
          <div class="flex items-baseline justify-between gap-3">
            <span class="min-w-0 text-default">{{ proposal.recipe.names[index] }}</span>
            <span class="shrink-0 text-right text-sm text-muted tabular-nums">{{ amountText(ingredient) }}</span>
          </div>
          <OfferMatches
            :name="proposal.recipe.names[index] ?? ''"
            class="mt-1"
          />
        </li>
      </ul>
      <ol
        v-if="proposal.recipe.recipe.steps.length > 0"
        class="grid list-decimal gap-1 pl-5 text-sm text-default"
      >
        <li
          v-for="(step, index) in proposal.recipe.recipe.steps"
          :key="index"
        >
          {{ step.text }}
        </li>
      </ol>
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
