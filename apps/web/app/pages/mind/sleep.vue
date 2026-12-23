<script setup lang="ts">
import {
  CHINOY_2021,
  LEOTA_2026,
  MILLER_2022,
  NUNAN_2010,
  OHAYON_2017,
  OWN_NIGHT_SOURCES,
  REGULAR_MIN_NIGHTS,
  SLEEP_SCORE_SOURCES,
  SLETTEN_2023,
  USUAL_MIN_NIGHTS,
  addDays,
  asleepShareOf,
  awakenings,
  countedHere,
  diffDays,
  latelyAndBefore,
  missingMinOf,
  nightLines,
  sleepHoursOf
} from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'
import type { NightBar } from '~/components/NightBars.vue'

/**
 * Nights measured by a strap or a watch: one night at a time, minute by minute where the tracker
 * says so, next to what is usual for the same person, and the nights before it as charts. The night
 * has a score, the app's own: the page shows what it is made of and says what it stands on, and how
 * exact the devices are.
 */
const { t, d } = useI18n()
const toast = useToast()
const session = useSessionStore()
const today = useTodayStore()
const store = useNightsStore()
const scores = useScoresStore()
const momentText = useMomentText()

useHead({ title: () => `${t('nights.title')} · ${t('app.name')}` })

const period = ref<NightPeriod>('months')
const timeZone = computed(() => session.me?.profile?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)

onMounted(() => void openWide())
useEventListener(document, 'visibilitychange', () => {
  // The pulse of a night may come later than the night itself, so it is asked for again as well.
  if (document.visibilityState === 'visible') void store.load(period.value).then(() => Promise.all([loadDetail(), loadScore()]))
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

/** The timeline and the pulse of the night. Without them the night is shown as the list has it. */
const detail = computed(() => (night.value ? store.detailOf(night.value.date) : null))
/** The day whose timeline was asked for and has not come yet. */
const asking = ref<string | null>(null)

async function loadDetail() {
  const date = night.value?.date
  if (!date) return
  asking.value = date
  await store.loadDetail(date)
  if (asking.value === date) asking.value = null
}
watch(() => night.value && `${night.value.date} ${night.value.updatedAt}`, () => void loadDetail(), { immediate: true })

/** What is said of the night in numbers, in this order. Waking up is counted on its timeline, and the mean pulse from its pulse. */
const FIGURES = ['fellAsleep', 'wokeUp', 'asleep', 'awake', 'share', 'awakenings', 'restingHr', 'meanHr', 'hrv', 'breaths'] as const

const figures = computed(() => {
  const shown = night.value
  if (!shown) return []
  const { stages = null, heart = null } = detail.value ?? {}
  const meanHr = heart && meanPulse(heart.beats)
  return FIGURES.flatMap((metric): { metric: (typeof FIGURES)[number], text: string, usual: string | null }[] => {
    if (metric === 'awakenings') return stages === null ? [] : [{ metric, text: `${awakenings(stages)}`, usual: null }]
    if (metric === 'meanHr') return meanHr === null ? [] : [{ metric, text: nightText('restingHr', meanHr), usual: null }]
    const value = nightValue(shown, metric, timeZone.value)
    if (value === null) return []
    const usual = usualOf(store.nights, shown, metric, store.trackers, timeZone.value)
    return [{ metric, text: nightText(metric, value), usual: usual && usualText(metric, usual) }]
  })
})

/** The stages as parts of the night, when the tracker told all of them, each next to what is usual. */
const stageParts = computed(() => {
  const shown = night.value
  const minutes = shown && stageMinutes(shown)
  if (!shown || !minutes) return null
  return STAGE_KEYS.map((key) => {
    const usual = usualOf(store.nights, shown, key, store.trackers)
    return { key, minutes: minutes[key], usual: usual && usualText(key, usual) }
  })
})
/** What a tracker that told only some of them says. */
const someStages = computed(() => {
  const shown = night.value
  if (!shown) return []
  return ([['deep', shown.deepMin], ['rem', shown.remMin], ['light', shown.lightMin]] as const).flatMap(([stage, minutes]) => (minutes === null ? [] : [{ stage, text: formatMinutes(minutes) }]))
})
/** How long nothing was written down in the night, in minutes. */
const gap = computed(() => missingMinOf(detail.value?.stages ?? ''))
/** A timeline worked out by the Android app shows the likeliest stage, and its minutes add up how likely each was. */
const ownTimeline = computed(() => night.value !== null && countedHere(night.value.tracker) && (detail.value?.stages ?? null) !== null)

const dayLabel = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: yearSaid(date, today.currentDate()), timeZone: 'UTC' })

