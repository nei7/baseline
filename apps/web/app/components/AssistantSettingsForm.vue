<script setup lang="ts">
import { ASSISTANT_DATA, type AssistantAllow, type AssistantState } from '@baseline/shared'

/**
 * Consent, part by part: what the assistant may read, where it goes, and what it is not. Used for
 * the first yes and for changing one's mind later.
 */
const props = defineProps<{
  state: AssistantState
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [allow: AssistantAllow] }>()

const { t } = useI18n()

const allow = reactive<AssistantAllow>({ ...props.state.allow })
</script>

<template>
  <form
    class="grid gap-5"
    @submit.prevent="emit('submit', { ...allow })"
  >
    <div class="grid gap-2 text-sm text-default">
      <p>{{ t('assistant.consent.where') }}</p>
      <!-- Left on from before the assistant was switched off: a yes here starts it again, so it is said here. -->
      <p v-if="!state.enabled && state.weekly.on">
        {{ t('assistant.week.auto.stillOn', { time: state.weekly.time }) }}
        <NuxtLink
          to="/assistant/settings"
          class="underline decoration-1 underline-offset-2"
        >{{ t('assistant.week.auto.change') }}</NuxtLink>
      </p>
      <p>
        {{ t('assistant.consent.provider') }}
        <a
          href="https://www.anthropic.com/legal/privacy"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ t('assistant.consent.privacy') }}</a>
      </p>
      <p>{{ t('assistant.consent.kept') }}</p>
    </div>

    <fieldset class="grid gap-4">
      <legend class="mb-3 font-medium text-highlighted">
        {{ t('assistant.consent.choose') }}
      </legend>
      <USwitch
        v-for="part in ASSISTANT_DATA"
        :key="part"
        v-model="allow[part]"
        :label="t(`assistant.data.${part}.name`)"
        :description="t(`assistant.data.${part}.what`)"
      />
    </fieldset>

    <p class="text-sm text-muted">
      {{ t('assistant.consent.limits') }}
    </p>

    <UButton
      type="submit"
      :label="submitLabel"
      :loading="loading"
      class="justify-self-start"
    />
  </form>
</template>
