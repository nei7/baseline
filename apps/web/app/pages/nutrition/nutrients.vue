<script setup lang="ts">
import { FAIR_COVERAGE, LOW_SHARE, NUTRIENT_UNITS, type NutrientReport, REFERENCE_SOURCE } from '@baseline/shared'

/**
 * Vitamins and minerals: what the last days brought on average, next to values that are enough
 * for healthy adults. The lowest come first, with where to find more. The page says what it does
 * not know, and that none of it is a finding about the body.
 */
const { t } = useI18n()
const api = useApi()
const today = useTodayStore()

useHead({ title: () => `${t('nutrients.title')} · ${t('app.name')}` })

const days = ref<'7' | '28'>('7')
const report = ref<NutrientReport | null>(null)
const errorKey = ref<string | null>(null)

async function load() {
  errorKey.value = null
  try {
    report.value = await unwrap(api.GET('/api/v1/nutrition/nutrients', { params: { query: { date: today.currentDate(), days: days.value } } }))
  } catch (error) {
    report.value = null
    errorKey.value = problemMessageKey(error)
  }
}
onMounted(load)
watch(days, load)

const tabs = computed(() => [
  { label: t('nutrients.week'), value: '7' as const },
  { label: t('nutrients.month'), value: '28' as const }
])

const rows = computed(() =>
  (report.value?.nutrients ?? [])
    .map(nutrient => ({ ...nutrient, share: nutrient.average / nutrient.reference, unit: NUTRIENT_UNITS[nutrient.key] }))
    .sort((a, b) => a.share - b.share)
)
const low = computed(() => rows.value.filter(row => row.share < LOW_SHARE))
const enough = computed(() => rows.value.filter(row => row.share >= LOW_SHARE))
const groups = computed(() => [
  { key: 'low', rows: low.value },
  { key: 'enough', rows: enough.value }
] as const)

const number = (value: number) => formatDecimal(value, value >= 100 ? 0 : value >= 10 ? 1 : 2)
const color = areaColor('nutrition')
const track = `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('nutrients.title')"
      :description="t('nutrients.lead')"
    />

    <div class="grid gap-5">
      <UTabs
        v-model="days"
        :items="tabs"
        :content="false"
        class="w-full"
      />

      <UAlert
        v-if="errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
      />
      <USkeleton
        v-else-if="!report"
        class="h-96 rounded-lg"
      />
      <p
        v-else-if="report.days === 0"
        class="text-sm text-muted"
      >
        {{ t('nutrients.empty') }}
      </p>
      <template v-else>
        <p class="text-sm text-default">
          {{ t('nutrients.basis', { n: report.days, percent: Math.round(report.coverage * 100) }, report.days) }}
        </p>
        <UAlert
          v-if="report.coverage < FAIR_COVERAGE"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('nutrients.partial.title')"
          :description="t('nutrients.partial.body')"
        />

        <template
          v-for="group in groups"
          :key="group.key"
        >
          <UCard
            v-if="group.rows.length > 0"
            as="section"
            :aria-label="t(`nutrients.groups.${group.key}`)"
          >
            <h2 class="font-medium text-highlighted">
              {{ t(`nutrients.groups.${group.key}`) }}
            </h2>
            <ul class="mt-4 grid gap-5">
              <li
                v-for="row in group.rows"
                :key="row.key"
              >
                <div class="flex items-baseline justify-between gap-3">
                  <span class="text-default">{{ t(`nutrients.names.${row.key}`) }}</span>
                  <span class="shrink-0 text-sm text-muted tabular-nums">{{ t('nutrients.ofReference', { value: number(row.average), reference: number(row.reference), unit: row.unit }) }}</span>
                </div>
                <div
                  role="meter"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuenow="Math.min(100, Math.round(row.share * 100))"
                  :aria-label="t(`nutrients.names.${row.key}`)"
                  class="mt-1.5 h-1.5 rounded-full"
                  :style="{ background: track }"
                >
                  <div
                    class="h-full rounded-full"
                    :style="{ width: `${Math.min(100, Math.round(row.share * 100))}%`, background: color }"
                  />
                </div>
                <p
                  v-if="group.key === 'low' && row.richIn.length > 0"
                  class="mt-1.5 text-sm text-muted"
                >
                  {{ t('nutrients.richIn', { foods: row.richIn.map(food => food.name).join('; ') }) }}
                </p>
                <p
                  v-else-if="row.from.length > 0"
                  class="mt-1.5 text-sm text-muted"
                >
                  {{ t('nutrients.from', { foods: row.from.map(food => food.name).join('; ') }) }}
                </p>
              </li>
            </ul>
          </UCard>
        </template>

        <div class="grid gap-2 text-sm text-muted">
          <p>{{ t('nutrients.honest') }}</p>
          <p>{{ t('nutrients.notes') }}</p>
          <p>
            <a
              :href="REFERENCE_SOURCE.url"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-1 underline-offset-2"
            >{{ REFERENCE_SOURCE.citation }}</a>
          </p>
        </div>
      </template>
    </div>
  </div>
</template>