// ---- the score of the night ---------------------------------------------------------------------

/** The scores of the thirty days that end on the night, for the ring and for the bars under it. */
async function loadScore() {
  const date = night.value?.date
  if (date) await scores.loadUpTo(date)
}
watch(() => night.value?.date, () => void loadScore(), { immediate: true })

/** The score the server worked out for the day, when it is of this very night and not of another tracker's. */
const score = computed(() => {
  const shown = night.value
  const found = shown && scores.dayOf(shown.date)?.sleep
  return shown && found && found.tracker === shown.tracker ? found : null
})
const scoreParts = computed(() => {
  const [shown, found] = [night.value, score.value]
  if (!shown || !found) return []
  return [
    { key: 'hours', name: t('scores.sleep.parts.hours'), value: found.hours, note: t('scores.sleep.hoursNote', { asleep: formatMinutes(found.asleepMin), need: formatMinutes(found.needMin) }) },
    { key: 'regular', name: t('scores.sleep.parts.regular'), value: found.regular, note: found.regular === null ? t('scores.sleep.regularLater', { n: REGULAR_MIN_NIGHTS }) : t('scores.sleep.regularNote') },
    { key: 'steady', name: t('scores.sleep.parts.steady'), value: found.steady, note: t('scores.sleep.steadyNote', { share: nightText('share', asleepShareOf(shown)) }) }
  ]
})
const scoreDays = computed(() => {
  const to = night.value?.date
  if (!to) return null
  const from = scoresFrom(to)
  return { from, to, bars: scoreBars(scores.between(from, to), 'sleep', from, to) }
})
const clock = (moment: string) => d(new Date(moment), { hour: '2-digit', minute: '2-digit', timeZone: timeZone.value })

// ---- many nights --------------------------------------------------------------------------------

const periods = (Object.keys(NIGHT_PERIODS) as NightPeriod[]).map(value => ({ label: t(`nights.periods.${value}`), value }))
/** Without older nights there is nothing to choose from. */
const longer = computed(() => period.value !== 'months' || more.value)

/** The mean sleep of the week that ends on the night, next to that of the four weeks before it. */
const lately = computed(() => {
  const shown = night.value
  const found = shown && latelyAndBefore(valuesOf(store.nights, 'asleep', store.trackers), { date: shown.date, tracker: shownUnder(store.trackers, shown.tracker) })
  return found ? t('nights.lately', { lately: unbroken(nightText('asleep', found.lately.mean)), n: found.lately.nights, before: unbroken(nightText('asleep', found.before.mean)), m: found.before.nights }) : null
})

const metric = ref<ChartMetric>('asleep')
/** Without what nothing here measures. */
const tabs = computed(() =>
  CHART_METRICS.filter(value => store.nights.some(item => nightValue(item, value) !== null)).map(value => ({ label: t(`nights.short.${value}`), value }))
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
  const measured = [...new Set(store.nights.filter(item => nightValue(item, metric.value) !== null).map(item => item.tracker))]
  return new Set(measured.map(id => shownUnder(store.trackers, id))).size < measured.length
})
const notes = computed(() => [
  ...(chart.value.weekly ? [t('nights.weekly')] : []),
  ...(series.value.length > 1 ? [t('nights.severalLines')] : []),
  ...(mixed.value ? [t('nights.joinedLine')] : [])
])

/** Bars cannot be told apart by their line as lines can, so they show the nights of one line: that of the night on the screen. */
const line = computed(() => (night.value ? lineOf(store.nights, store.trackers, night.value.tracker) : []))
/** The name of that line, when there is another one to take it for. */
const lineName = computed(() => {
  const shown = night.value
  if (!shown || new Set(store.nights.map(item => shownUnder(store.trackers, item.tracker))).size < 2) return null
  return store.trackers.find(({ id }) => id === shownUnder(store.trackers, shown.tracker))?.name ?? null
})
/** The days single nights are shown for: the thirty that end on the night on the screen. */
const shownDays = computed(() => (night.value ? { from: addDays(night.value.date, 1 - BARS_DAYS), to: night.value.date } : {}))

