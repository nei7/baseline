<script setup lang="ts">
import { FOCUS_MIN, GLANCE_S, USUAL_TIME_MIN_DAYS, addDays } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/**
 * Where a day went: sleep, workouts, the plan, coding and the phone on one clock, the numbers of
 * that day next to what is usual for the person, and the same over a month or twelve weeks. Facts
 * only: nothing here is a score, has a target or says how a day should be. None of it is kept on
 * the device, so without a connection the page says that it cannot show the day now.
 */
const { t, d } = useI18n()
const toast = useToast()
const today = useTodayStore()
const store = useTimeStore()
const said = useTimeText()

useHead({ title: () => `${t('time.title')} · ${t('app.name')}` })

// ---- one day ------------------------------------------------------------------------------------

/** null until the person chooses one: then it is today. */
const chosen = ref<string | null>(null)
const last = computed(() => today.currentDate())
const date = computed(() => chosen.value ?? last.value)
const isToday = computed(() => date.value === last.value)
const day = computed(() => store.days[date.value] ?? null)
/** The day after: its night began on the evening of this one. */
const next = computed(() => store.days[addDays(date.value, 1)] ?? null)
const usual = computed(() => store.usuals[date.value] ?? null)
const dayFailed = ref(false)

/** The chosen day, the one after it and what is usual before it. Only the day itself has to come. */
async function loadDay() {
  const asked = date.value
  const [there] = await Promise.all([store.loadDay(asked), store.loadUsual(asked), asked < last.value ? store.loadDay(addDays(asked, 1)) : null])
  if (asked === date.value) dayFailed.value = !there
}
watch(date, () => {
  dayFailed.value = false
  void loadDay()
})

/** A year that is still being typed is a day too, only a very distant one. */
function goTo(value: string) {
  if (/^20\d\d-\d\d-\d\d$/.test(value) && value <= last.value) chosen.value = value
}

