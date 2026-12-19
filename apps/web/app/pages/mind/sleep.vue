<script setup lang="ts">
import { CHINOY_2021, MILLER_2022, NUNAN_2010, USUAL_MIN_NIGHTS, VAN_HEES_2015, VAN_HEES_2018, countedHere, diffDays, nightLines, sleepHoursOf } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/**
 * Nights measured by a strap or a watch: one night at a time, next to what is usual for the same
 * person, and the last months, the last year or all of them as a chart. No score and no verdict: the
 * devices are not that exact, and the page says how exact they are.
 */
const { t, d } = useI18n()
const toast = useToast()
const session = useSessionStore()
const today = useTodayStore()
const store = useNightsStore()
const momentText = useMomentText()

useHead({ title: () => `${t('nights.title')} · ${t('app.name')}` })

const period = ref<NightPeriod>('months')

onMounted(() => void openWide())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load(period.value)
})

/** Whether some tracker has more nights than are shown. */
const more = computed(() => store.trackers.some(({ id, nights }) => nights > store.nights.filter(item => item.tracker === id).length))

/**
 * The last months, unless there is hardly a night in them and there are more from before: a few alone
 * would pass for all there is. Then as far back as it takes, until the person chooses for themselves.
 */
async function openWide() {
  if (!await store.load(period.value)) return
  for (const next of ['year', 'all'] as const) {
    const before = period.value
    if (store.nights.length >= USUAL_MIN_NIGHTS || !more.value) return
    period.value = next
    const loaded = await store.load(next)
    if (period.value !== next) return
    if (!loaded) {
      period.value = before
      return
    }
  }
}

async function choosePeriod(next: NightPeriod) {
  const before = period.value
  period.value = next
  if (await store.load(next)) return
  // Unless another one was chosen meanwhile.
  if (period.value === next) period.value = before
  toast.add({ title: t('nights.periodFailed'), color: 'error' })
}

// ---- one night ----------------------------------------------------------------------------------

/** The day of the night on the screen; the latest one until another is chosen. */
const chosen = ref<string | null>(null)
const index = computed(() => {
  const found = store.nights.findIndex(night => night.date === chosen.value)
  return found === -1 ? store.nights.length - 1 : found
})
const night = computed(() => store.nights[index.value] ?? null)

function step(by: number) {
  chosen.value = store.nights[index.value + by]?.date ?? chosen.value
}

/** To the night nearest to a day. A year that is still being typed is a day too, only long before the first night. */
function goTo(day: string) {
  const [first, last] = [store.nights[0], store.nights.at(-1)]
  if (!first || !last || day < first.date || day > last.date) return
  const away = (date: string) => Math.abs(diffDays(day, date))
  chosen.value = store.nights.reduce((nearest, item) => (away(item.date) < away(nearest.date) ? item : nearest)).date
}

const figures = computed(() => {
  const shown = night.value
  if (!shown) return []
  return NIGHT_METRICS.flatMap((metric) => {
    const value = nightValue(shown, metric)
    if (value === null) return []
    const usual = usualOf(store.nights, shown, metric, store.trackers)
    return [{ metric, text: nightText(metric, value), usual: usual && usualText(metric, usual) }]
  })
})

const stages = computed(() => {
  const shown = night.value
  if (!shown) return []
  return ([['deep', shown.deepMin], ['rem', shown.remMin], ['light', shown.lightMin]] as const).flatMap(([stage, minutes]) => (minutes === null ? [] : [{ stage, text: formatMinutes(minutes) }]))
})

const dayLabel = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: yearSaid(date, today.currentDate()), timeZone: 'UTC' })
const clock = (moment: string) => d(new Date(moment), { hour: '2-digit', minute: '2-digit', timeZone: session.me?.profile?.timeZone })

// ---- many nights --------------------------------------------------------------------------------

