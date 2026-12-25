<script setup lang="ts">
import { type Food, type MealPlanItem, type MealSlot, kitchenName } from '@baseline/shared'

/** Putting something into a meal of a plan: a recipe for that meal, or anything the search of food finds, and how much of it. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ meal: MealSlot }>()
const emit = defineEmits<{ add: [item: MealPlanItem] }>()

const { t } = useI18n()
const toast = useToast()
const recipes = useRecipesStore()
const nutrition = useNutritionStore()
const { checkText } = useCardFood()
const phone = useMediaQuery('(max-width: 639px)')

const making = ref<ShelfCard | 'own' | null>(null)
const picked = ref<Food | null>(null)
const amount = ref<number | null>(1)
const isDish = computed(() => picked.value?.source === 'recipe')

watch(open, (isOpen) => {
  if (!isOpen) return
  making.value = null
  picked.value = null
  most.value = STEP
  void recipes.load()
})

/** How many recipes are shown at first. */
const STEP = 6
const most = ref(STEP)
/** Recipes for this meal; one's own do not say what meal they are for. */
const dishes = computed(() => [
  ...(recipes.own ?? []).map(({ id, name, food }) => ({ id, name, kcal: (food.kcal * (food.servingG ?? 100)) / 100, own: food })),
  ...(recipes.ready ?? []).filter(({ meals }) => meals.includes(props.meal)).map(({ id, name, kcal }) => ({ id, name, kcal, own: null }))
])

function pick(food: Food) {
  picked.value = food
  amount.value = food.source === 'recipe' ? 1 : (food.lastGrams ?? food.servingG ?? 100)
}

const opening = ref<string | null>(null)
async function pickDish({ id, own }: { id: string, own: Food | null }) {
  opening.value = id
  try {
    pick(own ?? (await nutrition.fetchFood(id)))
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    opening.value = null
  }
}

const item = computed(() => {
  if (!picked.value || !amount.value) return null
  if (amount.value < (isDish.value ? 0.25 : 0.1)) return null
  return planItemOf(picked.value, isDish.value ? { portions: amount.value, grams: null } : { portions: null, grams: amount.value }, props.meal)
})

function add() {
  if (!item.value) return
  emit('add', item.value)
  open.value = false
}

const heading = computed(() => {
  if (picked.value) return { title: kitchenName(picked.value.namePl ?? picked.value.name), lead: isDish.value ? t('mealPlans.add.portionsLead') : t('nutrition.add.amountLead') }
  if (making.value) return { title: t('nutrition.custom.title'), lead: making.value === 'own' ? t('nutrition.custom.lead') : checkText(making.value) }
  return { title: t(`nutrition.addTo.${props.meal}`), lead: t('mealPlans.add.lead') }
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="heading.title"
    :description="heading.lead"
    :fullscreen="phone"
  >
    <template #body>
      <FoodPicker
        v-show="!picked"
        v-model:making="making"
        @pick="pick"
      >
        <template #start>
          <section
            v-if="dishes.length > 0"
            :aria-label="t('recipes.title')"
          >
            <h3 class="text-sm text-muted">
              {{ t('recipes.title') }}
            </h3>
            <ul class="divide-y divide-default">
              <li
                v-for="dish in dishes.slice(0, most)"
                :key="dish.id"
              >
                <button
                  type="button"
                  class="flex w-full items-baseline justify-between gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
                  :disabled="opening !== null"
                  @click="pickDish(dish)"
                >
                  <span class="min-w-0 text-default">{{ dish.name }}</span>
                  <span class="shrink-0 text-sm text-muted tabular-nums">{{ formatDecimal(dish.kcal, 0) }} kcal</span>
                </button>
              </li>
            </ul>
            <UButton
              v-if="dishes.length > most"
              :label="t('mealPlans.add.moreRecipes')"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="most += 12"
            />
          </section>
        </template>
      </FoodPicker>
      <form
        v-if="picked"
        class="grid gap-4"
        novalidate
        @submit.prevent="add"
      >
        <div class="flex flex-wrap items-end gap-2">
          <PlanAmountField
            v-model="amount"
            :dish="isDish"
          />
          <UButton
            v-if="!isDish && picked.servingG && picked.servingLabel"
            :label="t('nutrition.add.serving', { label: picked.servingLabel, grams: formatDecimal(picked.servingG, 0) })"
            color="neutral"
            variant="outline"
            @click="amount = picked.servingG"
          />
        </div>
        <p
          v-if="item"
          class="text-default tabular-nums"
        >
          {{ t('nutrition.add.portion', { kcal: formatDecimal(item.macros.kcal, 0), protein: formatDecimal(item.macros.proteinG, 0), fat: formatDecimal(item.macros.fatG, 0), carbs: formatDecimal(item.macros.carbsG, 0) }) }}
        </p>
        <div class="flex justify-end gap-2">
          <UButton
            :label="t('nutrition.add.back')"
            color="neutral"
            variant="ghost"
            @click="picked = null"
          />
          <UButton
            type="submit"
            :label="t('nutrition.add.confirm')"
            :disabled="!item"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
