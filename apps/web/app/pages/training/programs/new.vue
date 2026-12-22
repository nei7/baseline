<script setup lang="ts">
import { type ProgramInput, newId } from '@baseline/shared'

const { t } = useI18n()
const toast = useToast()
const store = useTrainingStore()

useHead({ title: () => `${t('training.programs.newTitle')} · ${t('app.name')}` })

// Chosen once for this form, so sending it twice (a double tap, a retry) still makes one plan.
const id = newId()
const saving = ref(false)

onMounted(async () => {
  if (store.exercises.length === 0) await store.load()
})

async function onSubmit(program: ProgramInput) {
  saving.value = true
  try {
    await store.saveProgram(id, program)
    toast.add({ title: t('training.programs.created'), icon: 'i-lucide-check' })
    await navigateTo('/training', { replace: true })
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
      :title="t('training.programs.newTitle')"
      :description="t('training.programs.newLead')"
    />
    <ProgramForm
      :submit-label="t('training.programs.create')"
      :loading="saving"
      @submit="onSubmit"
    />
  </div>
</template>
