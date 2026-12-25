<script setup lang="ts">
import { MAX_PLAN_ITEMS, type MealPlanDay, type MealPlanItem, type MealSlot, type NutritionTargets, type PlanScore } from '@baseline/shared'

/** One day of a meal plan: its four meals, what they add up to, and how that stands to the target of energy. */
const props = defineProps<{
  day: MealPlanDay
  /** Which day it is, from 1. */
  n: number
  /** Of the day; undefined until the server says. */
  score?: PlanScore | null
  targets: NutritionTargets | null
  /** There is room for one more day. */
  canCopy: boolean
  /** The last day of a plan stays. */
  canRemove: boolean
}>()
const emit = defineEmits<{ add: [meal: MealSlot], open: [item: MealPlanItem], copy: [], log: [], remove: [] }>()

const { t } = useI18n()
const { gramsText } = useKitchenText()

const isEmpty = computed(() => props.day.items.length === 0)
const totals = computed(() => totalsOf(props.day.items))
const meals = computed(() => mealsOfDay(props.day))
const beside = computed(() => (props.targets && !isEmpty.value ? besideTarget(totals.value.kcal, props.targets.kcal) : null))

const amountText = ({ portions, grams }: MealPlanItem) => (portions === null ? gramsText(grams) : t('mealPlans.portions', { n: formatDecimal(portions) }, portions))

const actions = computed(() => [
  { label: t('mealPlans.toDiary'), icon: 'i-lucide-notebook-pen', disabled: isEmpty.value, onSelect: () => emit('log') },
  { label: t('mealPlans.copyDay'), icon: 'i-lucide-copy', disabled: !props.canCopy, onSelect: () => emit('copy') },
  { label: t('mealPlans.removeDay'), icon: 'i-lucide-trash-2', disabled: !props.canRemove, onSelect: () => emit('remove') }
])
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('mealPlans.day', { n })"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ t('mealPlans.day', { n }) }}
        </h2>
        <template v-if="!isEmpty">
          <p class="text-sm text-muted tabular-nums">
            {{ t('mealPlans.dayLine', { kcal: formatDecimal(totals.kcal, 0), protein: formatDecimal(totals.proteinG, 0) }) }}<template v-if="beside">
              · {{ t(`mealPlans.target.${beside.key}`, { n: beside.kcal }) }}
            </template>
          </p>
          <ScoreLine
            v-if="score"
            :score="{ value: score.value, basis: score.estimated ? 'estimated' : 'counted' }"
            bandless
            class="mt-1"
          />
        </template>
      </div>
      <UDropdownMenu :items="actions">
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          variant="ghost"
          :aria-label="t('mealPlans.dayMore', { n })"
        />
      </UDropdownMenu>
    </div>

    <div class="mt-3 divide-y divide-default">
      <div
        v-for="{ meal, items } in meals"
        :key="meal"
        class="py-2"
      >
        <div class="flex items-center justify-between gap-3">
          <h3 class="text-sm text-muted">
            {{ t(`meals.${meal}`) }}
          </h3>
          <UButton
            icon="i-lucide-plus"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="day.items.length >= MAX_PLAN_ITEMS"
            :aria-label="t('mealPlans.addNamed', { n, meal: t(`meals.${meal}`) })"
            @click="emit('add', meal)"
          />
        </div>
        <ul v-if="items.length > 0">
          <li
            v-for="item in items"
            :key="item.id"
          >
            <button
              type="button"
              class="flex w-full items-center gap-3 py-1.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
              :aria-label="t('mealPlans.item.open', { name: item.name })"
              @click="emit('open', item)"
            >
              <span class="min-w-0 flex-1">
                <span class="block text-default">{{ item.name }}</span>
                <span class="block text-sm text-muted tabular-nums">{{ amountText(item) }}</span>
              </span>
              <span class="shrink-0 text-sm text-default tabular-nums">{{ formatDecimal(item.macros.kcal, 0) }} kcal</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  </UCard>
</template>
