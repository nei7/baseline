<script setup lang="ts">
import { type Recipe, type RecipeInput, newId } from '@baseline/shared'

/** Writing a recipe down, from nothing or from a ready-made one (`?from=`), which then becomes one's own. */
const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const store = useRecipesStore()

useHead({ title: () => `${t('recipes.new')} · ${t('app.name')}` })

const from = typeof route.query.from === 'string' ? route.query.from : null
const source = ref<Recipe | null>(null)
const errorKey = ref<string | null>(null)
const saving = ref(false)
/** One id for this page, so a request that is repeated makes no second recipe. */
const id = newId()
const draft = from ? `new:${from}` : 'new'

onMounted(async () => {
  if (!from) return
  try {
    source.value = await store.open(from)
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

async function save(input: RecipeInput) {
  saving.value = true
  try {
    await store.save(id, input)
    store.drafts.delete(draft)
    toast.add({ title: t('recipes.saved'), icon: 'i-lucide-check' })
    await navigateTo(`/nutrition/recipes/${id}`, { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <UButton
      :to="from ? `/nutrition/recipes/${from}` : '/nutrition/recipes'"
      :label="source?.name ?? t('recipes.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('recipes.new')"
      :description="source ? t('recipes.copyLead') : undefined"
    />
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="t(errorKey)"
    />
    <RecipeForm
      v-else-if="!from || source"
      :recipe="source ?? undefined"
      :draft="draft"
      :loading="saving"
      @submit="save"
    />
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
