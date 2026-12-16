<script setup lang="ts">
import { type JournalEntry, type JournalEntryInput, findJournalTemplate } from '@baseline/shared'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useMindStore()
const today = useTodayStore()
const outbox = useOutbox()

const id = computed(() => String(route.params.id))
const entry = ref<JournalEntry | null>(null)
const errorKey = ref<string | null>(null)
const saving = ref(false)
const confirmingDelete = ref(false)

const name = computed(() => (entry.value ? (findJournalTemplate(entry.value.kind)?.name.pl ?? t('journal.title')) : t('journal.title')))

useHead({ title: () => `${name.value} · ${t('app.name')}` })

onMounted(async () => {
  outbox.listen()
  try {
    entry.value = await store.fetchEntry(id.value)
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

async function onSubmit(input: JournalEntryInput) {
  saving.value = true
  try {
    const sent = await store.saveEntry(id.value, input)
    toast.add({ title: sent ? t('journal.saved') : t('journal.savedOffline'), icon: 'i-lucide-check' })
    await navigateTo('/mind')
  } finally {
    saving.value = false
  }
}

async function onDelete() {
  confirmingDelete.value = false
  await store.removeEntry(id.value)
  await navigateTo('/mind', { replace: true })
}
</script>

<template>
  <div>
    <UButton
      to="/mind"
      :label="t('mind.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      :title="t(errorKey)"
    />
    <template v-else-if="entry">
      <PageHeader :title="name">
        <UButton
          :label="t('journal.delete')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          @click="confirmingDelete = true"
        />
      </PageHeader>
      <UCard>
        <JournalForm
          :entry="entry"
          :kind="entry.kind"
          :date="entry.date"
          :max-date="today.currentDate()"
          :submit-label="t('common.save')"
          :loading="saving"
          @submit="onSubmit"
        />
      </UCard>

      <UModal
        v-model:open="confirmingDelete"
        :title="t('journal.deleteTitle')"
        :description="t('journal.deleteBody')"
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
              :label="t('journal.delete')"
              color="error"
              @click="onDelete"
            />
          </div>
        </template>
      </UModal>
    </template>
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
