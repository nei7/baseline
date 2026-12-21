<script setup lang="ts">
import { MAX_IDEA_SERVINGS, type RecipeIdea, mealsFrom, namesToGet, portionOf } from '@baseline/shared'
import type { MealIdea } from '~/stores/meals'

/**
 * What to cook out of the picked products: at once, and free, the recipes that are there already;
 * and new ones composed by the model, when the person asks for them.
 */
const emit = defineEmits<{ choose: [] }>()

const { t, n } = useI18n()
const toast = useToast()
const meals = useMealsStore()
const recipes = useRecipesStore()
const offers = useOffersStore()
const assistant = useAssistantStore()
const { timeText } = useKitchenText()

onMounted(() => {
  void recipes.load()
  void assistant.loadState()
  if (!offers.loaded) void offers.load()
})

const isEmpty = computed(() => meals.picked.length === 0)

// ---- recipes that are there -------------------------------------------------------------------

/** Their own and the ready ones as the same rows. One composed below and saved since is shown there. */
const known = computed(() => {
  const composed = new Set(meals.ideas.map(idea => idea.id))
  return [
    ...(recipes.own ?? []).filter(recipe => !composed.has(recipe.id)).map(({ id, name, minutes, ingredients, food }) => ({ id, name, minutes, own: true, ingredients: ingredients.map(ingredient => ingredient.name), ...portionOf(food, food.servingG ?? 100) })),
    ...(recipes.ready ?? []).map(({ id, name, minutes, ingredients, kcal, proteinG }) => ({ id, name, minutes, own: false, ingredients, kcal, proteinG }))
  ]
})
const fitting = computed(() => mealsFrom(known.value, recipe => recipe.ingredients, meals.picked))

const STEP = 6
const count = ref(STEP)
watch(() => meals.picked, () => (count.value = STEP))

const lineOf = ({ minutes, kcal, proteinG }: (typeof known.value)[number]) =>
  [minutes ? timeText(minutes) : null, t('mealCreator.perPortion', { kcal: formatDecimal(kcal, 0), protein: formatDecimal(proteinG, 0) })].filter(Boolean).join(' · ')

// ---- new ones ---------------------------------------------------------------------------------

