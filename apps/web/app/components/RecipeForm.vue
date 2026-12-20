<script setup lang="ts">
import { type Food, type FoodInput, MEASURE_UNITS, type Measure, type MeasureUnit, type Recipe, type RecipeInput, dishPer100, newId, portionOf } from '@baseline/shared'
import type { StepRow } from './RecipeSteps.vue'

/** A recipe: what goes in, what to do with it, how many portions it makes, and what the finished dish weighs if somebody weighed it. */
const props = defineProps<{ recipe?: Recipe, loading?: boolean }>()
const emit = defineEmits<{ submit: [recipe: RecipeInput] }>()

const { t } = useI18n()
const toast = useToast()
const store = useNutritionStore()
const offers = useOffersStore()

// What is on offer stands next to the ingredients, those added and those found.
onMounted(() => void offers.load())

interface Row { foodId: string, name: string, grams: number | null, measure: { count: number | null, unit: MeasureUnit } | null, food: Food | null }

const state = reactive({
  name: props.recipe?.name ?? '',
  servings: (props.recipe?.servings ?? 2) as number | null,
  minutes: (props.recipe?.minutes ?? null) as number | null,
  cookedG: (props.recipe?.cookedG ?? null) as number | null,
  rows: (props.recipe?.ingredients ?? []).map(({ foodId, name, grams, measure }): Row => ({ foodId, name, grams, measure: measure && { ...measure }, food: null })),
  steps: (props.recipe?.steps ?? []).map(({ text, timerMin }, id): StepRow => ({ id, text, timerMin }))
})
const problem = ref<string | null>(null)

// ---- finding an ingredient --------------------------------------------------------------------

const query = ref('')
const results = ref<Food[]>([])
/** The search has an answer. It matches loosely, so there may be results and still not the right one. */
const searched = ref(false)
let asked = 0
const search = useDebounceFn(async () => {
  const mine = ++asked
  const found = query.value.trim().length < 2 ? [] : (await store.search(query.value)).items
  if (mine !== asked) return
  results.value = found.slice(0, 8)
  searched.value = query.value.trim().length >= 2
}, 250)
watch(query, () => void search())

const nameOf = (food: Food) => food.namePl ?? food.name

function add(food: Food) {
  state.rows.push({ foodId: food.id, name: nameOf(food), grams: food.lastGrams ?? food.servingG ?? 100, measure: null, food })
  query.value = ''
  results.value = []
  searched.value = false
  problem.value = null
}

// ---- a product that is not there yet ----------------------------------------------------------

const making = ref(false)
const savingFood = ref(false)

async function createFood(input: FoodInput) {
  savingFood.value = true
  try {
    add(await store.saveFood(newId(), input))
    making.value = false
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    savingFood.value = false
  }
}

// ---- spoons and pieces ------------------------------------------------------------------------

const NO_MEASURE = 'none'
const unitItems = computed(() => [{ label: t('recipes.measure.none'), value: NO_MEASURE }, ...MEASURE_UNITS.map(unit => ({ label: t(`recipes.units.${unit}`, 1), value: unit as string }))])

function setUnit(row: Row, value: string) {
  const unit = MEASURE_UNITS.find(known => known === value)
  row.measure = unit ? { count: row.measure?.count ?? 1, unit } : null
}

/** A measure without a number says nothing and is left out. */
const measureOf = (row: Row): Measure | null => (row.measure?.count ? { count: row.measure.count, unit: row.measure.unit } : null)

// ---- what it adds up to -----------------------------------------------------------------------

const total = computed(() => state.rows.reduce((sum, row) => sum + (row.grams ?? 0), 0))
/** A first look at a portion, once every ingredient was picked here; the server works out the saved one. */
const portion = computed(() => {
  const weight = state.cookedG ?? total.value
  if (!state.servings || weight <= 0 || state.rows.length === 0 || state.rows.some(row => !row.food || !row.grams)) return null
  return portionOf(dishPer100(state.rows.map(row => ({ per100: row.food!, grams: row.grams! })), weight), weight / state.servings)
})

function submit() {
  if (state.name.trim() === '') {
    problem.value = t('recipes.nameRequired')
    return
  }
  if (state.rows.length === 0 || state.rows.some(row => !row.grams || row.grams <= 0)) {
    problem.value = t('recipes.ingredientsRequired')
    return
  }
  problem.value = null
  emit('submit', {
    name: state.name.trim(),
    ingredients: state.rows.map(row => ({ foodId: row.foodId, grams: row.grams!, measure: measureOf(row) })),
    steps: state.steps.filter(step => step.text.trim() !== '').map(({ text, timerMin }) => ({ text: text.trim(), timerMin: timerMin ? Math.max(0.25, timerMin) : null })),
    minutes: state.minutes || null,
    cookedG: state.cookedG || null,
    servings: state.servings ?? 1
  })
}
</script>

