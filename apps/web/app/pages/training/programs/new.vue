<script setup lang="ts">
import { type ProgramInput, findProgramTemplate, newId } from '@baseline/shared'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useTrainingStore()

useHead({ title: () => `${t('training.programs.newTitle')} · ${t('app.name')}` })

const template = (typeof route.query.template === 'string' ? findProgramTemplate(route.query.template) : undefined) ?? null

// Chosen once for this form, so sending it twice (a double tap, a retry) still makes one plan.
const id = newId()
const saving = ref(false)
/** A ready-made plan is filled in from the exercise list, so the form waits for it. */
const ready = ref(false)

onMounted(async () => {
  if (store.exercises.length === 0) await store.load()
  ready.value = true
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
      :description="template ? t('training.programs.newFromTemplate') : t('training.programs.newLead')"
    />
    <ProgramForm
      v-if="ready"
      :template="template"
      :submit-label="t('training.programs.create')"
      :loading="saving"
      @submit="onSubmit"
    />
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
