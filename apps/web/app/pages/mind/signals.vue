<script setup lang="ts">
import { HOURS, MOGHADDAM_2026, NUNAN_2010, PIECE_MIN, SIEPE_2025, USUAL_MIN_NIGHTS, VAN_DE_VEN_2025, addDays, countedHere } from '@baseline/shared'

/**
 * The pulse and the steps of one day, each piece of it from one device, the load worked out from that
 * pulse, and the steps of the last weeks. When the body was stirred up is shown next to the stress the
 * person gave themselves, and never as a score: no device can tell nerves from joy or coffee.
 */
const { t, d } = useI18n()
const today = useTodayStore()
const store = useSignalsStore()
const nights = useNightsStore()

useHead({ title: () => `${t('signals.title')} · ${t('app.name')}` })

const trackers = computed(() => nights.trackers)
const ready = computed(() => store.loaded && nights.loaded)
const errorKey = computed(() => store.errorKey ?? nights.errorKey)
const some = computed(() => trackers.value.some(({ measures }) => measures.includes('steps') || measures.includes('heart')))

// ---- one day ------------------------------------------------------------------------------------

/** null until the person chooses one: then it is today, or the last day something was counted on. */
const chosen = ref<string | null>(null)
const last = computed(() => today.currentDate())
const day = computed(() => chosen.value ?? store.steps.at(-1)?.date ?? last.value)
const heart = computed(() => store.hearts[day.value] ?? null)
const heartFailed = ref(false)
const report = computed(() => store.loads[day.value] ?? null)
const reportFailed = ref(false)

async function load() {
  await Promise.all([store.load(), nights.load()])
  await loadDay()
}
/** The pulse of the chosen day and its load, each of which may fail by itself. */
async function loadDay() {
  const date = day.value
  const [heartThere, loadThere] = await Promise.all([store.loadHeart(date), store.loadLoad(date)])
  if (date !== day.value) return
  heartFailed.value = !heartThere
  reportFailed.value = !loadThere
}
onMounted(() => void load())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})
watch(day, () => {
  heartFailed.value = false
  reportFailed.value = false
  if (store.loaded) void loadDay()
})

/** A year that is still being typed is a day too, only a very distant one. */
function goTo(date: string) {
  if (/^20\d\d-\d\d-\d\d$/.test(date) && date <= last.value) chosen.value = date
}

