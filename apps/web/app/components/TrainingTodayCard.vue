<script setup lang="ts">
/**
 * Training on the first screen: the workout in progress, the one done today, or the next one of
 * the plan. Nothing when there is no plan: the first screen does not nag about a module the
 * person has not started using.
 */
const { t } = useI18n()
const store = useTrainingStore()
const today = useTodayStore()

onMounted(() => void store.load(false))

const doneToday = computed(() => store.pack?.recent.find(item => item.finishedAt !== null && item.date === today.currentDate()) ?? null)
</script>

<template>
  <UCard v-if="store.active || doneToday || store.nextDay">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ t('training.title') }}
        </h2>
        <p
          v-if="store.active"
          class="mt-0.5 truncate text-sm text-muted"
        >
          {{ t('training.today.inProgress', { name: store.active.name }) }}
        </p>
        <p
          v-else-if="doneToday"
          class="mt-0.5 truncate text-sm text-muted"
        >
          {{ t('training.today.done', { name: doneToday.name }) }}
        </p>
        <p
          v-else-if="store.nextDay"
          class="mt-0.5 truncate text-sm text-muted"
        >
          {{ t('training.today.next', { name: store.nextDay.name }) }}
        </p>
      </div>
      <UButton
        v-if="store.active"
        :to="`/training/workout/${store.active.id}`"
        :label="t('training.continue')"
        icon="i-lucide-play"
        class="shrink-0"
      />
      <UIcon
        v-else-if="doneToday"
        name="i-lucide-check"
        class="size-6 shrink-0 text-primary"
      />
      <UButton
        v-else
        to="/training"
        :label="t('training.today.open')"
        color="neutral"
        variant="outline"
        class="shrink-0"
      />
    </div>
  </UCard>
</template>
