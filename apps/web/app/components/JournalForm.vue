<script setup lang="ts">
import { type JournalEntry, type JournalEntryInput, type JournalKind, findJournalTemplate } from '@baseline/shared'

/**
 * A journal entry, for writing and for changing: the questions of its kind, and free text. Any
 * of it may be left empty, as long as something is written.
 */
const props = defineProps<{
  entry?: JournalEntry | null
  /** The kind of a new entry. */
  kind: JournalKind
  /** The day a new entry is for. */
  date: string
  maxDate: string
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [entry: JournalEntryInput] }>()

const { t } = useI18n()

const kind = props.entry?.kind ?? props.kind
const template = findJournalTemplate(kind)
const prompts = template?.prompts ?? []

const state = reactive({
  date: props.entry?.date ?? props.date,
  title: props.entry?.title ?? '',
  body: props.entry?.body ?? '',
  answers: Object.fromEntries(prompts.map(prompt => [prompt.key, props.entry?.answers[prompt.key] ?? ''])) as Record<string, string>
})

const problem = ref<string | null>(null)

function onSubmit() {
  const answers = Object.fromEntries(Object.entries(state.answers).map(([key, text]) => [key, text.trim()]).filter(([, text]) => text !== ''))
  if (state.body.trim() === '' && Object.keys(answers).length === 0) {
    problem.value = t('journal.form.empty')
    return
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(state.date) || state.date > props.maxDate) {
    problem.value = t('journal.form.dateInvalid')
    return
  }
  problem.value = null
  emit('submit', { date: state.date, kind, title: state.title.trim() || null, body: state.body.trim(), answers })
}
</script>

<template>
  <form
    class="grid gap-5"
    novalidate
    @submit.prevent="onSubmit"
  >
    <p
      v-if="template"
      class="text-sm text-muted"
    >
      {{ template.lead.pl }}
    </p>

    <UFormField
      v-for="prompt in prompts"
      :key="prompt.key"
      :label="prompt.label.pl"
      :help="prompt.help?.pl"
    >
      <UTextarea
        v-model="state.answers[prompt.key]"
        :rows="2"
        autoresize
        maxlength="5000"
        class="w-full"
      />
    </UFormField>

    <UFormField :label="prompts.length > 0 ? t('journal.form.more') : t('journal.form.body')">
      <UTextarea
        v-model="state.body"
        :rows="prompts.length > 0 ? 3 : 10"
        autoresize
        maxlength="20000"
        class="w-full"
      />
    </UFormField>

    <div class="grid gap-5 sm:grid-cols-[1fr_12rem]">
      <UFormField
        :label="t('journal.form.title')"
        :hint="t('common.optional')"
      >
        <UInput
          v-model="state.title"
          maxlength="120"
          class="w-full"
        />
      </UFormField>
      <UFormField :label="t('journal.form.date')">
        <UInput
          v-model="state.date"
          type="date"
          :max="maxDate"
          class="w-full"
        />
      </UFormField>
    </div>

    <UAlert
      v-if="problem"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />

    <div>
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
        size="lg"
      />
    </div>
  </form>
</template>
