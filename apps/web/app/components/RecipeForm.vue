<script setup lang="ts">
import { type DishScore, type Food, type FoodInput, MEASURE_UNITS, type Measure, type Recipe, type RecipeInput, dishPer100, portionOf } from '@baseline/shared'

/**
 * A recipe: what goes in, what to do with it, how many portions it makes, what the finished dish
 * weighs if somebody weighed it, and photographs. An offer next to an ingredient leads away to the
 * page of the product, so what is written is kept until the recipe is saved, and is here on the
 * way back.
 */
const props = defineProps<{
  recipe?: Recipe
  loading?: boolean
  /** What the unsaved recipe is kept under. */
  draft: string
}>()
const emit = defineEmits<{ submit: [recipe: RecipeInput] }>()

const { t } = useI18n()
const toast = useToast()
const store = useNutritionStore()
const offers = useOffersStore()
const products = useProductsStore()
const recipes = useRecipesStore()
const { foodOf, saveFor, checkText } = useCardFood()

// What is on offer stands next to the ingredients, those added and those found, and products of the shops are found too.
onMounted(() => {
  void offers.ensure()
  void products.load()
})

const written = (): RecipeDraft => ({
  name: props.recipe?.name ?? '',
  servings: (props.recipe?.servings ?? 2) as number | null,
  minutes: (props.recipe?.minutes ?? null) as number | null,
  cookedG: (props.recipe?.cookedG ?? null) as number | null,
  rows: (props.recipe?.ingredients ?? []).map(({ foodId, name, grams, measure }) => ({ foodId, name, grams, measure: measure && { ...measure }, food: null })),
  steps: (props.recipe?.steps ?? []).map(({ text, timerMin, pictureId }, id) => ({ id, text, timerMin, pictureId: pictureId ?? null })),
  pictureId: props.recipe?.pictureId ?? null
})
const problem = ref<string | null>(null)

// ---- what is not saved yet --------------------------------------------------------------------

const kept = recipes.drafts.get(props.draft)
const state = reactive<RecipeDraft>(copyOf(kept ?? written()))
/** The person is back at something not saved: said once, with a way to begin again. */
const isBack = ref(kept !== undefined)

watch(state, () => {
  // Written and taken back is nothing to keep.
  if (JSON.stringify(state) === JSON.stringify(written())) recipes.drafts.delete(props.draft)
  else recipes.drafts.set(props.draft, copyOf(state))
}, { deep: true })

function startOver() {
  Object.assign(state, written())
  isBack.value = false
}

const sendingDish = ref(false)
const sendingStep = ref(false)
const sending = computed(() => sendingDish.value || sendingStep.value)

// ---- finding an ingredient --------------------------------------------------------------------

const query = ref('')
const results = ref<Food[]>([])
/** What the results are for: what is typed runs ahead of them. */
const answered = ref('')
const found = computed(() => foundBy(answered.value, results.value, products.cards))
/** The search has an answer. It matches loosely, so there may be results and still not the right one. */
const searched = ref(false)
let asked = 0
const search = useDebounceFn(async () => {
  const mine = ++asked
  const asking = query.value
  const items = asking.trim().length < 2 ? [] : (await store.search(asking)).items
  if (mine !== asked) return
  results.value = items
  answered.value = asking
  searched.value = asking.trim().length >= 2
}, 250)
watch(query, () => void search())

const nameOf = (food: Food) => food.namePl ?? food.name

function add(food: Food) {
  state.rows.push({ foodId: food.id, name: nameOf(food), grams: food.lastGrams ?? food.servingG ?? 100, measure: null, food })
  query.value = ''
  results.value = []
  answered.value = ''
  searched.value = false
  problem.value = null
}

// ---- a product that is not there yet ----------------------------------------------------------

const making = ref(false)
const savingFood = ref(false)
/** The thing from a shop being made a food, and the one being looked up. */
const source = ref<ShelfCard | null>(null)
const opening = ref<string | null>(null)

function make(card: ShelfCard | null) {
  source.value = card
  making.value = true
}

/** Adds the food it is; one that is not there yet is made from its label. */
async function openCard(card: ShelfCard) {
  opening.value = card.id
  try {
    const food = await foodOf(card)
    if (food) add(food)
    else make(card)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    opening.value = null
  }
}