const dayLabel = computed(() => d(new Date(`${day.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: yearSaid(day.value, last.value), timeZone: 'UTC' }))

const measured = computed(() => heart.value !== null && heart.value.average !== null)
const heartFrom = computed(() => namesOf(trackers.value, heart.value?.trackers ?? []).join(', '))
const usual = computed(() => heart.value?.usual ?? null)
const usualLabel = computed(() => (usual.value ? `${Math.round(usual.value.low)}–${Math.round(usual.value.high)}/min` : ''))
/** Only the strap the phone reads says when the body was still. */
const tellsStill = computed(() => heart.value !== null && (heart.value.usualDays > 0 || heart.value.trackers.some(id => id !== null && countedHere(id))))
const aroused = computed(() => (heart.value?.aroused ?? []).map(({ fromMin, toMin }) => ({ from: fromMin, to: toMin })))
const stress = computed(() => store.stressOf(day.value))

const steps = computed(() => store.stepsOf(day.value))
const stepsFrom = computed(() => namesOf(trackers.value, steps.value?.trackers ?? []).join(', '))

// ---- many days ----------------------------------------------------------------------------------

/** Without today: a day that is not over would pass for one with hardly a step. */
const whole = computed(() => store.steps.filter(({ date }) => date < last.value))
const lines = computed(() => stepLines(whole.value, trackers.value))
const sources = [SIEPE_2025, VAN_DE_VEN_2025, MOGHADDAM_2026, NUNAN_2010]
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
      :title="t('signals.title')"
      :description="t('signals.lead')"
    />

    <UAlert
      v-if="!ready && errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <div
      v-else-if="!ready"
      class="grid gap-6"
    >
      <USkeleton class="h-80 rounded-lg" />
      <USkeleton class="h-64 rounded-lg" />
    </div>
    <UCard v-else-if="!some">
      <h2 class="font-medium text-highlighted">
        {{ t('signals.emptyTitle') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('signals.emptyBody') }}
      </p>
    </UCard>

    <div
      v-else
      class="grid gap-6"
    >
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
            :aria-label="t('signals.previous')"
            @click="chosen = addDays(day, -1)"
          />
          <UInput
            type="date"
            :model-value="day"
            :max="last"
            :aria-label="t('signals.goTo')"
            @update:model-value="value => goTo(String(value))"
          />
          <UButton
            icon="i-lucide-chevron-right"
            color="neutral"
            variant="ghost"
            :aria-label="t('signals.next')"
            :disabled="day >= last"
            @click="chosen = addDays(day, 1)"
          />
        </div>
      </div>

      <UCard
        as="section"
        :aria-label="t('signals.heart.title')"
      >
        <h3 class="font-medium text-highlighted">
          {{ t('signals.heart.title') }}
        </h3>
        <p
          v-if="heartFailed"
          class="mt-1 text-sm text-muted"
        >
          {{ t('signals.heart.failed') }}
        </p>
        <USkeleton
          v-else-if="!heart"
          class="mt-3 h-48 rounded-lg"
        />
        <p
          v-else-if="!measured"
          class="mt-1 text-sm text-muted"
        >
          {{ t('signals.heart.empty') }}
        </p>
        <template v-else>
          <p class="mt-0.5 text-sm wrap-anywhere text-muted">
            {{ heartFrom }}
          </p>
          <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <div>
              <dt class="text-sm text-muted">
                {{ t('signals.heart.average') }}
              </dt>
              <dd class="text-2xl font-semibold text-highlighted tabular-nums">
                {{ heart.average }}/min
              </dd>
            </div>
            <div>
              <dt class="text-sm text-muted">
                {{ t('signals.heart.highest') }}
              </dt>
              <dd class="text-2xl font-semibold text-highlighted tabular-nums">
                {{ heart.highest }}/min
              </dd>
            </div>
            <div v-if="usual">
              <dt class="text-sm text-muted">
                {{ t('signals.heart.usual') }}
              </dt>
              <dd class="text-2xl font-semibold text-highlighted tabular-nums">
                {{ usualLabel }}
              </dd>
            </div>
          </dl>
          <DayChart
            kind="line"
            :values="heart.beats"
            :every="PIECE_MIN"
            :table-every="60 / PIECE_MIN"
            :tick-every="360"
            :time-text="minuteText"
            :color="areaColor('mind')"
            :label="`${t('signals.heart.title')}, ${dayLabel}`"
            :unit="t('signals.heart.unit')"
            :band="usual && { low: usual.low, high: usual.high, label: t('signals.heart.usual') }"
            :spans="aroused"
            :spans-label="t('signals.arousal.title')"
            class="mt-3"
          />

          <div class="mt-4 border-t border-default pt-4 text-sm">
            <h4 class="font-medium text-highlighted">
              {{ t('signals.arousal.title') }}
            </h4>
            <p
              v-if="aroused.length > 0"
              class="mt-1 text-default tabular-nums"
            >
              {{ aroused.map(({ from, to }) => `${minuteText(from)}–${minuteText(to)}`).join(', ') }}
            </p>
            <p
              v-else
              class="mt-1 text-muted"
            >
              {{ usual ? t('signals.arousal.none') : tellsStill ? t('signals.arousal.later', { n: USUAL_MIN_NIGHTS }) : t('signals.arousal.cannot') }}
            </p>
            <p
              v-if="stress !== null"
              class="mt-1 text-default"
            >
              {{ t('signals.arousal.stress', { n: stress }) }}
            </p>
            <p
              v-if="usual"
              class="mt-1 text-muted"
            >
              {{ t('signals.arousal.what') }}
            </p>
          </div>
        </template>
      </UCard>

      <LoadCard
        :date="day"
        :report="report"
        :failed="reportFailed"
      />

      <UCard
        as="section"
        :aria-label="t('signals.steps.title')"
      >
        <h3 class="font-medium text-highlighted">
          {{ t('signals.steps.title') }}
        </h3>
        <p
          v-if="!steps"
          class="mt-1 text-sm text-muted"
        >
          {{ t('signals.steps.empty') }}
        </p>
        <template v-else>
          <p class="mt-0.5 text-sm wrap-anywhere text-muted">
            {{ stepsFrom }}
          </p>
          <p class="mt-3 text-2xl font-semibold text-highlighted tabular-nums">
            {{ formatDecimal(steps.total, 0) }}
          </p>
          <DayChart
            kind="bars"
            :values="steps.steps"
            :every="60"
            :tick-every="HOURS * 60 / 4"
            :time-text="minuteText"
            :color="areaColor('strength')"
            :label="`${t('signals.steps.hours')}, ${dayLabel}`"
            :unit="t('signals.steps.unit')"
            class="mt-3"
          />
        </template>
      </UCard>

      <UCard
        as="section"
        :aria-label="t('signals.steps.weeks')"
      >
        <h3 class="font-medium text-highlighted">
          {{ t('signals.steps.weeks') }}
        </h3>
        <LineChart
          v-if="whole.length >= 2"
          :series="lines.length === 1 ? lines.map(line => ({ ...line, label: t('signals.steps.title') })) : lines"
          :unit="t('signals.steps.unit')"
          :label="t('signals.steps.weeks')"
          :digits="0"
          class="mt-3"
        />
        <p class="mt-3 text-sm text-muted">
          {{ whole.length < 2 ? t('signals.steps.weeksEmpty') : [t('signals.steps.whole'), ...(lines.length > 1 ? [t('signals.steps.severalLines')] : [])].join(' ') }}
        </p>
      </UCard>

      <UCard>
        <details class="text-sm text-muted">
          <summary class="cursor-pointer font-medium text-highlighted">
            {{ t('nights.evidence.title') }}
          </summary>
          <div class="mt-3 grid gap-2">
            <p>{{ t('signals.evidence.one') }}</p>
            <p>{{ t('signals.evidence.usual') }}</p>
            <p>{{ t('signals.evidence.stress') }}</p>
            <p>{{ t('signals.evidence.laboratory') }}</p>
            <p>{{ t('signals.evidence.wrist') }}</p>
            <p>{{ t('signals.evidence.steps') }}</p>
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
    </div>
  </div>
</template>
