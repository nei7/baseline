<script setup lang="ts">
import type { Recipe } from '@baseline/shared'

/** The person's recipes, each with what one portion brings. */
const { t } = useI18n()
const api = useApi()

useHead({ title: () => `${t('recipes.title')} · ${t('app.name')}` })

const recipes = ref<Recipe[] | null>(null)
const errorKey = ref<string | null>(null)

async function load() {
  errorKey.value = null
  try {
    recipes.value = (await unwrap(api.GET('/api/v1/recipes'))).items
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}
onMounted(load)

const perPortion = (recipe: Recipe) => {
  const share = (recipe.food.servingG ?? 100) / 100
  return t('recipes.line', { kcal: formatDecimal(recipe.food.kcal * share, 0), protein: formatDecimal(recipe.food.proteinG * share, 0), grams: formatDecimal(recipe.food.servingG, 0) })
}
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('recipes.title')"
      :description="t('recipes.lead')"
    >
      <UButton
        to="/nutrition/recipes/new"
        :label="t('recipes.new')"
        icon="i-lucide-plus"
      />
    </PageHeader>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <USkeleton
      v-else-if="!recipes"
      class="h-40 rounded-lg"
    />
    <p
      v-else-if="recipes.length === 0"
      class="text-sm text-muted"
    >
      {{ t('recipes.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="recipe in recipes"
        :key="recipe.id"
      >
        <NuxtLink
          :to="`/nutrition/recipes/${recipe.id}`"
          class="flex items-center justify-between gap-3 py-3 focus-visible:outline-3 focus-visible:outline-primary/40"
        >
          <span class="min-w-0">
            <span class="block truncate font-medium text-highlighted">{{ recipe.name }}</span>
            <span class="block text-sm text-muted tabular-nums">{{ perPortion(recipe) }}</span>
          </span>
          <UIcon
            name="i-lucide-chevron-right"
            class="size-5 shrink-0 text-dimmed"
          />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