<template>
  <form
    class="grid gap-5"
    novalidate
    @submit.prevent="submit"
  >
    <UFormField
      :label="t('recipes.name')"
      required
    >
      <UInput
        v-model="state.name"
        maxlength="120"
        class="w-full"
      />
    </UFormField>

    <UCard
      as="section"
      :aria-label="t('recipes.ingredients')"
    >
      <h2 class="font-medium text-highlighted">
        {{ t('recipes.ingredients') }}
      </h2>
      <ul
        v-if="state.rows.length > 0"
        class="mt-2 divide-y divide-default"
      >
        <li
          v-for="(row, index) in state.rows"
          :key="`${row.foodId}-${index}`"
          class="grid gap-2 py-3"
        >
          <div class="flex items-center gap-2">
            <span class="min-w-0 flex-1 text-default">{{ row.name }}</span>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              :aria-label="t('recipes.removeIngredient', { name: row.name })"
              @click="state.rows.splice(index, 1)"
            />
          </div>
          <div class="flex items-center gap-2">
            <NumberField
              v-model="row.grams"
              live
              :max="20000"
              :label="t('recipes.gramsOf', { name: row.name })"
              class="w-20 shrink-0"
            />
            <span class="text-sm text-muted">g</span>
            <template v-if="row.measure">
              <NumberField
                v-model="row.measure.count"
                :max="1000"
                :label="t('recipes.measure.count', { name: row.name })"
                class="ml-2 w-16 shrink-0"
              />
              <USelect
                :model-value="row.measure.unit as string"
                :items="unitItems"
                :aria-label="t('recipes.measure.unit', { name: row.name })"
                class="min-w-0 flex-1 sm:max-w-40"
                @update:model-value="setUnit(row, $event)"
              />
            </template>
            <UButton
              v-else
              :label="t('recipes.measure.add')"
              color="neutral"
              variant="link"
              size="sm"
              @click="setUnit(row, 'piece')"
            />
          </div>
          <OfferMatches :name="row.name" />
        </li>
      </ul>
      <UInput
        v-model="query"
        icon="i-lucide-search"
        :placeholder="t('recipes.addIngredient')"
        :aria-label="t('recipes.addIngredient')"
        autocomplete="off"
        class="mt-3 w-full"
        @keydown.enter.prevent
      />
      <ul
        v-if="results.length > 0"
        class="mt-1 divide-y divide-default"
      >
        <li
          v-for="food in results"
          :key="food.id"
        >
          <button
            type="button"
            class="w-full py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
            @click="add(food)"
          >
            <span class="block text-highlighted">{{ nameOf(food) }}</span>
            <span class="block text-sm text-muted tabular-nums">{{ t('nutrition.add.per100', { kcal: formatDecimal(food.kcal, 0), protein: formatDecimal(food.proteinG, 1) }) }}</span>
          </button>
          <OfferMatches
            :name="nameOf(food)"
            class="pb-2.5"
          />
        </li>
      </ul>
      <div
        v-if="searched"
        class="mt-3 grid justify-items-start gap-2"
      >
        <p
          v-if="results.length === 0"
          class="text-sm text-muted"
        >
          {{ t('recipes.noIngredient') }}
        </p>
        <UButton
          :label="t('recipes.ownIngredient')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="sm"
          @click="making = true"
        />
      </div>
    </UCard>

    <UCard
      as="section"
      :aria-label="t('recipes.steps')"
    >
      <h2 class="font-medium text-highlighted">
        {{ t('recipes.steps') }}
      </h2>
      <RecipeSteps v-model="state.steps" />
    </UCard>

    <div class="grid grid-cols-2 items-end gap-4 sm:grid-cols-3">
      <UFormField :label="t('recipes.servings')">
        <NumberField
          v-model="state.servings"
          integer
          live
          :min="1"
          :max="50"
          :label="t('recipes.servings')"
        />
      </UFormField>
      <UFormField
        :label="t('recipes.minutes')"
        :hint="t('common.optional')"
      >
        <NumberField
          v-model="state.minutes"
          integer
          :max="2880"
          :label="t('recipes.minutes')"
        />
      </UFormField>
      <UFormField
        :label="t('recipes.cooked')"
        :hint="t('common.optional')"
      >
        <NumberField
          v-model="state.cookedG"
          live
          :max="50000"
          :placeholder="total > 0 ? formatDecimal(total, 0) : undefined"
          :label="t('recipes.cooked')"
        />
      </UFormField>
    </div>
    <p class="-mt-2 text-sm text-muted">
      {{ t('recipes.cookedHelp') }}
    </p>

    <p
      v-if="portion"
      class="text-default tabular-nums"
    >
      {{ t('recipes.portion') }} {{ t('nutrition.add.portion', { kcal: formatDecimal(portion.kcal, 0), protein: formatDecimal(portion.proteinG, 1), fat: formatDecimal(portion.fatG, 1), carbs: formatDecimal(portion.carbsG, 1) }) }}
    </p>
    <UAlert
      v-if="problem"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />
    <UButton
      type="submit"
      :label="t('recipes.save')"
      :loading="loading"
      class="justify-self-start"
    />

    <UModal
      v-model:open="making"
      :title="t('nutrition.custom.title')"
      :description="t('nutrition.custom.lead')"
    >
      <template #body>
        <FoodForm
          :suggested-name="query.trim()"
          :loading="savingFood"
          @submit="createFood"
          @cancel="making = false"
        />
      </template>
    </UModal>
  </form>
</template>
