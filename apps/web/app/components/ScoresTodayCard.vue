<script setup lang="ts">
import { STRAIN_MOST } from '@baseline/shared'

/**
 * The scores of today on the first screen: the night, the recovery after it and the load so far as
 * three rings, and under them how the time spent still divides between the levels of the stress of
 * the body. Each is the app's own formula, and the page a ring leads to says so and what it stands
 * on. A day without any score has no card: somebody without a strap or a watch sees nothing here.
 */
const props = defineProps<{ date: string }>()

const { t } = useI18n()
const store = useScoresStore()
const nights = useNightsStore()

const failed = ref(false)

async function load() {
  const date = props.date
  const there = await store.load(date, date)
  if (date === props.date) failed.value = !there
}
onMounted(() => void load())
watch(() => props.date, () => void load())
// The load and the stress of today grow through the day.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})

const day = computed(() => store.dayOf(props.date))
/** That the scores did not come is said only to somebody with a strap or a watch: nobody else would have any. */
const missed = computed(() => failed.value && !store.known(props.date) && nights.trackers.length > 0)

const rings = computed(() => {
  const { sleep = null, recovery = null, strain = null } = day.value ?? {}
  return [
    {
      key: 'sleep',
      to: '/mind/sleep',
      open: t('scores.today.openSleep'),
      name: t('scores.today.sleep'),
      value: sleep?.score ?? null,
      most: 100,
      digits: 0,
      band: sleep && t(`scores.bands.sleep.${sleep.band}`),
      color: sleep && levelColor(sleep.band),
      reason: t('scores.today.noSleep')
    },
    {
      key: 'recovery',
      to: '/mind/recovery',
      open: t('scores.today.openRecovery'),
      name: t('scores.today.recovery'),
      value: recovery?.score ?? null,
      most: 100,
      digits: 0,
      band: recovery && t(`scores.bands.recovery.${recovery.band}`),
      color: recovery && levelColor(recovery.band),
      // Without a night there is nothing to recover from; with one, it is its pulse or the nights before that are missing.
      reason: sleep ? t('scores.today.noRecovery') : t('scores.today.noSleep')
    },
    {
      key: 'strain',
      to: '/mind/signals',
      open: t('scores.today.openStrain'),
      name: t('scores.today.strain'),
      value: strain?.value ?? null,
      most: STRAIN_MOST,
      digits: 1,
      band: strain && t(`scores.bands.strain.${strain.band}`),
      color: strain && strainColor(strain.band),
      reason: t('scores.today.noStrain')
    }
  ]
})
</script>

<template>
  <UCard
    v-if="day || missed"
    as="section"
    :aria-label="t('scores.today.title')"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('scores.today.title') }}
    </h2>
    <p
      v-if="!day"
      class="mt-1 text-sm text-muted"
    >
      {{ t('scores.today.failed') }}
    </p>
    <template v-else>
      <ul class="mt-3 grid grid-cols-3 gap-1">
        <li
          v-for="ring in rings"
          :key="ring.key"
        >
          <NuxtLink
            :to="ring.to"
            class="block rounded-lg px-1 py-1.5 transition-colors hover:bg-elevated focus-visible:outline-3 focus-visible:outline-primary/40"
          >
            <ScoreRing
              :name="ring.name"
              :value="ring.value"
              :most="ring.most"
              :digits="ring.digits"
              :band="ring.band"
              :color="ring.color"
              :reason="ring.reason"
            />
            <span class="sr-only">{{ ring.open }}</span>
          </NuxtLink>
        </li>
      </ul>

      <NuxtLink
        v-if="day.stress"
        to="/mind/signals"
        class="mt-3 block rounded-lg px-1 py-1.5 transition-colors hover:bg-elevated focus-visible:outline-3 focus-visible:outline-primary/40"
      >
        <span class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span class="font-medium text-default">{{ t('scores.today.stress') }}</span>
          <span class="text-muted tabular-nums">{{ t('scores.today.stressValue', { level: scoreText('stress', day.stress.average) }) }} · {{ t(`scores.bands.stress.${day.stress.band}`) }}</span>
        </span>
        <LevelBar
          :stress="day.stress"
          class="mt-2"
        />
      </NuxtLink>

      <p
        v-if="day.strain || day.stress"
        class="mt-3 text-xs text-muted"
      >
        {{ t('scores.today.soFar') }}
      </p>
    </template>
  </UCard>
</template>
