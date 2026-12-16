<script setup lang="ts">
import { JOURNAL_KINDS, type JournalEntryInput, type JournalKind, findJournalTemplate, newId } from '@baseline/shared'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useMindStore()
const today = useTodayStore()
const outbox = useOutbox()

const asked = typeof route.query.kind === 'string' ? route.query.kind : 'free'
const kind: JournalKind = (JOURNAL_KINDS as readonly string[]).includes(asked) ? (asked as JournalKind) : 'free'
const template = findJournalTemplate(kind)

useHead({ title: () => `${template?.name.pl ?? t('journal.title')} · ${t('app.name')}` })

onMounted(() => outbox.listen())

// Chosen once for this form, so sending it twice (a double tap, a retry) still makes one entry.
const id = newId()
const saving = ref(false)

async function onSubmit(entry: JournalEntryInput) {
  saving.value = true
  try {
    const sent = await store.saveEntry(id, entry)
    toast.add({ title: sent ? t('journal.saved') : t('journal.savedOffline'), icon: 'i-lucide-check' })
    await navigateTo('/mind', { replace: true })
  } finally {
    saving.value = false
  }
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
    <PageHeader :title="template?.name.pl ?? t('journal.title')" />
    <UCard>
      <JournalForm
        :kind="kind"
        :date="today.currentDate()"
        :max-date="today.currentDate()"
        :submit-label="t('journal.save')"
        :loading="saving"
        @submit="onSubmit"
      />
    </UCard>
  </div>
</template>