const stageNames = computed(() => STAGE_KEYS.map(key => ({ label: t(`nights.stages.${key}`), color: stageColor(key) })))
const stageBars = computed(() => {
  const { weekly, columns } = stageColumns(line.value, night.value?.date ?? '')
  const bars = columns.map(({ date, minutes }): NightBar => {
    // From the bottom up: deep, light, REM, awake.
    const tops = [...STAGE_KEYS].reverse().map((_, at, keys) => keys.slice(0, at + 1).reduce((sum, key) => sum + minutes[key], 0) / 60)
    return { date, parts: [...STAGE_KEYS].reverse().map((key, at) => ({ color: stageColor(key), low: tops[at - 1] ?? 0, high: tops[at]! })), cells: STAGE_KEYS.map(key => formatMinutes(Math.round(minutes[key]))) }
  })
  return { weekly, bars, axis: hoursAxis(Math.max(0, ...bars.map(bar => bar.parts.at(-1)!.high))), ...(weekly ? {} : shownDays.value) }
})

const hourNames = computed(() => [{ label: t('nights.metrics.fellAsleep') }, { label: t('nights.metrics.wokeUp') }])
const hours = computed(() => {
  const shown = night.value
  if (!shown) return null
  const bands = (['fellAsleep', 'wokeUp'] as const).flatMap(hour => usualOf(store.nights, shown, hour, store.trackers, timeZone.value) ?? [])
  const bars = hoursBars(line.value, shown.date, timeZone.value).map(({ date, from, to }): NightBar => ({ date, parts: [{ color: areaColor('mind'), low: from, high: to }], cells: [clockText(from), clockText(to)] }))
  const ends = [...bars.flatMap(({ parts }) => [parts[0]!.low, parts[0]!.high]), ...bands.flatMap(({ low, high }) => [low, high])]
  return { bars, bands, axis: clockAxis(Math.min(...ends), Math.max(...ends)) }
})