const periods = (Object.keys(NIGHT_PERIODS) as NightPeriod[]).map(value => ({ label: t(`nights.periods.${value}`), value }))
/** Without older nights there is nothing to choose from. */
const longer = computed(() => period.value !== 'months' || more.value)

const metric = ref<NightMetric>('asleep')
/** Without what nothing here measures. */
const tabs = computed(() =>
  NIGHT_METRICS.filter(value => store.nights.some(item => nightValue(item, value) !== null)).map(value => ({ label: t(`nights.short.${value}`), value }))
)
const chart = computed(() =>
  nightLines(store.nights.map(item => ({ date: item.date, tracker: shownUnder(store.trackers, item.tracker), value: metric.value === 'asleep' ? sleepHoursOf(item) : nightValue(item, metric.value) })))
)
/** The main tracker first, with a whole line; those of the others are broken. */
const series = computed(() => {
  const { lines } = chart.value
  return store.trackers
    .flatMap(({ id, name }) => lines.filter(line => line.tracker === id).map(line => ({ name, points: line.points })))
    .map(({ name, points }, index): ChartSeries => ({
      key: `${index}`,
      label: lines.length === 1 ? t(`nights.metrics.${metric.value}`) : name,
      color: areaColor('mind'),
      mark: 'line',
      dashed: index > 0,
      points
    }))
})
/** Whether one line on the chart has nights of more than one tracker. */
const mixed = computed(() => {
  const measured = [...new Set(store.nights.filter(item => metric.value === 'asleep' || nightValue(item, metric.value) !== null).map(item => item.tracker))]
  return new Set(measured.map(id => shownUnder(store.trackers, id))).size < measured.length
})
const notes = computed(() => [
  ...(chart.value.weekly ? [t('nights.weekly')] : []),
  ...(series.value.length > 1 ? [t('nights.severalLines')] : []),
  ...(mixed.value ? [t('nights.joinedLine')] : [])
])