async function createFood(input: FoodInput) {
  savingFood.value = true
  try {
    add(await saveFor(source.value, input))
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

function setUnit(row: IngredientRow, value: string) {
  const unit = MEASURE_UNITS.find(known => known === value)
  row.measure = unit ? { count: row.measure?.count ?? 1, unit } : null
}

/** A measure without a number says nothing and is left out. */
const measureOf = (row: IngredientRow): Measure | null => (row.measure?.count ? { count: row.measure.count, unit: row.measure.unit } : null)

// ---- what it adds up to -----------------------------------------------------------------------

const total = computed(() => state.rows.reduce((sum, row) => sum + (row.grams ?? 0), 0))
/** A first look at a portion, once every ingredient was picked here; the server works out the saved one. */
const portion = computed(() => {
  const weight = state.cookedG ?? total.value
  if (!state.servings || weight <= 0 || state.rows.length === 0 || state.rows.some(row => !row.food || !row.grams)) return null
  return portionOf(dishPer100(state.rows.map(row => ({ per100: row.food!, grams: row.grams! })), weight), weight / state.servings)
})

// ---- how the dish scores ----------------------------------------------------------------------

/** What goes in, as the server is asked about it; null while an amount is missing. */
const lines = computed(() => (state.rows.length === 0 || state.rows.some(row => !row.grams || row.grams <= 0) ? null : state.rows.map(row => ({ foodId: row.foodId, grams: row.grams! }))))
/** undefined while the server has not been asked, and where it cannot be reached: then there is nothing to show. */
const score = ref<DishScore | null | undefined>(props.recipe && !kept ? props.recipe.score : undefined)
let scored = 0
const rate = useDebounceFn(async () => {
  const mine = ++scored
  const asking = lines.value
  if (!asking) {
    score.value = undefined
    return
  }
  const answer = await recipes.score(asking).catch(() => undefined)
  if (mine === scored) score.value = answer
}, 600)
watch(() => JSON.stringify(lines.value), () => void rate(), { immediate: kept !== undefined })

function submit() {
  // Saved now, it would be saved without the photograph that is on its way.
  if (sending.value) return
  if (state.name.trim() === '') {
    problem.value = t('recipes.nameRequired')
    return
  }
  if (state.rows.length === 0 || state.rows.some(row => !row.grams || row.grams <= 0)) {
    problem.value = t('recipes.ingredientsRequired')
    return
  }
  const wordless = state.steps.findIndex(step => step.pictureId !== null && step.text.trim() === '')
  if (wordless >= 0) {
    problem.value = t('recipes.stepTextRequired', { n: wordless + 1 })
    return
  }
  problem.value = null
  emit('submit', {
    name: state.name.trim(),
    ingredients: state.rows.map(row => ({ foodId: row.foodId, grams: row.grams!, measure: measureOf(row) })),
    steps: state.steps.filter(step => step.text.trim() !== '').map(({ text, timerMin, pictureId }) => ({ text: text.trim(), timerMin: timerMin ? Math.max(0.25, timerMin) : null, pictureId })),
    minutes: state.minutes || null,
    cookedG: state.cookedG || null,
    servings: state.servings ?? 1,
    pictureId: state.pictureId
  })
}
</script>

<template>
  <form
    class="grid gap-5"
    novalidate
    @submit.prevent="submit"
  >
    <UAlert
      v-if="isBack"
      color="neutral"
      variant="subtle"
      icon="i-lucide-pencil-line"
      :title="t('recipes.draft.title')"
      :description="t('recipes.draft.lead')"
      :actions="[{ label: t('recipes.draft.startOver'), color: 'neutral', variant: 'outline', onClick: startOver }]"
      close
      @update:open="isBack = false"
    />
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

    <div class="grid gap-1.5">
      <p class="text-sm font-medium text-default">
        {{ t('recipes.photo') }} <span class="font-normal text-muted">{{ t('common.optional') }}</span>
      </p>
      <PicturePicker
        v-model="state.pictureId"
        v-model:sending="sendingDish"
        :what="t('recipes.dish')"
      />
    </div>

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
          <OfferMatches
            :name="row.name"
            :food-id="row.foodId"
          />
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
      <FoodResults
        v-if="searched"
        :found="found"
        :opening="opening"
        with-offers
        class="mt-3"
        @pick="add"
        @open="openCard"
      />
      <div
        v-if="searched"
        class="mt-3 grid justify-items-start gap-2"
      >
        <p
          v-if="found.foods.length === 0 && found.shops.length === 0"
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
          @click="make(null)"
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
      <RecipeSteps
        v-model="state.steps"
        v-model:sending="sendingStep"
      />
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
    <UCard v-if="score !== undefined">
      <DishScore :score="score" />
    </UCard>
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
      :disabled="sending"
      class="justify-self-start"
    />

    <UModal
      v-model:open="making"
      :title="t('nutrition.custom.title')"
      :description="source ? checkText(source) : t('nutrition.custom.lead')"
    >
      <template #body>
        <FoodForm
          :key="source?.id"
          :initial="source ? startOf(source) : undefined"
          :suggested-name="query.trim()"
          :loading="savingFood"
          @submit="createFood"
          @cancel="making = false"
        />
      </template>
    </UModal>
  </form>
</template>
