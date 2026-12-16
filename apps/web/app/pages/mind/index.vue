<script setup lang="ts">
import { JOURNAL_TEMPLATES, type JournalEntry, QUESTIONNAIRES, QUESTIONNAIRE_IDS, findJournalTemplate, isDue } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/** The journal, how the last weeks felt, the questionnaires and the safety plan in one place. */
const { t, d } = useI18n()
const toast = useToast()
const store = useMindStore()
const today = useTodayStore()
const outbox = useOutbox()

useHead({ title: () => `${t('mind.title')} · ${t('app.name')}` })

onMounted(() => {
  outbox.listen()
  void store.load()
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const shortDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const mood = computed<ChartSeries[]>(() => [
  { key: 'mood', label: t('mind.mood.series'), color: areaColor('mind'), mark: 'line', points: store.checkins.map(checkin => ({ date: checkin.date, value: checkin.mood })) }
])

/** The first words of an entry, for the list. */
function preview(entry: JournalEntry): string {
  const text = entry.title || entry.body || Object.values(entry.answers)[0] || ''
  return text.length > 90 ? `${text.slice(0, 90).trimEnd()}…` : text
}

const questionnaires = computed(() =>
  QUESTIONNAIRE_IDS.map((id) => {
    const last = store.responses[id].at(-1) ?? null
    return { id, last, due: isDue(QUESTIONNAIRES[id], last?.date ?? null, today.currentDate()) }
  })
)
</script>

<template>
  <div>
    <PageHeader
      :title="t('mind.title')"
      :description="t('mind.lead')"
    />

    <div class="grid gap-6">
      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
      />

      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('journal.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('journal.lead') }}
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <UButton
            v-for="(template, index) in JOURNAL_TEMPLATES"
            :key="template.kind"
            :to="`/mind/journal/new?kind=${template.kind}`"
            :label="template.name.pl"
            :icon="index === 0 ? 'i-lucide-pencil' : undefined"
            :color="index === 0 ? 'primary' : 'neutral'"
            :variant="index === 0 ? 'solid' : 'outline'"
          />
        </div>

        <ul
          v-if="store.entries.length > 0"
          class="mt-4 divide-y divide-default"
        >
          <li
            v-for="entry in store.entries.slice(0, 12)"
            :key="entry.id"
          >
            <NuxtLink
              :to="`/mind/journal/${entry.id}`"
              class="flex items-center gap-3 py-3"
            >
              <span class="min-w-0 flex-1">
                <span class="block text-sm text-muted first-letter:uppercase">{{ shortDate(entry.date) }} · {{ findJournalTemplate(entry.kind)?.name.pl }}</span>
                <span class="block truncate text-default">{{ preview(entry) }}</span>
              </span>
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
        <p
          v-else-if="store.loaded"
          class="mt-4 text-sm text-muted"
        >
          {{ t('journal.empty') }}
        </p>
      </UCard>

      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('mind.mood.title') }}
        </h2>
        <LineChart
          v-if="store.checkins.length >= 2"
          :series="mood"
          :unit="t('mind.mood.unit')"
          :label="t('mind.mood.title')"
          :digits="0"
          class="mt-3"
        />
        <p class="mt-3 text-sm text-muted">
          {{ store.checkins.length >= 2 ? t('mind.mood.note') : t('mind.mood.empty') }}
        </p>
      </UCard>

      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('questionnaires.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('questionnaires.lead') }}
        </p>
        <ul class="mt-2 divide-y divide-default">
          <li
            v-for="item in questionnaires"
            :key="item.id"
          >
            <NuxtLink
              :to="`/mind/questionnaires/${item.id}`"
              class="flex items-center gap-3 py-3"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-highlighted">{{ t(`questionnaires.names.${item.id}`) }}</span>
                <span class="block text-sm text-muted">
                  <template v-if="item.last">{{ t('questionnaires.last', { date: shortDate(item.last.date), score: item.last.score, max: QUESTIONNAIRES[item.id].maxScore }) }}</template>
                  <template v-else>{{ t('questionnaires.never') }}</template>
                </span>
              </span>
              <UBadge
                v-if="item.due"
                :label="t('questionnaires.due')"
                color="primary"
                variant="subtle"
              />
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
      </UCard>

      <UCard>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('safetyPlan.title') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ store.plan ? t('safetyPlan.ready') : t('safetyPlan.missing') }}
            </p>
          </div>
          <UButton
            to="/mind/safety-plan"
            :label="store.plan ? t('safetyPlan.open') : t('safetyPlan.write')"
            color="neutral"
            variant="outline"
            class="shrink-0 self-start"
          />
        </div>
      </UCard>

      <UButton
        to="/help"
        :label="t('nav.help')"
        icon="i-lucide-life-buoy"
        color="neutral"
        variant="outline"
        class="justify-self-start"
      />
    </div>
  </div>
</template>
