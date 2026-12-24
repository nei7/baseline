<script setup lang="ts">
import { type Recipe, portionOf } from '@baseline/shared'

/** A recipe to read: for how many, what goes in, what to do, and where to go from here. */
const { t } = useI18n()
const route = useRoute()
const store = useRecipesStore()
const offers = useOffersStore()
const products = useProductsStore()
const { timeText, gramsText } = useKitchenText()

const id = String(route.params.id)
const recipe = ref<Recipe | null>(null)
const errorKey = ref<string | null>(null)
const portions = ref(1)

useHead({ title: () => `${recipe.value?.name ?? t('recipes.title')} · ${t('app.name')}` })

onMounted(async () => {
  void offers.load()
  void products.load()
  try {
    const found = await store.open(id)
    portions.value = found.servings
    recipe.value = found
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

const factor = computed(() => portions.value / (recipe.value?.servings ?? 1))
const portionG = computed(() => recipe.value?.food.servingG ?? 100)
const portion = computed(() => (recipe.value ? portionOf(recipe.value.food, portionG.value) : null))
/** A copy kept on the device by an earlier version does not say what some ingredients leave out. */
const atLeast = computed(() => recipe.value?.atLeast ?? [])

const buying = ref(false)
const logging = ref(false)
</script>

<template>
  <div>
    <UButton
      :to="{ path: '/nutrition/recipes', query: { tab: recipe?.ready ? 'ready' : undefined } }"
      :label="t('recipes.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="t(errorKey)"
    />
    <USkeleton
      v-else-if="!recipe || !portion"
      class="h-64 rounded-lg"
    />
    <div
      v-else
      class="grid gap-6"
    >
      <header>
        <PhotoFrame
          v-if="recipe.pictureId"
          :id="recipe.pictureId"
          :alt="t('recipes.photoOf', { name: recipe.name })"
          class="mb-4 aspect-video w-full object-cover sm:max-w-xl"
        />
        <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
          {{ recipe.name }}
        </h1>
        <p class="mt-1 text-sm text-muted tabular-nums">
          <template v-if="recipe.minutes">
            {{ timeText(recipe.minutes) }} ·
          </template>{{ t('recipes.portion') }} {{ t('nutrition.add.portion', { kcal: formatDecimal(portion.kcal, 0), protein: formatDecimal(portion.proteinG, 0), fat: formatDecimal(portion.fatG, 0), carbs: formatDecimal(portion.carbsG, 0) }) }}
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <UButton
            v-if="recipe.steps.length > 0"
            :to="{ path: `/nutrition/recipes/${id}/cook`, query: { portions } }"
            :label="t('recipes.start')"
            icon="i-lucide-chef-hat"
          />
          <UButton
            :label="t('recipes.toShopping')"
            icon="i-lucide-shopping-basket"
            color="neutral"
            variant="outline"
            @click="buying = true"
          />
          <UButton
            :label="t('recipes.toDiary')"
            icon="i-lucide-notebook-pen"
            color="neutral"
            variant="outline"
            @click="logging = true"
          />
          <UButton
            :to="recipe.ready ? { path: '/nutrition/recipes/new', query: { from: id } } : `/nutrition/recipes/${id}/edit`"
            :label="recipe.ready ? t('recipes.copy') : t('recipes.edit')"
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
          />
        </div>
      </header>

      <!-- A copy kept on the device before dishes had a score has none to show. -->
      <UCard v-if="recipe.score !== undefined">
        <DishScore :score="recipe.score" />
      </UCard>

      <UCard
        as="section"
        :aria-label="t('productInside.values')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('productInside.values') }}
        </h2>
        <ValuesTable
          :columns="[{ label: t('recipes.perPortion', { size: gramsText(portionG) }), values: portion }, { label: t('claims.per100g'), values: recipe.food }]"
          :at-least="atLeast"
          class="mt-2"
        />
        <p class="mt-2 text-sm text-muted">
          {{ recipe.ready ? t('recipes.readyNote') : t('recipes.valuesFrom') }}
          <template v-if="atLeast.length > 0">
            {{ t('recipes.valuesAtLeast') }}
          </template>
        </p>
      </UCard>

      <UCard>
        <NutrientsInside
          :of="{ recipe: id }"
          :size="gramsText(portionG)"
        />
      </UCard>

      <UCard
        as="section"
        :aria-label="t('recipes.ingredients')"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-medium text-highlighted">
            {{ t('recipes.ingredients') }}
          </h2>
          <PortionStepper v-model="portions" />
        </div>
        <RecipeIngredients
          :ingredients="recipe.ingredients"
          :factor="factor"
          class="mt-3"
        />
        <RecipeCost
          :ingredients="recipe.ingredients"
          :factor="factor"
          :portions="portions"
          class="mt-3 border-t border-default pt-3"
        />
      </UCard>

      <UCard
        as="section"
        :aria-label="t('recipes.steps')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('recipes.steps') }}
        </h2>
        <ol
          v-if="recipe.steps.length > 0"
          class="mt-3 grid gap-4"
        >
          <li
            v-for="(step, index) in recipe.steps"
            :key="index"
            class="flex gap-3"
          >
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full bg-elevated text-sm font-medium text-highlighted tabular-nums"
              aria-hidden="true"
            >{{ index + 1 }}</span>
            <div class="min-w-0 pt-0.5">
              <p class="whitespace-pre-line text-default">
                {{ step.text }}
              </p>
              <p
                v-if="step.timerMin"
                class="mt-1 inline-flex items-center gap-1 text-sm text-muted tabular-nums"
              >
                <UIcon
                  name="i-lucide-timer"
                  class="size-4"
                />{{ timeText(step.timerMin) }}
              </p>
              <PhotoFrame
                v-if="step.pictureId"
                :id="step.pictureId"
                :alt="t('recipes.stepPhotoOf', { n: index + 1 })"
                class="mt-2 max-h-80 w-auto max-w-full"
              />
            </div>
          </li>
        </ol>
        <template v-else>
          <p class="mt-2 text-sm text-muted">
            {{ t('recipes.noSteps') }}
          </p>
          <UButton
            :to="`/nutrition/recipes/${id}/edit`"
            :label="t('recipes.addSteps')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            class="mt-3"
          />
        </template>
      </UCard>

      <RecipeShoppingModal
        v-model:open="buying"
        :ingredients="recipe.ingredients"
        :factor="factor"
      />
      <RecipeLogModal
        v-model:open="logging"
        :recipe="recipe"
      />
    </div>
  </div>
</template>
