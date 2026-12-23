<script setup lang="ts">
import { MOGHADDAM_2026, STRAIN_MOST, type Workout, type WorkoutHeart, ZHANG_2020 } from '@baseline/shared'

/**
 * The pulse of a finished workout, with the moments its sets were ticked off, and the load worked out
 * from that pulse, on the same scale from 0 to 21 as the load of a day and with the same words. It
 * comes from the memory of the device and may arrive hours later, so a workout without it says
 * nothing about it. The load knows nothing of sets and weights, and the card says so.
 */
const props = defineProps<{ workout: Workout }>()

const { t } = useI18n()
const store = useSignalsStore()
const nights = useNightsStore()

const heart = ref<WorkoutHeart | null>(null)

async function load() {
  try {
    const found = await store.workoutHeart(props.workout.id)
    if (found && !nights.loaded) await nights.load()
    heart.value = found
  } catch {
    // Without a connection the workout itself is still here, and that is what the page is about.
  }
}
onMounted(() => void load())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})

const from = computed(() => namesOf(nights.trackers, heart.value?.trackers ?? []).join(', '))
const every = computed(() => (heart.value?.everySec ?? 60) / 60)
const minutes = computed(() => (heart.value?.beats.length ?? 0) * every.value)
const tickEvery = computed(() => [5, 10, 15, 30, 60, 120, 240].find(step => minutes.value / step <= 5) ?? 240)
const sets = computed(() => setMinutes(props.workout.exercises, props.workout.startedAt).filter(minute => minute >= 0 && minute <= minutes.value))
/** `12 min` under the axis, and `12:35` for a moment between two of them. */
const timeText = (minute: number) => (Number.isInteger(minute) ? `${minute} min` : formatClock(Math.round(minute * 60)))
</script>

<template>
  <UCard
    v-if="heart"
    as="section"
    :aria-label="t('signals.workout.title')"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('signals.workout.title') }}
    </h2>
    <p
      v-if="from"
      class="mt-0.5 text-sm wrap-anywhere text-muted"
    >
      {{ from }}
    </p>
    <dl class="mt-3 grid grid-cols-2 gap-4">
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
    </dl>
    <DayChart
      kind="line"
      :values="heart.beats"
      :every="every"
      :table-every="Math.max(1, Math.round(1 / every))"
      :tick-every="tickEvery"
      :time-text="timeText"
      :color="areaColor('strength')"
      :label="t('signals.workout.title')"
      :unit="t('signals.heart.unit')"
      :moments="sets"
      :moments-label="t('signals.workout.sets')"
      class="mt-3"
    />
    <p class="mt-3 text-sm text-muted">
      {{ t('signals.workout.note') }}
      <a
        :href="MOGHADDAM_2026.url"
        target="_blank"
        rel="noopener noreferrer"
        class="underline decoration-1 underline-offset-2"
      >{{ t('signals.workout.source') }}</a>
    </p>

    <div class="mt-4 border-t border-default pt-4">
      <h3 class="text-sm text-muted">
        {{ t('signals.load.workout.title') }}
      </h3>
      <template v-if="heart.load !== null && heart.strain !== null && heart.strainBand && heart.zoneMin">
        <p class="flex flex-wrap items-baseline gap-x-2">
          <span class="text-2xl font-semibold text-highlighted tabular-nums">{{ t('scores.outOf', { value: scoreText('strain', heart.strain), most: STRAIN_MOST }) }}</span>
          <span class="flex items-center gap-1.5 text-sm text-muted">
            <span
              class="size-2.5 shrink-0 self-center rounded-sm"
              :style="{ background: strainColor(heart.strainBand) }"
            />
            {{ t(`scores.bands.strain.${heart.strainBand}`) }}
          </span>
        </p>
        <ZoneBar
          :zone-min="heart.zoneMin"
          class="mt-3"
        />
        <p class="mt-3 text-xs text-muted tabular-nums">
          {{ t('signals.load.raw', { load: amountText(heart.load) }) }}
        </p>
        <p class="mt-3 text-sm text-muted">
          {{ t('signals.load.workout.note') }}
          <a
            :href="ZHANG_2020.url"
            target="_blank"
            rel="noopener noreferrer"
            class="underline decoration-1 underline-offset-2"
          >{{ t('signals.load.workout.source') }}</a>
        </p>
      </template>
      <p
        v-else
        class="mt-1 text-sm text-muted"
      >
        {{ t('signals.load.workout.missing') }}
        <NuxtLink
          to="/mind/signals"
          class="underline decoration-1 underline-offset-2"
        >{{ t('signals.load.workout.more') }}</NuxtLink>
      </p>
    </div>
  </UCard>
</template>
