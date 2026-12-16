<script setup lang="ts">
import { MEASUREMENT_METRICS, type Measurement, type MeasurementMetric, addDays, weeklyRate, weightTrend } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'
import { localDb, readCached, writeCached } from '~/offline/db'

/**
 * Body weight and circumferences. A value is shown at once and sent when there is a connection,
 * like a habit: the scale is in the bathroom, the connection may not be.
 */
const { t, d } = useI18n()
const toast = useToast()
const session = useSessionStore()
const today = useTodayStore()
const outbox = useOutbox()
const api = useApi()

useHead({ title: () => `${t('body.title')} · ${t('app.name')}` })

const metric = ref<MeasurementMetric>('weight')
/** Oldest first. */
const items = ref<Measurement[]>([])
const loaded = ref(false)
const errorKey = ref<string | null>(null)
/** The value being typed in. */
const entry = reactive<{ date: string, value: number | null }>({ date: today.currentDate(), value: null })

const unit = computed(() => (metric.value === 'weight' ? 'kg' : 'cm'))
const metricItems = computed(() => MEASUREMENT_METRICS.map(value => ({ label: t(`body.metrics.${value}`), value })))

const db = () => {
  const userId = session.me?.user.id
  return userId ? localDb(userId) : null
}
const cacheKey = () => `body:${metric.value}`

async function keep() {
  const local = db()
  if (local) await writeCached(local, cacheKey(), items.value)
}

async function load() {
  const asked = metric.value
  errorKey.value = null
  try {
    if (!(await outbox.flush())) throw new ApiProblem('network', 0)
    const to = today.currentDate()
    const fresh = (await unwrap(api.GET('/api/v1/measurements', { params: { query: { metric: asked, from: addDays(to, -365), to } } }))).items
    // Another kind was chosen, or a value added, while the answer was on its way.
    if (asked !== metric.value || outbox.pending.value > 0) return
    items.value = fresh
    await keep()
  } catch (error) {
    const local = db()
    const stored = local ? await readCached<Measurement[]>(local, `body:${asked}`) : null
    if (asked !== metric.value) return
    if (stored) items.value = stored
    else if (items.value.length === 0) errorKey.value = problemMessageKey(error)
  } finally {
    loaded.value = true
  }
}

onMounted(() => {
  outbox.listen()
  void load()
})

watch(metric, () => {
  items.value = []
  loaded.value = false
  entry.value = null
  void load()
})

// ---- adding a value ---------------------------------------------------------------------------

const saving = ref(false)

const limits = computed(() => (metric.value === 'weight' ? { min: 20, max: 400 } : { min: 10, max: 300 }))