const dayLabel = computed(() => d(new Date(`${date.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: yearSaid(date.value, last.value), timeZone: 'UTC' }))

const onClock = computed(() => (day.value ? timeRows(day.value, next.value) : []))
const figures = computed(() => (day.value ? dayFigures(day.value, usual.value) : []))
const figuresOf = (kinds: readonly TimeFigureKind[]) => figures.value.filter(({ kind }) => kinds.includes(kind))
/** What „Zwykle” means, once something stands next to it; before that, when it will. Nothing while it is not known. */
const usualNotes = (kinds: readonly TimeFigureKind[]) => (figuresOf(kinds).some(figure => figure.usual) ? [t('time.usualNote')] : usual.value ? [t('time.usualLater', { n: USUAL_TIME_MIN_DAYS })] : [])

const screenNotes = computed(() => {
  const screen = day.value?.screen
  if (!screen) return []
  const until = untilWords(screen.until, isToday.value)
  return [...(until ? [said(until)] : []), ...(screen.phones > 1 ? [t('time.screen.phones', { n: screen.phones })] : []), t('time.screen.what'), ...usualNotes(['screen', 'unlocks'])]
})
const around = computed(() => aroundSleepWords(day.value?.aroundSleep ?? null).map(said))

const codingNotes = computed(() => {
  const coding = day.value?.coding
  if (!coding) return []
  const until = untilWords(coding.until, isToday.value)
  return [...(until ? [said(until)] : []), t('time.coding.focusWhat', { minutes: FOCUS_MIN, seconds: GLANCE_S }), ...(day.value?.focus ? [] : [t('time.coding.focusNeeds')]), ...usualNotes(['coding', 'focus'])]
})
/** What the coding of the day went on, each list that has anything. */
const codingLists = computed(() => {
  const coding = day.value?.coding
  return coding ? [{ name: t('time.coding.projects'), items: coding.projects }, { name: t('time.coding.languages'), items: coding.languages }].filter(({ items }) => items.length > 0) : []
})
const linkProblem = computed(() => problemKey(store.link?.problem ?? null))

// ---- many days ----------------------------------------------------------------------------------

const period = ref<TimePeriod>('month')
const periods = (Object.keys(TIME_PERIODS) as TimePeriod[]).map(value => ({ label: t(`time.periods.${value}`), value }))
/** The look back on the screen: the one chosen once it has come, and until then the one that was there before. */
const shown = computed(() => (store.reports[period.value] ? period.value : periods.map(({ value }) => value).find(value => store.reports[value]) ?? null))
const report = computed(() => (shown.value ? store.reports[shown.value] ?? null : null))
const reportFailed = ref(false)

async function loadReport() {
  const there = await store.loadReport(period.value)
  reportFailed.value = !there
  return there
}

async function choosePeriod(wanted: TimePeriod) {
  const before = period.value
  period.value = wanted
  if (await loadReport()) return
  // Unless another one was chosen meanwhile.
  if (period.value === wanted) period.value = before
  toast.add({ title: t('time.trends.failed'), color: 'error' })
}

const load = () => Promise.all([loadDay(), loadReport(), store.loadLink()])
onMounted(() => void load())
// Today grows through the day, and a phone or WakaTime may have sent something since.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})

/** What to say of a source that has sent nothing. Not before the days have come: until then nothing can be called missing. */
const hints = computed(() => (report.value ? sourceHints(knownSources(report.value.days, day.value), store.link) : { screen: null, coding: null }))

const kinds = computed(() => trendKinds(report.value?.days ?? []))
const picked = ref<TrendKind>('screen')
/** The one chosen, or the first there is when the days have nothing of it. */
const kind = computed(() => (kinds.value.includes(picked.value) ? picked.value : kinds.value[0] ?? null))
const kindTabs = computed(() => kinds.value.map(value => ({ label: t(`time.kinds.${value}`), value })))

/** The phone belongs to no area, so its marks have a tone of the text, as on the clock of a day. */
const PHONE = 'var(--ui-text-muted)'
const CODING = areaColor('organisation')

const trend = computed(() => {
  const [found, of] = [report.value, kind.value]
  if (!found || !of) return null
  const color = of === 'screen' ? PHONE : CODING
  const name = t(`time.trends.names.${of}`)
  const line = trendLine(found.days, of, last.value, shown.value === 'quarter')
  const band = trendBand(found.usual, of)
  const series: ChartSeries[] = [{ key: of, label: name, color, mark: 'line', points: line.points }]
  const notes = [...(line.weekly ? [t('time.trends.weekly')] : []), of === 'coding' ? t('time.trends.wholeCoding') : t('time.trends.whole'), ...(band ? [t('time.usualNote')] : [])]
  // What the time went on, where that is told: the apps of the phone, and the projects and languages of coding.
  const lists = [
    ...(of === 'screen' ? [{ name: t('time.screen.apps'), items: found.apps }] : []),
    ...(of === 'coding' ? [{ name: t('time.coding.projects'), items: found.projects }, { name: t('time.coding.languages'), items: found.languages }] : [])
  ].filter(({ items }) => items.length > 0)
  return { kind: of, color, name, line, series, notes, lists, band: band && { ...band, color, label: t('time.trends.usual') }, hours: hourMeans(found, of), weekdays: weekdayMeans(found, of) }
})

const DAY_MIN = 1440
const weekdayAt = (minute: number) => Math.round(minute / DAY_MIN) + 1

const sides = computed(() => (report.value ? sideRows(report.value.training) : []))

// ---- forgetting the phone -----------------------------------------------------------------------

const forgetting = ref(false)
const busy = ref(false)
const problem = ref<string | null>(null)

function askToForget() {
  problem.value = null
  forgetting.value = true
}

async function forget() {
  busy.value = true
  problem.value = null
  try {
    const removed = await store.forgetScreen()
    forgetting.value = false
    toast.add({ title: removed > 0 ? t('time.forget.done', { n: removed }, removed) : t('time.forget.none'), icon: 'i-lucide-check' })
    void load()
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  } finally {
    busy.value = false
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
    <PageHeader
      :title="t('time.title')"
      :description="t('time.lead')"
    />

    <div class="grid gap-6">
      <div class="flex items-center justify-between gap-2">
        <h2
          class="min-w-0 font-medium text-highlighted first-letter:uppercase"
          aria-live="polite"
        >
          {{ dayLabel }}
        </h2>
        <div class="flex shrink-0 items-center gap-1">
          <UButton
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="ghost"
            :aria-label="t('time.previous')"
            @click="chosen = addDays(date, -1)"
          />
          <UInput
            type="date"
            :model-value="date"
            :max="last"
            :aria-label="t('time.goTo')"
            @update:model-value="value => goTo(String(value))"
          />
          <UButton
            icon="i-lucide-chevron-right"
            color="neutral"
            variant="ghost"
            :aria-label="t('time.next')"
            :disabled="date >= last"
            @click="chosen = addDays(date, 1)"
          />
        </div>
      </div>

      <UAlert
        v-if="!day && dayFailed"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t('time.failedTitle')"
        :description="t('time.failedBody')"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
      />
      <template v-else-if="!day">
        <USkeleton class="h-80 rounded-lg" />
        <USkeleton class="h-56 rounded-lg" />
      </template>
      <template v-else>
        <UCard
          as="section"
          :aria-label="t('time.clock.title')"
        >
          <h3 class="font-medium text-highlighted">
            {{ t('time.clock.title') }}
          </h3>
          <p
            v-if="onClock.length === 0"
            class="mt-1 text-sm text-muted"
          >
            {{ t('time.clock.empty') }}
          </p>
          <DayTimeline
            v-else
            :day="day"
            :next="next"
            :label="`${t('time.clock.title')}, ${dayLabel}`"
            class="mt-3"
          />
          <p
            v-if="onClock.some(row => row.kind === 'sleep') || (day.coding && day.coding.spans === null)"
            class="mt-3 text-sm text-muted"
          >
            {{ [...(onClock.some(row => row.kind === 'sleep') ? [t('time.clock.night')] : []), ...(day.coding && day.coding.spans === null ? [t('time.clock.noHours')] : [])].join(' ') }}
          </p>
        </UCard>

        <UCard
          as="section"
          :aria-label="t('time.screen.title')"
        >
          <h3 class="font-medium text-highlighted">
            {{ t('time.screen.title') }}
          </h3>
          <p
            v-if="!day.screen"
            class="mt-1 text-sm text-muted"
          >
            {{ hints.screen ? t(hints.screen) : t('time.screen.empty') }}
          </p>
          <template v-else>
            <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-5">
              <div
                v-for="figure in figuresOf(['screen', 'unlocks'])"
                :key="figure.kind"
              >
                <dt class="text-sm text-muted">
                  {{ t(`time.figures.${figure.kind}`) }}
                </dt>
                <dd>
                  <span class="block text-2xl font-semibold text-highlighted tabular-nums">{{ figure.text }}</span>
                  <span
                    v-if="figure.usual"
                    class="block text-sm text-muted tabular-nums"
                  >{{ t('time.usual', { range: figure.usual }) }}</span>
                </dd>
              </div>
            </dl>
            <p class="mt-4 text-sm text-muted">
              {{ screenNotes.join(' ') }}
            </p>

            <template v-if="day.screen.apps.length > 0">
              <h4 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
                {{ t('time.screen.apps') }}
              </h4>
              <TimeBars
                :items="day.screen.apps"
                :color="PHONE"
                class="mt-3"
              />
            </template>

            <template v-if="around.length > 0">
              <h4 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
                {{ t('time.around.title') }}
              </h4>
              <ul class="mt-2 grid gap-1 text-sm text-default">
                <li
                  v-for="line in around"
                  :key="line"
                >
                  {{ line }}
                </li>
              </ul>
            </template>
          </template>
        </UCard>

        <UCard
          as="section"
          :aria-label="t('time.coding.title')"
        >
          <h3 class="font-medium text-highlighted">
            {{ t('time.coding.title') }}
          </h3>
          <p
            v-if="!day.coding"
            class="mt-1 text-sm text-muted"
          >
            {{ hints.coding ? t(hints.coding) : t('time.coding.empty') }}
          </p>
          <template v-else>
            <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-5">
              <div
                v-for="figure in figuresOf(['coding', 'focus'])"
                :key="figure.kind"
              >
                <dt class="text-sm text-muted">
                  {{ t(`time.figures.${figure.kind}`) }}
                </dt>
                <dd>
                  <span class="block text-2xl font-semibold text-highlighted tabular-nums">{{ figure.text }}</span>
                  <span
                    v-if="figure.usual"
                    class="block text-sm text-muted tabular-nums"
                  >{{ t('time.usual', { range: figure.usual }) }}</span>
                </dd>
              </div>
            </dl>
            <p class="mt-4 text-sm text-muted">
              {{ codingNotes.join(' ') }}
            </p>

            <template
              v-for="list in codingLists"
              :key="list.name"
            >
              <h4 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
                {{ list.name }}
              </h4>
              <TimeBars
                :items="list.items"
                :color="CODING"
                class="mt-3"
              />
            </template>
          </template>
          <!-- Why WakaTime could not be read last time, and the way to where that is put right. -->
          <p
            v-if="linkProblem"
            class="mt-4 text-sm text-muted"
          >
            {{ t(linkProblem) }}
          </p>
          <UButton
            v-if="hints.coding || linkProblem"
            to="/settings"
            :label="t('time.toSettings')"
            color="neutral"
            variant="outline"
            size="sm"
            class="mt-3"
          />
        </UCard>
      </template>

      <UCard
        v-if="report && (kind || sides.length > 0)"
        as="section"
        :aria-label="t('time.trends.title')"
      >
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 class="font-medium text-highlighted">
            {{ t('time.trends.title') }}
          </h2>
          <UTabs
            :model-value="period"
            :items="periods"
            :content="false"
            color="neutral"
            variant="link"
            size="sm"
            @update:model-value="value => void choosePeriod(value as TimePeriod)"
          />
        </div>
        <UTabs
          v-if="kindTabs.length > 1"
          :model-value="kind ?? undefined"
          :items="kindTabs"
          :content="false"
          color="neutral"
          size="sm"
          class="mt-3"
          @update:model-value="value => picked = value as TrendKind"
        />

        <template v-if="trend">
          <!-- The axes have numbers only, so each chart says above itself what they count in. -->
          <h3 class="mt-4 text-sm font-medium text-highlighted">
            {{ t('time.trends.inHours', { name: trend.name }) }}
          </h3>
          <LineChart
            v-if="trend.line.points.length >= 2"
            :series="trend.series"
            :weekly="trend.line.weekly"
            :label="trend.name"
            :band="trend.band"
            unit="h"
            class="mt-3"
          />
          <p class="mt-3 text-sm text-muted">
            {{ trend.line.points.length >= 2 ? trend.notes.join(' ') : t('time.trends.empty') }}
          </p>

          <template v-if="trend.hours">
            <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
              {{ t('time.trends.byHour') }}
            </h3>
            <DayChart
              kind="bars"
              :values="trend.hours"
              :every="60"
              :tick-every="360"
              :time-text="minuteText"
              :color="trend.color"
              :label="`${trend.name}: ${t('time.trends.byHour')}`"
              unit="min"
              class="mt-3"
            />
          </template>

          <template v-if="trend.weekdays">
            <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
              {{ t('time.trends.byWeekday') }}
            </h3>
            <DayChart
              kind="bars"
              days
              :values="trend.weekdays"
              :every="DAY_MIN"
              :tick-every="DAY_MIN"
              :time-text="minute => weekdayLong(weekdayAt(minute))"
              :tick-text="minute => weekdayShort(weekdayAt(minute))"
              :digits="1"
              :color="trend.color"
              :label="`${trend.name}: ${t('time.trends.byWeekday')}`"
              unit="h"
              :height="170"
              class="mt-3"
            />
          </template>

          <template
            v-for="list in trend.lists"
            :key="list.name"
          >
            <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
              {{ list.name }}
            </h3>
            <TimeBars
              :items="list.items"
              :color="trend.color"
              class="mt-3"
            />
          </template>
        </template>

        <template v-if="sides.length > 0">
          <h3 class="mt-5 border-t border-default pt-4 text-sm font-medium text-highlighted">
            {{ t('time.training.title') }}
          </h3>
          <table class="mt-2 w-full text-sm">
            <thead class="text-left text-muted">
              <tr>
                <th class="py-1 pr-3 font-normal">
                  <span class="sr-only">{{ t('time.chart.what') }}</span>
                </th>
                <th class="py-1 pr-3 text-right font-normal">
                  {{ t('time.training.trained') }}
                </th>
                <th class="py-1 text-right font-normal">
                  {{ t('time.training.rest') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="row in sides"
                :key="row.kind"
              >
                <th
                  scope="row"
                  class="py-2 pr-3 text-left font-normal text-default"
                >
                  {{ t(`time.training.kinds.${row.kind}`) }}
                </th>
                <td
                  v-for="(side, index) in [row.trained, row.rest]"
                  :key="index"
                  class="py-2 text-right tabular-nums"
                  :class="index === 0 ? 'pr-3' : ''"
                >
                  <span class="block font-medium text-highlighted">{{ side.text }}</span>
                  <span class="block text-xs text-muted">{{ t('time.training.days', { n: side.days }, side.days) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3 text-sm text-muted">
            {{ t('time.training.note') }}
          </p>
        </template>
      </UCard>
      <p
        v-else-if="!report && reportFailed && day"
        class="text-sm text-muted"
      >
        {{ t('time.trends.failed') }}
      </p>

      <div>
        <UButton
          :label="t('time.forget.open')"
          color="neutral"
          variant="link"
          size="sm"
          class="-ml-2.5"
          @click="askToForget"
        />
      </div>
    </div>

    <UModal
      v-model:open="forgetting"
      :title="t('time.forget.title')"
      :description="t('time.forget.body')"
    >
      <template #body>
        <form
          class="grid gap-4"
          @submit.prevent="forget"
        >
          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            :title="problem"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="forgetting = false"
            />
            <UButton
              type="submit"
              :label="t('time.forget.confirm')"
              color="error"
              :loading="busy"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
