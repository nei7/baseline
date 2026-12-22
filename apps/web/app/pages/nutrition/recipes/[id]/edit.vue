<script setup lang="ts">
import type { Recipe, RecipeInput } from '@baseline/shared'

/** Changing one's own recipe, or removing it. */
const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const store = useRecipesStore()

const id = String(route.params.id)
const recipe = ref<Recipe | null>(null)
const errorKey = ref<string | null>(null)
const saving = ref(false)

useHead({ title: () => `${recipe.value?.name ?? t('recipes.edit')} · ${t('app.name')}` })

onMounted(async () => {
  try {
    const found = await store.open(id)
    // A ready-made one is nobody's to change: what there is to do is to copy it.
    if (found.ready) await navigateTo({ path: '/nutrition/recipes/new', query: { from: id } }, { replace: true })
    else recipe.value = found
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

async function save(input: RecipeInput) {
  saving.value = true
  try {
    await store.save(id, input)
    store.drafts.delete(id)
    toast.add({ title: t('recipes.saved'), icon: 'i-lucide-check' })
    await navigateTo(`/nutrition/recipes/${id}`, { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  try {
    await store.remove(id)
    store.drafts.delete(id)
    await navigateTo('/nutrition/recipes', { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}
</script>

<template>
  <div>
    <UButton
      :to="`/nutrition/recipes/${id}`"
      :label="recipe?.name ?? t('recipes.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader :title="t('recipes.edit')">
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
      v-else-if="recipe"
      :recipe="recipe"
      :draft="id"
      :loading="saving"
      @submit="save"
    />
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