/** Whether some of the nights were worked out by the Android app, from a strap it reads by itself. */
const own = computed(() => store.nights.some(item => countedHere(item.tracker)))
const sources = computed(() => [MILLER_2022, CHINOY_2021, NUNAN_2010, OHAYON_2017, SLETTEN_2023, LEOTA_2026, ...(own.value ? OWN_NIGHT_SOURCES : [])])
/** What the score stands on beyond those: no source is listed twice on the page. */
const scoreSources = computed(() => SLEEP_SCORE_SOURCES.filter(({ url }) => !sources.value.some(source => source.url === url)))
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

        <USkeleton
          v-if="!detail && asking === night.date"
          class="mt-4 h-64 rounded-lg"
        />
        <NightChart
          v-else-if="detail && (detail.stages !== null || detail.heart)"
          :started-at="night.startedAt"
          :ended-at="night.endedAt"
          :stages="detail.stages"
          :heart="detail.heart"
          :time-zone="timeZone"
          :label="`${t('nights.chart.title')}, ${dayLabel(night.date)}`"
          class="mt-4"
        />

        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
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
          {{ t('nights.shareNote') }}
        </p>
        <p
          v-if="gap > 0"
          class="mt-2 text-sm text-muted"
        >
          {{ t('nights.chart.gap', { time: formatMinutes(gap) }) }}
        </p>
        <p
          v-if="detail && detail.stages === null"
          class="mt-2 text-sm text-muted"
        >
          {{ t('nights.chart.noStages') }}
        </p>

        <template v-if="stageParts || someStages.length > 0">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ t('nights.stagesTitle') }}
          </h3>
          <template v-if="stageParts">
            <NightStages
              :parts="stageParts"
              class="mt-3"
            />
            <p class="mt-3 text-sm text-muted">
              {{ t('nights.stageShares') }}
            </p>
            <p
              v-if="ownTimeline"
              class="mt-2 text-sm text-muted"
            >
              {{ t('nights.chart.own') }}
            </p>
          </template>
          <dl
            v-else
            class="mt-2 grid grid-cols-3 gap-4"
          >
            <div
              v-for="stage in someStages"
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
        v-if="score"
        as="section"
        :aria-label="t('scores.sleep.title')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('scores.sleep.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('scores.sleep.lead') }}
        </p>
        <div class="mt-4 grid items-center gap-x-6 gap-y-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <ScoreRing
            size="lg"
            :name="t('scores.sleep.title')"
            :value="score.score"
            :most="100"
            :band="t(`scores.bands.sleep.${score.band}`)"
            :color="levelColor(score.band)"
          />
          <ScoreParts :parts="scoreParts" />
        </div>
        <p class="mt-4 text-sm text-muted">
          <template v-if="score.needFrom === 'aim'">
            {{ t('scores.sleep.needAim', { hours: formatMinutes(score.needMin) }) }}
          </template>
          <template v-else>
            {{ t('scores.sleep.needDefault') }}
            <NuxtLink
              to="/progress"
              class="underline decoration-1 underline-offset-2"
            >{{ t('scores.sleep.setAim') }}</NuxtLink>
          </template>
        </p>

        <template v-if="scoreDays && scoreDays.bars.length >= 2">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ t('scores.sleep.days.title') }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ t('nights.window') }}
          </p>
          <ScoreBars
            kind="sleep"
            :bars="scoreDays.bars"
            :from="scoreDays.from"
            :to="scoreDays.to"
            :name="t('scores.sleep.title')"
            :label="t('scores.sleep.days.label', { n: SCORE_DAYS })"
            class="mt-3"
          />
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
        <p
          v-if="lately"
          class="mt-3 text-sm text-default"
        >
          {{ lately }}
        </p>

        <!-- More numbers than fit side by side on a phone: there the row can be moved sideways. -->
        <div class="mt-3 overflow-x-auto">
          <UTabs
            v-model="metric"
            :items="tabs"
            :content="false"
            color="neutral"
            size="sm"
            class="min-w-max"
          />
        </div>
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

        <template v-if="stageBars.bars.length >= 2">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ stageBars.weekly ? t('nights.stageWeeks') : t('nights.stageBars') }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ stageBars.weekly ? t('nights.weeklyBars') : t('nights.window') }}
          </p>
          <NightBars
            kind="stacked"
            :bars="stageBars.bars"
            :columns="stageNames"
            :axis="stageBars.axis"
            :tick-text="tick => `${tick} h`"
            :from="stageBars.from"
            :to="stageBars.to"
            :weekly="stageBars.weekly"
            :label="stageBars.weekly ? t('nights.stageWeeks') : t('nights.stageBars')"
            class="mt-3"
          />
        </template>

        <template v-if="hours && hours.bars.length >= 2">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ t('nights.hours.title') }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ t('nights.hours.what') }} {{ t('nights.window') }}
          </p>
          <NightBars
            kind="hanging"
            :bars="hours.bars"
            :columns="hourNames"
            :axis="hours.axis"
            :tick-text="clockText"
            :from="shownDays.from"
            :to="shownDays.to"
            :bands="hours.bands"
            :bands-label="t('nights.hours.usual')"
            :band-color="areaColor('mind')"
            :label="t('nights.hours.title')"
            class="mt-3"
          />
        </template>
        <p
          v-if="lineName && (stageBars.bars.length >= 2 || (hours && hours.bars.length >= 2))"
          class="mt-3 text-sm text-muted"
        >
          {{ t('nights.oneLine', { name: lineName }) }}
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
            <p>{{ t('nights.evidence.sleep') }} {{ t('nights.evidence.awake') }}</p>
            <p>{{ t('nights.evidence.stages') }}</p>
            <p v-if="own">
              {{ t('nights.evidence.own') }}
            </p>
            <p>{{ t('nights.evidence.hrv') }}</p>
            <p>{{ t('nights.evidence.quality') }}</p>
            <p>{{ t('nights.evidence.regular') }}</p>
            <p>{{ t('nights.evidence.means') }}</p>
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
        <!-- Under the first, so that the two lists of sources read as one. -->
        <details
          v-if="score"
          class="mt-4 border-t border-default pt-4 text-sm text-muted"
        >
          <summary class="cursor-pointer font-medium text-highlighted">
            {{ t('scores.sleep.evidence.title') }}
          </summary>
          <div class="mt-3 grid gap-2">
            <p>{{ t('scores.sleep.evidence.own') }}</p>
            <p>{{ t('scores.sleep.evidence.hours') }}</p>
            <p>{{ t('scores.sleep.evidence.regular') }}</p>
            <p>{{ t('scores.sleep.evidence.steady') }}</p>
            <p>{{ t('scores.sleep.evidence.stages') }}</p>
            <p>{{ t('scores.sleep.evidence.words') }}</p>
            <ul class="grid gap-1">
              <li
                v-for="source in scoreSources"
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
