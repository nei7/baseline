<script setup lang="ts">
import { BEFORE_MIN_DAYS, LOAD_SOURCES, type LoadReport, RECENT_MIN_DAYS, RESTING_MIN_NIGHTS, STRAIN_MOST, STRAIN_SOURCES, USUAL_MIN_NIGHTS, WHOLE_DAY_MIN } from '@baseline/shared'

/**
 * The load of one day: a number worked out from the pulse alone and put on a scale from 0 to 21,
 * with the word for where on it that is, next to what is usual for the same person, the minutes in
 * the zones of effort, and the days before. The scale is the app's own and the card says so. It has
 * no goal and earns no points, so nothing here says that more or less of it would be better. The
 * server works it out; this only shows it, and says what it stands on.
 */
const props = defineProps<{
  /** The chosen day, the last of those in the report. */
  date: string
  /** null until it is there. */
  report: LoadReport | null
  failed: boolean
}>()

const { t } = useI18n()

/** The chosen day, when something measured its pulse. */
const day = computed(() => props.report?.items.find(({ date }) => date === props.date) ?? null)
const basis = computed(() => props.report?.basis ?? null)
const from = computed(() => loadFrom(props.date))
const charted = computed(() => (props.report ? strainBars(props.report.items, from.value, props.date).length > 0 : false))

const strainText = (strain: number) => scoreText('strain', strain)
const range = (usual: { low: number, high: number }) => (strainText(usual.low) === strainText(usual.high) ? strainText(usual.low) : `${strainText(usual.low)}–${strainText(usual.high)}`)
/** What the scale stands on comes after what the sum does, each source once. */
const sources = sourcesOnce(LOAD_SOURCES, STRAIN_SOURCES)

const lately = computed(() => {
  const report = props.report
  if (!report?.recent) return t('signals.load.recent.later', { needed: RECENT_MIN_DAYS })
  const recent = { recent: strainText(report.recent.strain), recentDays: report.recent.days }
  return report.before
    ? t('signals.load.recent.both', { ...recent, before: strainText(report.before.strain), beforeDays: report.before.days })
    : t('signals.load.recent.alone', { ...recent, needed: BEFORE_MIN_DAYS })
})

const print = computed(() => {
  const known = basis.value
  if (!known) return ''
  const named = { resting: formatDecimal(known.resting, 1), highest: known.highest }
  return known.highestFrom === 'own' ? t('signals.load.basis.own', named) : t('signals.load.basis.age', named)
})
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('signals.load.title')"
  >
    <h3 class="font-medium text-highlighted">
      {{ t('signals.load.title') }}
    </h3>
    <p
      v-if="failed"
      class="mt-1 text-sm text-muted"
    >
      {{ t('signals.load.failed') }}
    </p>
    <USkeleton
      v-else-if="!report"
      class="mt-3 h-48 rounded-lg"
    />
    <template v-else>
      <p class="mt-0.5 text-sm text-muted">
        {{ t('signals.load.lead') }}
      </p>

      <p
        v-if="!day"
        class="mt-3 text-sm text-muted"
      >
        {{ t('signals.heart.empty') }}
      </p>
      <div
        v-else-if="!basis || day.load === null || day.strain === null || !day.strainBand || !day.zoneMin"
        class="mt-3 grid gap-2 text-sm"
      >
        <p class="font-medium text-highlighted">
          {{ t('signals.load.missing.title') }}
        </p>
        <p
          v-if="report.missing.includes('resting')"
          class="text-default"
        >
          {{ t('signals.load.missing.resting', { n: RESTING_MIN_NIGHTS }) }}
          <NuxtLink
            to="/mind/sleep"
            class="underline decoration-1 underline-offset-2"
          >{{ t('signals.load.missing.nights') }}</NuxtLink>
        </p>
        <p
          v-if="report.missing.includes('highest')"
          class="text-default"
        >
          {{ t('signals.load.missing.highest') }}
          <NuxtLink
            to="/settings"
            class="underline decoration-1 underline-offset-2"
          >{{ t('signals.load.profile') }}</NuxtLink>
        </p>
      </div>
      <template v-else>
        <div class="mt-3 grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-5">
          <ScoreRing
            size="lg"
            :name="t('signals.load.day')"
            :value="day.strain"
            :most="STRAIN_MOST"
            :digits="1"
            :band="t(`scores.bands.strain.${day.strainBand}`)"
            :color="strainColor(day.strainBand)"
          />
          <dl v-if="report.usualStrain">
            <dt class="text-sm text-muted">
              {{ t('signals.load.usual') }}
            </dt>
            <dd class="text-2xl font-semibold text-highlighted tabular-nums">
              {{ t('scores.outOf', { value: range(report.usualStrain), most: STRAIN_MOST }) }}
            </dd>
          </dl>
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('signals.load.usualLater', { needed: USUAL_MIN_NIGHTS, n: USUAL_MIN_NIGHTS - report.usualDays }) }}
          </p>
        </div>
        <!-- Next to the number, because it says how to read it. -->
        <p
          v-if="!day.whole"
          class="mt-2 text-sm text-muted"
        >
          {{ t('signals.load.partial', { time: formatMinutes(Math.round(day.measuredMin)), hours: WHOLE_DAY_MIN / 60 }) }}
        </p>

        <ZoneBar
          :zone-min="day.zoneMin"
          class="mt-4"
        />
        <p class="mt-3 text-xs text-muted tabular-nums">
          {{ t('signals.load.raw', { load: amountText(day.load) }) }}
        </p>
      </template>

      <div
        v-if="charted"
        class="mt-4 border-t border-default pt-4"
      >
        <h4 class="text-sm font-medium text-highlighted">
          {{ t('signals.load.days.title', { n: LOAD_DAYS }) }}
        </h4>
        <LoadChart
          :days="report.items"
          :from="from"
          :to="date"
          :usual="report.usualStrain"
          :label="t('signals.load.days.label')"
          class="mt-3"
        />
        <p
          v-if="basis && day"
          class="mt-3 text-sm text-default"
        >
          {{ lately }}
        </p>
      </div>

      <div
        v-if="basis && day"
        class="mt-4 grid gap-1 border-t border-default pt-4 text-xs text-muted"
      >
        <p>
          {{ print }}
          <NuxtLink
            v-if="basis.highestFrom === 'age'"
            to="/settings"
            class="underline decoration-1 underline-offset-2"
          >{{ t('signals.load.profile') }}</NuxtLink>
        </p>
        <p v-if="basis.sex === null">
          {{ t('signals.load.basis.sexUnknown') }}
        </p>
      </div>

      <details class="mt-4 border-t border-default pt-4 text-sm text-muted">
        <summary class="cursor-pointer font-medium text-highlighted">
          {{ t('nights.evidence.title') }}
        </summary>
        <div class="mt-3 grid gap-2">
          <p>{{ t('signals.load.evidence.what') }}</p>
          <p>{{ t('signals.load.evidence.scale') }}</p>
          <p>{{ t('signals.load.evidence.strength') }}</p>
          <p>{{ t('signals.load.evidence.movement') }}</p>
          <p>{{ t('signals.load.evidence.heat') }}</p>
          <p>{{ t('signals.load.evidence.burst') }}</p>
          <p>{{ t('signals.load.evidence.weight') }}</p>
          <p>{{ t('signals.load.evidence.zones') }}</p>
          <p>{{ t('signals.load.evidence.whole') }}</p>
          <p>{{ t('signals.load.evidence.usual') }}</p>
          <p>{{ t('signals.load.evidence.age') }}</p>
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
    </template>
  </UCard>
</template>
