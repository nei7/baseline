<script setup lang="ts">
import { BELL_2023, COLEMAN_2024, STALL_DAYS, STALL_SESSIONS, type Stall } from '@baseline/shared'

/**
 * An exercise that has been standing still: what that means here, what can be checked or tried,
 * and how little is known about the most popular way out.
 */
defineProps<{ stall: Stall }>()

const { t, d } = useI18n()

const IDEAS = ['recovery', 'step', 'lighter', 'change'] as const
const sources = [BELL_2023, COLEMAN_2024]
const day = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', timeZone: 'UTC' })
</script>

<template>
  <UCard
    as="section"
    aria-labelledby="stall-title"
  >
    <h2
      id="stall-title"
      class="font-medium text-highlighted"
    >
      {{ t('training.stall.title') }}
    </h2>
    <p class="mt-1 text-sm text-default">
      {{ t('training.stall.body', { date: day(stall.since), n: stall.sessions }, stall.sessions) }}
    </p>
    <ul class="mt-3 grid list-disc gap-1.5 pl-5 text-sm text-default">
      <li
        v-for="idea in IDEAS"
        :key="idea"
      >
        {{ t(`training.stall.idea.${idea}`) }}
      </li>
    </ul>
    <details class="mt-3 text-sm text-muted">
      <summary class="cursor-pointer">
        {{ t('training.stall.evidence') }}
      </summary>
      <div class="mt-2 grid gap-2">
        <p>{{ t('training.stall.evidenceBody') }}</p>
        <p>{{ t('training.stall.rule', { sessions: STALL_SESSIONS, weeks: STALL_DAYS / 7 }) }}</p>
        <ul class="grid gap-1">
          <li
            v-for="source in sources"
            :key="source.url"
          >
            <a
              :href="source.url"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-1 underline-offset-2"
            >{{ source.citation }}</a>
          </li>
        </ul>
      </div>
    </details>
  </UCard>
</template>
