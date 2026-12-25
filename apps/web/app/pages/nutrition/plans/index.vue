<script setup lang="ts">
/** Meal plans: days of eating under a name, to come back to. */
const { t } = useI18n()
const toast = useToast()
const store = useMealPlansStore()
const outbox = useOutbox()

useHead({ title: () => `${t('mealPlans.title')} · ${t('app.name')}` })

onMounted(() => {
  outbox.listen()
  void store.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const rows = computed(() =>
  store.plans.map(({ id, name, days, score }) => {
    const average = averageDay(days)
    return {
      id,
      name,
      score,
      line: [t('mealPlans.days', { n: days.length }, days.length), average ? t('mealPlans.average', { kcal: formatDecimal(average.kcal, 0) }) : t('mealPlans.nothing')].join(' · ')
    }
  })
)

const naming = ref(false)
async function begin({ name, days }: { name: string, days: number }) {
  await navigateTo(`/nutrition/plans/${store.begin(name, days).id}`)
}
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
      :title="t('mealPlans.title')"
      :description="t('mealPlans.lead')"
    >
      <UButton
        :label="t('mealPlans.new')"
        icon="i-lucide-plus"
        @click="naming = true"
      />
    </PageHeader>

    <UAlert
      v-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
    />
    <USkeleton
      v-else-if="!store.loaded"
      class="h-40 rounded-lg"
    />
    <p
      v-else-if="rows.length === 0"
      class="text-sm text-muted"
    >
      {{ t('mealPlans.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="row in rows"
        :key="row.id"
      >
        <NuxtLink
          :to="`/nutrition/plans/${row.id}`"
          class="flex items-center gap-3 py-3 focus-visible:outline-3 focus-visible:outline-primary/40"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium text-highlighted">{{ row.name }}</span>
            <span class="block text-sm text-muted tabular-nums">{{ row.line }}</span>
            <ScoreLine
              v-if="row.score"
              :score="{ value: row.score.value, basis: row.score.estimated ? 'estimated' : 'counted' }"
              bandless
              class="mt-0.5"
            />
          </span>
          <UIcon
            name="i-lucide-chevron-right"
            class="size-5 shrink-0 text-dimmed"
          />
        </NuxtLink>
      </li>
    </ul>

    <PlanNameModal
      v-model:open="naming"
      @save="begin"
    />
  </div>
</template>
