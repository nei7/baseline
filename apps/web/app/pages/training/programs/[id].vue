<script setup lang="ts">
import type { ProgramInput } from '@baseline/shared'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useTrainingStore()

const id = computed(() => String(route.params.id))
const loaded = ref(false)
const saving = ref(false)
const confirmingDelete = ref(false)

const program = computed(() => store.pack?.programs.find(item => item.id === id.value) ?? null)

useHead({ title: () => `${program.value?.name ?? t('training.programs.title')} · ${t('app.name')}` })

onMounted(async () => {
  await store.load()
  loaded.value = true
})

async function onSubmit(input: ProgramInput) {
  saving.value = true
  try {
    await store.saveProgram(id.value, input)
    toast.add({ title: t('training.programs.saved'), icon: 'i-lucide-check' })
    await navigateTo('/training/programs')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function onDelete() {
  saving.value = true
  try {
    await store.removeProgram(id.value)
    confirmingDelete.value = false
    await navigateTo('/training/programs', { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <USkeleton
      v-if="!loaded"
      class="h-64 rounded-lg"
    />
    <UAlert
      v-else-if="!program"
      color="neutral"
      variant="subtle"
      :title="store.errorKey ? t(store.errorKey) : t('training.programs.notFound')"
      :actions="[{ label: t('training.programs.title'), color: 'neutral', variant: 'outline', to: '/training/programs' }]"
    />
    <template v-else>
      <PageHeader
        :title="program.name"
        :description="t('training.programs.editLead')"
      >
        <UButton
          :label="t('training.programs.delete')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          @click="confirmingDelete = true"
        />
      </PageHeader>
      <ProgramForm
        :key="program.updatedAt"
        :program="program"
        :submit-label="t('common.save')"
        :loading="saving"
        @submit="onSubmit"
      />

      <UModal
        v-model:open="confirmingDelete"
        :title="t('training.programs.deleteTitle', { name: program.name })"
        :description="t('training.programs.deleteBody')"
      >
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="confirmingDelete = false"
            />
            <UButton
              :label="t('training.programs.delete')"
              color="error"
              :loading="saving"
              @click="onDelete"
            />
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
