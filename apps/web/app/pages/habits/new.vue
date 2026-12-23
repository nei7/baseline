<script setup lang="ts">
import { type HabitInput, findHabitTemplate, newId } from '@baseline/shared'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const { save } = useHabitActions()

useHead({ title: () => `${t('habits.newTitle')} · ${t('app.name')}` })

const template = findHabitTemplate(typeof route.query.template === 'string' ? route.query.template : null) ?? null

// Chosen once for this form, so sending it twice (a double tap, a retry) still makes one habit.
const id = newId()
const saving = ref(false)

async function onSubmit(habit: Omit<HabitInput, 'effectiveFrom'>) {
  saving.value = true
  try {
    await save(id, habit)
    toast.add({ title: t('habits.created'), icon: 'i-lucide-check' })
    await navigateTo('/', { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader
      :title="t('habits.newTitle')"
      :description="template ? t('habits.newFromTemplate') : t('habits.newLead')"
    />
    <div class="grid gap-6">
      <UCard v-if="template">
        <p class="text-xs font-medium text-muted">
          {{ t('library.whatItIs') }}
        </p>
        <p class="mt-1 text-sm text-default">
          {{ template.how.pl }}
        </p>
      </UCard>
      <UCard>
        <HabitForm
          :template="template"
          :submit-label="t('habits.create')"
          :loading="saving"
          @submit="onSubmit"
        />
      </UCard>
    </div>
  </div>
</template>
