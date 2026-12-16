<script setup lang="ts">
/**
 * Eating on the first screen: what today adds up to so far and a way to the next meal. Nothing
 * until the person has logged something or set targets: the first screen does not nag about a
 * module they have not started using.
 */
const { t } = useI18n()
const store = useNutritionStore()
const today = useTodayStore()

onMounted(() => {
  void store.load(today.currentDate())
  void store.loadRecent()
})

const day = computed(() => (store.day?.date === today.currentDate() ? store.day : null))
const started = computed(() => day.value !== null && (day.value.targets !== null || day.value.entries.length > 0 || store.recent.length > 0))

const line = computed(() => {
  if (!day.value) return ''
  const { totals, targets, entries } = day.value
  const kcal = formatDecimal(totals.kcal, 0)
  const protein = formatDecimal(totals.proteinG, 0)
  if (targets) return t('nutrition.todayCard.withTargets', { kcal, target: targets.kcal, protein, proteinTarget: targets.proteinG })
  return entries.length > 0 ? t('nutrition.todayCard.plain', { kcal, protein }) : t('nutrition.todayCard.nothing')
})
</script>

<template>
  <UCard v-if="started">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ t('nutrition.title') }}
        </h2>
        <p class="mt-0.5 text-sm text-muted tabular-nums">
          {{ line }}
        </p>
      </div>
      <UButton
        to="/nutrition"
        :label="t('nutrition.todayCard.open')"
        color="neutral"
        variant="outline"
        class="shrink-0"
      />
    </div>
  </UCard>
</template>
