<script setup lang="ts">
import { type Food, type Recipe, type RecipeInput, dishPer100, portionOf } from '@baseline/shared'

/** A recipe: what goes in, how much the finished dish weighs if somebody weighed it, and how many portions it makes. */
const props = defineProps<{ recipe?: Recipe, loading?: boolean }>()
const emit = defineEmits<{ submit: [recipe: RecipeInput] }>()

const { t } = useI18n()
const store = useNutritionStore()

interface Row { foodId: string, name: string, grams: number | null, food: Food | null }

const state = reactive({
  name: props.recipe?.name ?? '',
  servings: (props.recipe?.servings ?? 2) as number | null,
  cookedG: (props.recipe?.cookedG ?? null) as number | null,
  rows: (props.recipe?.ingredients ?? []).map((ingredient): Row => ({ ...ingredient, food: null }))
})
const problem = ref<string | null>(null)

// ---- finding an ingredient --------------------------------------------------------------------

const query = ref('')
const results = ref<Food[]>([])
let asked = 0
const search = useDebounceFn(async () => {
  const mine = ++asked
  const found = query.value.trim().length < 2 ? [] : (await store.search(query.value)).items
  if (mine === asked) results.value = found.slice(0, 8)
}, 250)
watch(query, () => void search())

const nameOf = (food: Food) => food.namePl ?? food.name

function add(food: Food) {
  state.rows.push({ foodId: food.id, name: nameOf(food), grams: food.lastGrams ?? food.servingG ?? 100, food })
  query.value = ''
  results.value = []
  problem.value = null
}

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
  emit('submit', { name: state.name.trim(), ingredients: state.rows.map(({ foodId, grams }) => ({ foodId, grams: grams! })), cookedG: state.cookedG, servings: state.servings ?? 1 })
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
          class="flex items-center gap-2 py-2"
        >
          <span class="min-w-0 flex-1 text-default">{{ row.name }}</span>
          <NumberField
            v-model="row.grams"
            live
            :max="20000"
            :label="t('recipes.gramsOf', { name: row.name })"
            class="w-24 shrink-0"
          />
          <span class="text-sm text-muted">g</span>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            :aria-label="t('recipes.removeIngredient', { name: row.name })"
            @click="state.rows.splice(index, 1)"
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
        </li>
      </ul>
    </UCard>

    <div class="grid grid-cols-2 items-end gap-4">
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
  </form>
</template>
