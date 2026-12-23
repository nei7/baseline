<script setup lang="ts">
import { RECOVERY_SOURCES, USUAL_MIN_NIGHTS, addDays } from '@baseline/shared'

/**
 * The recovery after one night: where its pulse, the variability of that pulse and its sleep stand
 * among the nights of the same person in the four weeks before, as one number from 0 to 100 with
 * the parts it is made of. The formula is the app's own. The page says so, what it stands on, and
 * that one night says little: nothing here tells the person what to do with their day.
 */
const { t, d } = useI18n()
const today = useTodayStore()
const store = useScoresStore()
const nights = useNightsStore()

useHead({ title: () => `${t('scores.recovery.title')} · ${t('app.name')}` })

// ---- one day ------------------------------------------------------------------------------------

/** null until the person chooses one: then it is the day of the last night, or today. */
const chosen = ref<string | null>(null)
const last = computed(() => today.currentDate())
const day = computed(() => chosen.value ?? nights.nights.at(-1)?.date ?? last.value)
const from = computed(() => scoresFrom(day.value))

/** Whether the server has said anything of the day yet, and what. */
const asked = computed(() => store.known(day.value))
const scored = computed(() => store.dayOf(day.value))
const recovery = computed(() => scored.value?.recovery ?? null)
const failed = ref(false)
/** The day whose scores are on their way: asked for once, however many things ask. */
let asking: string | null = null

async function load() {
  await nights.load()
  await loadDay()
}
async function loadDay() {
  const date = day.value
  if (asking === date) return
  asking = date
  const there = await store.loadUpTo(date)
  if (asking === date) asking = null
  if (date === day.value) failed.value = !there
}
onMounted(() => void load())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})
watch(day, () => {
  failed.value = false
  if (nights.loaded) void loadDay()
})

/** A year that is still being typed is a day too, only a very distant one. */
function goTo(date: string) {
  if (/^20\d\d-\d\d-\d\d$/.test(date) && date <= last.value) chosen.value = date
}

const dayLabel = computed(() => d(new Date(`${day.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: yearSaid(day.value, last.value), timeZone: 'UTC' }))

const parts = computed(() => {
  const found = recovery.value
  if (!found) return []
  // Whole numbers, as a night is told everywhere else.
  const usual = ({ low, high }: { low: number, high: number }) => ({ low: formatDecimal(low, 0), high: formatDecimal(high, 0) })
  return [
    { key: 'hrv', name: t('scores.recovery.parts.hrv'), value: found.hrv, note: t('scores.recovery.hrvNote', { value: formatDecimal(found.hrvMs, 0), ...usual(found.usualHrv) }) },
    { key: 'resting', name: t('scores.recovery.parts.resting'), value: found.resting, note: t('scores.recovery.restingNote', { value: formatDecimal(found.restingHr, 0), ...usual(found.usualResting) }) },
    // The part is the score of the night itself, so its number is all there is to say of it.
    { key: 'sleep', name: t('scores.recovery.parts.sleep'), value: found.sleep, text: t('scores.recovery.sleepNote', { score: found.sleep }) }
  ]
})

/** Why the day has no recovery, each reason in a sentence. */
const missing = computed(() => {
  const found = scored.value
  if (!found?.sleep) return [t('scores.recovery.missing.noNight')]
  return found.recoveryMissing.map(reason => (reason === 'nights' ? t('scores.recovery.missing.nights', { needed: USUAL_MIN_NIGHTS, n: found.recoveryNights }) : t(`scores.recovery.missing.${reason}`)))
})

// ---- many days ----------------------------------------------------------------------------------

const bars = computed(() => scoreBars(store.between(from.value, day.value), 'recovery', from.value, day.value))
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
      :title="t('scores.recovery.title')"
      :description="t('scores.recovery.lead')"
    />

    <UAlert
      v-if="!nights.loaded && nights.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(nights.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <div
      v-else-if="!nights.loaded"
      class="grid gap-6"
    >
      <USkeleton class="h-72 rounded-lg" />
      <USkeleton class="h-48 rounded-lg" />
    </div>
    <UCard v-else-if="nights.nights.length === 0">
      <h2 class="font-medium text-highlighted">
        {{ t('scores.recovery.emptyTitle') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('scores.recovery.emptyBody') }}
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
            :aria-label="t('scores.recovery.previous')"
            @click="chosen = addDays(day, -1)"
          />
          <UInput
            type="date"
            :model-value="day"
            :max="last"
            :aria-label="t('scores.recovery.goTo')"
            @update:model-value="value => goTo(String(value))"
          />
          <UButton
            icon="i-lucide-chevron-right"
            color="neutral"
            variant="ghost"
            :aria-label="t('scores.recovery.next')"
            :disabled="day >= last"
            @click="chosen = addDays(day, 1)"
          />
        </div>
      </div>

      <UCard
        as="section"
        :aria-label="t('scores.recovery.title')"
      >
        <div v-if="failed && !asked">
          <p class="text-sm text-muted">
            {{ t('scores.recovery.failed') }}
          </p>
          <UButton
            :label="t('common.retry')"
            color="neutral"
            variant="outline"
            size="sm"
            class="mt-2"
            @click="loadDay()"
          />
        </div>
        <USkeleton
          v-else-if="!asked"
          class="h-56 rounded-lg"
        />
        <template v-else>
          <template v-if="recovery">
            <div class="grid items-center gap-x-6 gap-y-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <ScoreRing
                size="lg"
                :name="t('scores.recovery.title')"
                :value="recovery.score"
                :most="100"
                :band="t(`scores.bands.recovery.${recovery.band}`)"
                :color="levelColor(recovery.band)"
              />
              <ScoreParts :parts="parts" />
            </div>
            <p class="mt-4 text-sm text-muted">
              {{ t('scores.recovery.partsLead') }}
              {{ t('scores.recovery.nights', { n: recovery.nights }) }}
            </p>
          </template>
          <div
            v-else
            class="grid gap-2 text-sm"
          >
            <p
              v-if="scored?.sleep"
              class="font-medium text-highlighted"
            >
              {{ t('scores.recovery.missing.title') }}
            </p>
            <p
              v-for="reason in missing"
              :key="reason"
              class="text-default"
            >
              {{ reason }}
            </p>
          </div>

          <div
            v-if="bars.length > 0"
            class="mt-4 border-t border-default pt-4"
          >
            <h3 class="text-sm font-medium text-highlighted">
              {{ t('scores.recovery.days.title') }}
            </h3>
            <ScoreBars
              kind="recovery"
              :bars="bars"
              :from="from"
              :to="day"
              :name="t('scores.recovery.title')"
              :label="t('scores.recovery.days.label', { n: SCORE_DAYS })"
              class="mt-3"
            />
          </div>
        </template>
      </UCard>

      <UCard>
        <details class="text-sm text-muted">
          <summary class="cursor-pointer font-medium text-highlighted">
            {{ t('scores.recovery.evidence.title') }}
          </summary>
          <div class="mt-3 grid gap-2">
            <p>{{ t('scores.recovery.evidence.own') }}</p>
            <p>{{ t('scores.recovery.evidence.self') }}</p>
            <p>{{ t('scores.recovery.evidence.oneNight') }}</p>
            <p>{{ t('scores.recovery.evidence.training') }}</p>
            <p>{{ t('scores.recovery.evidence.validated') }}</p>
            <ul class="grid gap-1">
              <li
                v-for="source in RECOVERY_SOURCES"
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
