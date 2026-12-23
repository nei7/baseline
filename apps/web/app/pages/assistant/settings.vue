<script setup lang="ts">
import { type AssistantAllow, type AssistantWeekly, WEEKLY_TIME } from '@baseline/shared'

/** What the assistant may read, whether it writes the review of the week by itself, what it cost this month, and the way to switch it off. */
const { t } = useI18n()
const toast = useToast()
const store = useAssistantStore()

useHead({ title: () => `${t('assistant.settings.title')} · ${t('app.name')}` })

onMounted(() => void store.loadState())

const saving = ref(false)

async function save(enabled: boolean, allow: AssistantAllow) {
  saving.value = true
  try {
    await store.saveSettings({ enabled, allow })
    toast.add({ title: t(enabled ? 'assistant.settings.saved' : 'assistant.settings.switchedOff'), icon: 'i-lucide-check' })
    await navigateTo('/assistant')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const savingWeekly = ref(false)

/** Kept at once, like a reminder: there is no button to forget. */
async function saveWeekly(weekly: AssistantWeekly) {
  savingWeekly.value = true
  try {
    await store.saveWeekly(weekly)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    savingWeekly.value = false
  }
}
</script>

<template>
  <div>
    <UButton
      to="/assistant"
      :label="t('assistant.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader :title="t('assistant.settings.title')" />

    <USkeleton
      v-if="!store.state"
      class="h-64 rounded-lg"
    />
    <div
      v-else
      class="grid gap-6"
    >
      <UCard>
        <AssistantSettingsForm
          :state="store.state"
          :submit-label="t('common.save')"
          :loading="saving"
          @submit="save(true, $event)"
        />
      </UCard>

      <!-- Also with the assistant off, when this was left on: it would start again with the next yes. -->
      <UCard
        v-if="store.state.enabled || store.state.weekly.on"
        as="section"
        :aria-label="t('assistant.week.title')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('assistant.week.title') }}
        </h2>
        <USwitch
          :model-value="store.state.weekly.on"
          :label="t('assistant.week.auto.switch')"
          :description="t('assistant.week.auto.when')"
          :disabled="savingWeekly"
          class="mt-3"
          @update:model-value="saveWeekly({ on: $event, time: store.state.weekly.time })"
        />
        <UFormField
          v-if="store.state.weekly.on"
          :label="t('assistant.week.auto.hour')"
          class="mt-4"
        >
          <UInput
            type="time"
            :model-value="store.state.weekly.time"
            :disabled="savingWeekly"
            class="w-32"
            @change="saveWeekly({ on: true, time: ($event.target as HTMLInputElement).value.slice(0, 5) || WEEKLY_TIME })"
          />
        </UFormField>
        <p class="mt-4 text-sm text-muted">
          {{ t('assistant.week.auto.note') }}
        </p>
      </UCard>

      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('assistant.settings.cost') }}
        </h2>
        <p class="mt-1 text-default tabular-nums">
          {{ t('assistant.settings.spent', { spent: formatDecimal(store.state.spentUsd), budget: formatDecimal(store.state.budgetUsd) }) }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ t('assistant.settings.costNote', { model: store.state.model ?? '' }) }}
        </p>
      </UCard>

      <UCard v-if="store.state.enabled">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="font-medium text-highlighted">
              {{ t('assistant.settings.off') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('assistant.settings.offNote') }}
            </p>
          </div>
          <UButton
            :label="t('assistant.settings.offButton')"
            color="neutral"
            variant="outline"
            class="shrink-0"
            :disabled="saving"
            @click="save(false, store.state.allow)"
          />
        </div>
      </UCard>
    </div>
  </div>
</template>
