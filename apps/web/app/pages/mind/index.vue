<script setup lang="ts">
import { JOURNAL_TEMPLATES, type JournalEntry, findJournalTemplate } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/** The journal, how the last weeks felt, and the ways to sleep, the recovery, the pulse and the steps, and to where the days went. */
const { t, d } = useI18n()
const toast = useToast()
const store = useMindStore()
const nights = useNightsStore()
const today = useTodayStore()
const outbox = useOutbox()

useHead({ title: () => `${t('mind.title')} · ${t('app.name')}` })

onMounted(() => {
  outbox.listen()
  void store.load()
  void nights.load()
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  void store.load()
  void nights.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const shortDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', year: yearSaid(date, today.currentDate()), timeZone: 'UTC' })

const mood = computed<ChartSeries[]>(() => [
  { key: 'mood', label: t('mind.mood.series'), color: areaColor('mind'), mark: 'line', points: store.checkins.map(checkin => ({ date: checkin.date, value: checkin.mood })) }
])

const lastNight = computed(() => nights.nights.at(-1) ?? null)

/** The first words of an entry, for the list. */
function preview(entry: JournalEntry): string {
  const text = entry.title || entry.body || Object.values(entry.answers)[0] || ''
  return text.length > 90 ? `${text.slice(0, 90).trimEnd()}…` : text
}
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
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('nights.title') }}
            </h2>
            <p class="mt-1 text-sm text-muted first-letter:uppercase">
              {{ lastNight ? `${shortDate(lastNight.date)}: ${nightText('asleep', lastNight.asleepMin)}` : t('nights.about') }}
            </p>
          </div>
          <UButton
            to="/mind/sleep"
            :label="t('nights.open')"
            :aria-label="t('nights.openLabel')"
            color="neutral"
            variant="outline"
            class="shrink-0"
          />
        </div>
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('scores.recovery.title') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('scores.recovery.about') }}
            </p>
          </div>
          <UButton
            to="/mind/recovery"
            :label="t('scores.recovery.open')"
            :aria-label="t('scores.recovery.openLabel')"
            color="neutral"
            variant="outline"
            class="shrink-0"
          />
        </div>
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('signals.title') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('signals.about') }}
            </p>
          </div>
          <UButton
            to="/mind/signals"
            :label="t('signals.open')"
            :aria-label="t('signals.openLabel')"
            color="neutral"
            variant="outline"
            class="shrink-0"
          />
        </div>
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('time.title') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('time.about') }}
            </p>
          </div>
          <UButton
            to="/mind/time"
            :label="t('time.open')"
            :aria-label="t('time.openLabel')"
            color="neutral"
            variant="outline"
            class="shrink-0"
          />
        </div>
      </UCard>
    </div>
  </div>
</template>