async function save() {
  const value = entry.value
  const date = entry.date
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today.currentDate()) {
    toast.add({ title: t('body.invalid'), color: 'neutral', icon: 'i-lucide-pencil' })
    return
  }
  saving.value = true
  try {
    const saved: Measurement = { metric: metric.value, date, value, updatedAt: new Date().toISOString() }
    items.value = [...items.value.filter(item => item.date !== date), saved].sort((a, b) => (a.date < b.date ? -1 : 1))
    entry.value = null
    const sent = outbox.change({ method: 'PUT', path: `/api/v1/measurements/${saved.metric}/${date}`, key: `measurement:${saved.metric}:${date}`, body: { value } })
    await keep()
    await sent
    toast.add({ title: t('body.saved'), icon: 'i-lucide-check' })
  } catch (error) {
    console.error('[body] a value could not be stored', error)
    toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove(item: Measurement) {
  items.value = items.value.filter(other => other.date !== item.date)
  try {
    const sent = outbox.change({ method: 'DELETE', path: `/api/v1/measurements/${item.metric}/${item.date}`, key: `measurement:${item.metric}:${item.date}` })
    await keep()
    await sent
  } catch (error) {
    console.error('[body] a removal could not be stored', error)
    toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
  }
}

// ---- reading the series -----------------------------------------------------------------------

const trend = computed(() => weightTrend(items.value.map(item => ({ date: item.date, value: item.value }))))
const latestTrend = computed(() => trend.value.at(-1) ?? null)
const rate = computed(() => weeklyRate(trend.value, today.currentDate()))

const series = computed<ChartSeries[]>(() => {
  const measured = items.value.map(item => ({ date: item.date, value: item.value }))
  if (metric.value !== 'weight') return [{ key: 'value', label: t(`body.metrics.${metric.value}`), color: areaColor('strength'), mark: 'line', points: measured }]
  return [
    { key: 'weighing', label: t('body.weighing'), color: 'var(--ui-text-dimmed)', mark: 'dots', points: measured },
    { key: 'trend', label: t('body.trend'), color: areaColor('strength'), mark: 'line', plain: true, points: trend.value.map(point => ({ date: point.date, value: Math.round(point.trend * 100) / 100 })) }
  ]
})

const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatDecimal(Math.abs(value), 1)}`
const longDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const newestFirst = computed(() => [...items.value].reverse())
</script>

<template>
  <div>
    <UButton
      to="/training"
      :label="t('training.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('body.title')"
      :description="t('body.lead')"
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

      <UCard>
        <form
          class="grid grid-cols-2 items-end gap-3 sm:grid-cols-[12rem_10rem_8rem_auto]"
          novalidate
          @submit.prevent="save"
        >
          <UFormField
            :label="t('body.metric')"
            class="col-span-2 sm:col-span-1"
          >
            <USelect
              v-model="metric"
              :items="metricItems"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('body.date')">
            <UInput
              v-model="entry.date"
              type="date"
              :max="today.currentDate()"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('body.value', { unit })">
            <NumberField
              v-model="entry.value"
              :min="limits.min"
              :max="limits.max"
              :label="t('body.value', { unit })"
            />
          </UFormField>
          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="saving"
            class="col-span-2 justify-center sm:col-span-1"
          />
        </form>
      </UCard>

      <UAlert
        v-if="errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
      />
      <USkeleton
        v-else-if="!loaded"
        class="h-56 rounded-lg"
      />
      <UCard v-else-if="items.length === 0">
        <p class="text-sm text-muted">
          {{ t('body.empty') }}
        </p>
      </UCard>
      <template v-else>
        <UCard>
          <template v-if="metric === 'weight' && latestTrend">
            <p class="text-sm text-muted">
              {{ t('body.trend') }}
            </p>
            <p class="text-4xl leading-tight font-semibold text-highlighted tabular-nums">
              {{ formatDecimal(latestTrend.trend, 1) }} <span class="text-base font-normal text-muted">kg</span>
            </p>
            <p
              v-if="rate !== null"
              class="mt-1 text-sm text-muted"
            >
              {{ t('body.rate', { value: signed(rate.perWeek), days: rate.days }) }}
            </p>
          </template>
          <LineChart
            v-if="items.length >= 2"
            :series="series"
            :unit="unit"
            :label="t(`body.metrics.${metric}`)"
            :class="metric === 'weight' ? 'mt-4' : ''"
          />
          <p
            v-if="metric === 'weight'"
            class="mt-3 text-sm text-muted"
          >
            {{ t('body.trendNote') }}
          </p>
        </UCard>

        <UCard>
          <h2 class="font-medium text-highlighted">
            {{ t('body.entries') }}
          </h2>
          <ul class="mt-2 divide-y divide-default">
            <li
              v-for="item in newestFirst"
              :key="item.date"
              class="flex items-center gap-3 py-2"
            >
              <span class="min-w-0 flex-1 truncate text-sm text-muted first-letter:uppercase">{{ longDate(item.date) }}</span>
              <span class="font-medium text-highlighted tabular-nums">{{ formatDecimal(item.value, 1) }} {{ unit }}</span>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('body.remove', { date: longDate(item.date) })"
                @click="remove(item)"
              />
            </li>
          </ul>
        </UCard>
      </template>
    </div>
  </div>
</template>
