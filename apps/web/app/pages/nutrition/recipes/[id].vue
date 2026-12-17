<script setup lang="ts">
import { type Recipe, type RecipeInput, newId } from '@baseline/shared'

/** Writing a recipe down, or changing one. `new` in the address stands for one that does not exist yet. */
const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const api = useApi()

const isNew = computed(() => route.params.id === 'new')
const recipe = ref<Recipe | null>(null)
const errorKey = ref<string | null>(null)
const saving = ref(false)
/** One id for this page, so a request that is repeated makes no second recipe. */
const id = isNew.value ? newId() : String(route.params.id)

useHead({ title: () => `${isNew.value ? t('recipes.new') : (recipe.value?.name ?? t('recipes.title'))} · ${t('app.name')}` })

onMounted(async () => {
  if (isNew.value) return
  try {
    recipe.value = (await unwrap(api.GET('/api/v1/recipes'))).items.find(other => other.id === id) ?? null
    if (!recipe.value) errorKey.value = 'errors.not_found'
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

async function save(input: RecipeInput) {
  saving.value = true
  try {
    await unwrap(api.PUT('/api/v1/recipes/{id}', { params: { path: { id } }, body: input }))
    toast.add({ title: t('recipes.saved'), icon: 'i-lucide-check' })
    await navigateTo('/nutrition/recipes')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  try {
    await unwrap(api.DELETE('/api/v1/foods/{id}', { params: { path: { id } } }))
    await navigateTo('/nutrition/recipes')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}
</script>

<template>
  <div>
    <UButton
      to="/nutrition/recipes"
      :label="t('recipes.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader :title="isNew ? t('recipes.new') : t('recipes.edit')">
      <UButton
        v-if="recipe"
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        :aria-label="t('recipes.remove')"
        @click="remove"
      />
    </PageHeader>
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="t(errorKey)"
    />
    <RecipeForm
      v-else-if="isNew || recipe"
      :recipe="recipe ?? undefined"
      :loading="saving"
      @submit="save"
    />
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
