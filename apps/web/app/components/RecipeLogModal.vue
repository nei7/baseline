<script setup lang="ts">
import { MEAL_SLOTS, type MealSlot, type Recipe, portionOf } from '@baseline/shared'

/** A portion of a dish, put into today's diary straight from its recipe. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ recipe: Recipe }>()

const { t } = useI18n()
const toast = useToast()
const nutrition = useNutritionStore()
const today = useTodayStore()

const meal = ref<MealSlot>('lunch')
const portions = ref<number | null>(1)
const saving = ref(false)

const mealItems = computed(() => MEAL_SLOTS.map(value => ({ label: t(`meals.${value}`), value })))
const grams = computed(() => (props.recipe.food.servingG ?? 100) * (portions.value ?? 0))
const contains = computed(() => portionOf(props.recipe.food, grams.value))

/** The meal this hour most likely is. */
function likelyMeal(): MealSlot {
  const hour = new Date().getHours()
  return hour < 11 ? 'breakfast' : hour < 17 ? 'lunch' : 'dinner'
}

watch(open, (isOpen) => {
  if (!isOpen) return
  meal.value = likelyMeal()
  portions.value = 1
})

async function save() {
  if (!portions.value || grams.value <= 0) return
  saving.value = true
  try {
    await nutrition.load(today.currentDate())
    if (!nutrition.day) {
      toast.add({ title: t(nutrition.errorKey ?? 'errors.unknown'), color: 'error' })
      return
    }
    await nutrition.logFood(props.recipe.food, Math.round(grams.value), meal.value)
    toast.add({ title: t('recipes.log.saved'), icon: 'i-lucide-check' })
    open.value = false
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('recipes.log.title')"
    :description="t('recipes.log.lead')"
  >
    <template #body>
      <form
        class="grid gap-4"
        novalidate
        @submit.prevent="save"
      >
        <div class="grid grid-cols-2 gap-3">
          <UFormField :label="t('recipes.log.meal')">
            <USelect
              v-model="meal"
              :items="mealItems"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('recipes.log.portions')">
            <NumberField
              v-model="portions"
              live
              :max="20"
              :label="t('recipes.log.portions')"
            />
          </UFormField>
        </div>
        <p
          v-if="grams > 0"
          class="text-default tabular-nums"
        >
          {{ formatDecimal(grams, 0) }} g · {{ t('nutrition.add.portion', { kcal: formatDecimal(contains.kcal, 0), protein: formatDecimal(contains.proteinG, 0), fat: formatDecimal(contains.fatG, 0), carbs: formatDecimal(contains.carbsG, 0) }) }}
        </p>
        <UButton
          type="submit"
          :label="t('recipes.log.confirm')"
          :loading="saving"
          :disabled="!portions"
          class="justify-self-end"
        />
      </form>
    </template>
  </UModal>
</template>