/** Whether some of the nights were worked out by the Android app, from a strap it reads by itself. */
const own = computed(() => store.nights.some(item => countedHere(item.tracker)))
const sources = computed(() => [MILLER_2022, CHINOY_2021, NUNAN_2010, ...(own.value ? [VAN_HEES_2018, VAN_HEES_2015] : [])])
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
    <PageHeader
      :title="t('nights.title')"
      :description="t('nights.lead')"
    />

    <UAlert
      v-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load(period) }]"
    />
    <div
      v-else-if="!store.loaded"
      class="grid gap-6"
    >
      <USkeleton class="h-56 rounded-lg" />
      <USkeleton class="h-64 rounded-lg" />
    </div>
    <UCard v-else-if="!night">
      <h2 class="font-medium text-highlighted">
        {{ t('nights.emptyTitle') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('nights.emptyBody') }}
      </p>
      <UButton
        to="/settings"
        :label="t('nav.settings')"
        color="neutral"
        variant="outline"
        class="mt-4"
      />
    </UCard>

    <div
      v-else
      class="grid gap-6"
    >
      <UCard
        as="section"
        aria-labelledby="night-title"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h2
              id="night-title"
              class="font-medium text-highlighted first-letter:uppercase"
            >
              {{ dayLabel(night.date) }}
            </h2>
            <p class="mt-0.5 text-sm text-muted tabular-nums">
              {{ [`${clock(night.startedAt)} – ${clock(night.endedAt)}`, store.trackerOf(night)?.name].filter(Boolean).join(' · ') }}
            </p>
          </div>
          <div class="flex shrink-0 gap-1">
            <UButton
              icon="i-lucide-chevron-left"
              color="neutral"
              variant="ghost"
              :aria-label="t('nights.previous')"
              :disabled="index <= 0"
              @click="step(-1)"
            />
            <UButton
              icon="i-lucide-chevron-right"
              color="neutral"
              variant="ghost"
              :aria-label="t('nights.next')"
              :disabled="index >= store.nights.length - 1"
              @click="step(1)"
            />
          </div>
        </div>

        <UFormField
          v-if="period !== 'months'"
          :label="t('nights.goTo')"
          class="mt-4"
        >
          <UInput
            type="date"
            :model-value="night.date"
            :min="store.nights[0]?.date"
            :max="store.nights.at(-1)?.date"
            class="w-full"
            @update:model-value="goTo"
          />
        </UFormField>

        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
          <div
            v-for="figure in figures"
            :key="figure.metric"
          >
            <dt class="text-sm text-muted">
              {{ t(`nights.metrics.${figure.metric}`) }}
            </dt>
            <dd>
              <span class="block text-2xl font-semibold text-highlighted tabular-nums">{{ figure.text }}</span>
              <span
                v-if="figure.usual"
                class="block text-sm text-muted tabular-nums"
              >{{ t('nights.usual', { range: figure.usual }) }}</span>
            </dd>
          </div>
        </dl>
        <p class="mt-4 text-sm text-muted">
          {{ figures.some(figure => figure.usual) ? t('nights.usualNote') : t('nights.usualLater', { n: USUAL_MIN_NIGHTS }) }}
        </p>

        <template v-if="stages.length > 0">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ t('nights.stagesTitle') }}
          </h3>
          <dl class="mt-2 grid grid-cols-3 gap-4">
            <div
              v-for="stage in stages"
              :key="stage.stage"
            >
              <dt class="text-sm text-muted">
                {{ t(`nights.stages.${stage.stage}`) }}
              </dt>
              <dd class="font-medium text-highlighted tabular-nums">
                {{ stage.text }}
              </dd>
            </div>
          </dl>
        </template>
      </UCard>

      <UCard
        as="section"
        :aria-label="t('nights.many')"
      >
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 class="font-medium text-highlighted">
            {{ t('nights.many') }}
          </h2>
          <UTabs
            v-if="longer"
            :model-value="period"
            :items="periods"
            :content="false"
            color="neutral"
            variant="link"
            size="sm"
            @update:model-value="value => void choosePeriod(value as NightPeriod)"
          />
        </div>
        <UTabs
          v-model="metric"
          :items="tabs"
          :content="false"
          color="neutral"
          size="sm"
          class="mt-3"
        />
        <LineChart
          v-if="series.reduce((count, { points }) => count + points.length, 0) >= 2"
          :series="series"
          :weekly="chart.weekly"
          :unit="nightUnit(metric)"
          :label="t(`nights.metrics.${metric}`)"
          :digits="metric === 'asleep' ? 1 : nightDigits(metric)"
          class="mt-3"
        />
        <p
          v-else
          class="mt-3 text-sm text-muted"
        >
          {{ t('nights.chartEmpty') }}
        </p>
        <p
          v-if="notes.length > 0"
          class="mt-3 text-sm text-muted"
        >
          {{ notes.join(' ') }}
        </p>
        <!-- A plain link: the browser saves the file itself, also in the installed app. -->
        <UButton
          href="/api/v1/nights/export"
          external
          download
          :label="t('nights.download')"
          icon="i-lucide-download"
          color="neutral"
          variant="outline"
          class="mt-4"
        />
      </UCard>

      <UCard>
        <details class="text-sm text-muted">
          <summary class="cursor-pointer font-medium text-highlighted">
            {{ t('nights.evidence.title') }}
          </summary>
          <div class="mt-3 grid gap-2">
            <p>{{ t('nights.evidence.sleep') }}</p>
            <p>{{ t('nights.evidence.stages') }}</p>
            <p v-if="own">
              {{ t('nights.evidence.own') }}
            </p>
            <p>{{ t('nights.evidence.hrv') }}</p>
            <p>{{ t('nights.evidence.limits') }}</p>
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

      <p
        v-if="store.syncedAt"
        class="text-center text-sm text-dimmed"
      >
        {{ t('nights.synced', { when: momentText(store.syncedAt) }) }}
      </p>
    </div>
  </div>
</template>
