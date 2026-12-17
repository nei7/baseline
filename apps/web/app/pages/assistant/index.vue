<script setup lang="ts">
import type { AssistantAllow } from '@baseline/shared'

/**
 * The front page of the assistant: the first time, what it is and the question of consent; later
 * a place to ask, the summaries of today and this week, and earlier conversations.
 */
const { t, d } = useI18n()
const toast = useToast()
const store = useAssistantStore()

useHead({ title: () => `${t('assistant.title')} · ${t('app.name')}` })

const errorKey = ref<string | null>(null)
const loaded = ref(false)

async function load() {
  errorKey.value = null
  try {
    await store.loadFront()
    if (!store.state) throw new ApiProblem('network', 0)
    loaded.value = true
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}
onMounted(load)

const saving = ref(false)

async function agree(allow: AssistantAllow) {
  saving.value = true
  try {
    await store.saveSettings({ enabled: true, allow })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function ask(text: string) {
  const id = store.begin()
  void store.ask(text)
  await navigateTo(`/assistant/${id}`)
}

const ideas = ['day', 'week', 'habit', 'meal'] as const
const when = (instant: string) => d(new Date(instant), { day: 'numeric', month: 'long' })
</script>

<template>
  <div>
    <PageHeader
      :title="t('assistant.title')"
      :description="t('assistant.lead')"
    >
      <UButton
        v-if="store.ready"
        to="/assistant/settings"
        icon="i-lucide-sliders-horizontal"
        color="neutral"
        variant="ghost"
        :aria-label="t('assistant.settings.title')"
      />
    </PageHeader>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <USkeleton
      v-else-if="!loaded || !store.state"
      class="h-64 rounded-lg"
    />

    <UAlert
      v-else-if="!store.state.available"
      color="neutral"
      variant="subtle"
      icon="i-lucide-plug-zap"
      :title="t('assistant.off.title')"
      :description="t('assistant.off.body')"
    />

    <UCard v-else-if="!store.state.enabled">
      <h2 class="mb-3 text-lg font-medium text-highlighted">
        {{ t('assistant.consent.title') }}
      </h2>
      <AssistantSettingsForm
        :state="store.state"
        :submit-label="t('assistant.consent.agree')"
        :loading="saving"
        @submit="agree"
      />
    </UCard>

    <div
      v-else
      class="grid gap-6"
    >
      <div class="grid gap-3">
        <AssistantComposer
          :placeholder="t('assistant.composer.first')"
          @send="ask"
        />
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="idea in ideas"
            :key="idea"
            :label="t(`assistant.ideas.${idea}`)"
            color="neutral"
            variant="outline"
            size="sm"
            @click="ask(t(`assistant.ideas.${idea}`))"
          />
        </div>
      </div>

      <AssistantSummaryCard
        kind="day"
        :summary="store.summaries.day"
      />
      <AssistantSummaryCard
        kind="week"
        :summary="store.summaries.week"
      />

      <section v-if="store.conversations.length > 0">
        <h2 class="font-medium text-highlighted">
          {{ t('assistant.earlier') }}
        </h2>
        <ul class="mt-2 divide-y divide-default">
          <li
            v-for="conversation in store.conversations"
            :key="conversation.id"
          >
            <NuxtLink
              :to="`/assistant/${conversation.id}`"
              class="flex items-center justify-between gap-3 py-3 focus-visible:outline-3 focus-visible:outline-primary/40"
            >
              <span class="min-w-0 truncate text-default">{{ conversation.title }}</span>
              <span class="shrink-0 text-sm text-muted">{{ when(conversation.lastMessageAt) }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
