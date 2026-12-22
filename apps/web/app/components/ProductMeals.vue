<script setup lang="ts">
import { mealsFrom } from '@baseline/shared'
import { type ShelfCard, isToCookFrom, pickOf } from '~/utils/products'

/**
 * A few recipes a thing goes into, the person's own and those of the app, and the way to the meal
 * creator, where more can be picked for it. Nothing at all when no recipe asks for it.
 */
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()
const recipes = useRecipesStore()
const meals = useMealsStore()
const { pick } = useProductActions()

onMounted(() => {
  if (!recipes.own || !recipes.ready) void recipes.load()
})

const MOST = 4
const fitting = computed(() => (isToCookFrom(props.card) ? mealsFrom(recipeRows(recipes.own, recipes.ready), recipe => recipe.ingredients, [pickOf(props.card)]) : []))

async function cook() {
  if (!meals.pickedIds.has(props.card.id)) pick(props.card)
  await navigateTo({ path: '/nutrition/products', query: { tab: 'meals' } })
}
</script>

<template>
  <section
    v-if="fitting.length > 0"
    :aria-label="t('productPage.meals.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.meals.title') }}
    </h2>
    <ul class="grid grid-cols-1 gap-x-8 lg:grid-cols-2">
      <!-- What is used is this thing: the page is about it. -->
      <MealRow
        v-for="{ recipe, needs } in fitting.slice(0, MOST)"
        :key="recipe.id"
        :recipe="recipe"
        :uses="[]"
        :needs="needs"
        class="border-b border-default"
      />
    </ul>
    <UButton
      :label="t('productPage.meals.cook')"
      icon="i-lucide-chef-hat"
      color="neutral"
      variant="outline"
      class="mt-3"
      @click="cook"
    />
  </section>
</template>