const servings = ref(2)
const problem = ref<string | null>(null)
const nothing = ref(false)
const usd = (value: number) => n(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

async function compose() {
  problem.value = null
  nothing.value = false
  try {
    nothing.value = (await meals.compose(servings.value)) === 0
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  }
  void assistant.loadState()
}

const unfolded = ref<string[]>([])
const toggle = (id: string) => (unfolded.value = unfolded.value.includes(id) ? unfolded.value.filter(other => other !== id) : [...unfolded.value, id])

const usesOf = ({ ingredients }: RecipeIdea) => [...new Set(ingredients.flatMap(({ product }) => product ?? []))]
const needsOf = ({ ingredients }: RecipeIdea) => namesToGet(ingredients.filter(({ product }) => product === null).map(({ name }) => name))

const isSaved = (id: string) => recipes.own?.some(recipe => recipe.id === id) ?? false
const saving = ref<string | null>(null)

async function save({ id, recipe: { name, ingredients, steps, minutes, servings } }: MealIdea) {
  saving.value = id
  try {
    await recipes.save(id, { name, ingredients: ingredients.map(({ foodId, grams, measure }) => ({ foodId, grams, measure })), steps, minutes, cookedG: null, servings })
    toast.add({ title: t('recipes.saved'), icon: 'i-lucide-check' })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = null
  }
}

const buying = ref(false)
const bought = shallowRef<RecipeIdea | null>(null)
function buy(recipe: RecipeIdea) {
  bought.value = recipe
  buying.value = true
}
</script>

<template>
  <!-- One column of its own width, or a long name of a product makes the page wider than a phone. -->
  <div class="grid grid-cols-1 gap-6">
    <section :aria-label="t('mealCreator.picked')">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-medium text-highlighted">
          {{ t('mealCreator.picked') }}
        </h2>
        <UButton
          v-if="!isEmpty"
          :label="t('mealCreator.clear')"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="meals.clear()"
        />
      </div>
      <p
        v-if="isEmpty"
        class="mt-1 text-sm text-muted"
      >
        {{ t('mealCreator.empty') }}
      </p>
      <ul
        v-else
        class="mt-2 flex flex-wrap gap-2"
      >
        <li
          v-for="thing in meals.picked"
          :key="thing.id"
          class="flex max-w-full items-center gap-1 rounded-md border border-default py-0.5 pr-0.5 pl-2.5 text-sm"
        >
          <span class="min-w-0 truncate text-default">{{ thing.name }}</span>
          <span class="shrink-0 text-muted">{{ thing.chain }}</span>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('mealCreator.removeNamed', { name: thing.name })"
            @click="meals.remove(thing.id)"
          />
        </li>
      </ul>
      <UButton
        :label="isEmpty ? t('mealCreator.choose') : t('mealCreator.chooseMore')"
        icon="i-lucide-plus"
        :color="isEmpty ? 'primary' : 'neutral'"
        :variant="isEmpty ? 'solid' : 'outline'"
        class="mt-3"
        @click="emit('choose')"
      />
    </section>

    <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
      <section
        v-if="!isEmpty"
        :aria-label="t('mealCreator.ready')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('mealCreator.ready') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('mealCreator.readyLead') }}
        </p>
        <UAlert
          v-if="recipes.errorKey"
          color="error"
          variant="subtle"
          icon="i-lucide-wifi-off"
          :title="t(recipes.errorKey)"
          :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void recipes.load() }]"
          class="mt-3"
        />
        <USkeleton
          v-else-if="!recipes.own && !recipes.ready"
          class="mt-3 h-40 rounded-lg"
        />
        <p
          v-else-if="fitting.length === 0"
          class="mt-3 text-sm text-default"
        >
          {{ t('mealCreator.readyNone') }}
        </p>
        <template v-else>
          <ul class="mt-1 divide-y divide-default">
            <li
              v-for="{ recipe, uses, needs } in fitting.slice(0, count)"
              :key="recipe.id"
              class="py-3"
            >
              <NuxtLink
                :to="`/nutrition/recipes/${recipe.id}`"
                class="flex items-center justify-between gap-3 focus-visible:outline-3 focus-visible:outline-primary/40"
              >
                <span class="min-w-0">
                  <span class="block font-medium text-highlighted">{{ recipe.name }}</span>
                  <span class="block text-sm text-muted tabular-nums">{{ recipe.own ? `${t('mealCreator.own')} · ` : '' }}{{ lineOf(recipe) }}</span>
                </span>
                <UIcon
                  name="i-lucide-chevron-right"
                  class="size-5 shrink-0 text-dimmed"
                />
              </NuxtLink>
              <MealUses
                :uses="uses"
                :needs="needs"
                class="mt-1"
              />
            </li>
          </ul>
          <UButton
            v-if="fitting.length > count"
            :label="t('products.more')"
            icon="i-lucide-chevron-down"
            color="neutral"
            variant="outline"
            class="mt-2"
            @click="count += STEP"
          />
        </template>
      </section>

      <section
        v-if="!isEmpty || meals.ideas.length > 0"
        :aria-label="t('mealCreator.new')"
        class="grid grid-cols-1 gap-4"
      >
        <div>
          <h2 class="font-medium text-highlighted">
            {{ t('mealCreator.new') }}
          </h2>
          <p
            v-if="assistant.state && !assistant.state.available"
            class="mt-1 text-sm text-muted"
          >
            {{ t('mealCreator.noModel') }}
          </p>
        </div>

        <div
          v-if="assistant.state?.available && !isEmpty"
          class="grid gap-3 rounded-lg bg-elevated p-4 text-sm text-default"
        >
          <p>{{ t('mealCreator.where') }}</p>
          <p class="text-muted">
            {{ t('mealCreator.cost') }} {{ t('offers.leaflet.spent', { spent: usd(assistant.state.spentUsd), budget: usd(assistant.state.budgetUsd) }) }}
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <PortionStepper
              v-model="servings"
              :max="MAX_IDEA_SERVINGS"
            />
            <UButton
              :label="meals.composing ? t('mealCreator.composing') : t('mealCreator.compose')"
              icon="i-lucide-sparkles"
              :loading="meals.composing"
              @click="compose"
            />
          </div>
        </div>
        <p
          v-if="nothing"
          role="status"
          class="text-sm text-default"
        >
          {{ t('mealCreator.newNone') }}
        </p>
        <UAlert
          v-if="problem"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="problem"
        />

        <template v-if="meals.ideas.length > 0">
          <p class="text-sm text-muted">
            {{ t('mealCreator.check') }}
          </p>
          <ul class="grid grid-cols-1 gap-4">
            <li
              v-for="idea in meals.ideas"
              :key="idea.id"
              class="rounded-lg border border-default p-4"
            >
              <div class="flex items-start justify-between gap-2">
                <h3 class="font-medium text-highlighted">
                  {{ idea.recipe.name }}
                </h3>
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('mealCreator.dropNamed', { name: idea.recipe.name })"
                  @click="meals.dropIdea(idea.id)"
                />
              </div>
              <RecipeProposal
                :recipe="idea.recipe"
                :folded="!unfolded.includes(idea.id)"
              >
                <MealUses
                  :uses="usesOf(idea.recipe)"
                  :needs="needsOf(idea.recipe)"
                  class="mt-2"
                />
                <RecipeCost
                  :ingredients="idea.recipe.ingredients"
                  :factor="1"
                  :portions="idea.recipe.servings"
                  class="mt-2"
                />
              </RecipeProposal>
              <div class="mt-3 flex flex-wrap gap-2">
                <UButton
                  :label="unfolded.includes(idea.id) ? t('mealCreator.fold') : t('mealCreator.unfold')"
                  :aria-label="unfolded.includes(idea.id) ? t('mealCreator.foldNamed', { name: idea.recipe.name }) : t('mealCreator.unfoldNamed', { name: idea.recipe.name })"
                  :aria-expanded="unfolded.includes(idea.id)"
                  :icon="unfolded.includes(idea.id) ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  @click="toggle(idea.id)"
                />
                <UButton
                  v-if="isSaved(idea.id)"
                  :to="`/nutrition/recipes/${idea.id}`"
                  :label="t('mealCreator.saved')"
                  :aria-label="t('mealCreator.savedNamed', { name: idea.recipe.name })"
                  icon="i-lucide-check"
                  color="neutral"
                  variant="outline"
                  size="sm"
                />
                <UButton
                  v-else
                  :label="t('mealCreator.save')"
                  :aria-label="t('mealCreator.saveNamed', { name: idea.recipe.name })"
                  icon="i-lucide-bookmark"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :loading="saving === idea.id"
                  @click="save(idea)"
                />
                <UButton
                  :label="t('mealCreator.buy')"
                  :aria-label="t('mealCreator.buyNamed', { name: idea.recipe.name })"
                  icon="i-lucide-shopping-basket"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  @click="buy(idea.recipe)"
                />
              </div>
            </li>
          </ul>
        </template>
      </section>
    </div>

    <RecipeShoppingModal
      v-if="bought"
      v-model:open="buying"
      :ingredients="bought.ingredients"
      :factor="1"
    />
  </div>
</template>
