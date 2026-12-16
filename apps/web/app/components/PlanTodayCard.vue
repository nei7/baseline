<script setup lang="ts">
import { dayPlan, earlierTasks, isOpenTask } from '@baseline/shared'

/**
 * The plan on the first screen: what today holds, with tasks ticked off right here. On a hard
 * day only what takes little energy stays, with events, which happen anyway; the rest waits and
 * says so. Nothing at all until the person has put something into the plan.
 */
const props = defineProps<{ hard?: boolean }>()

const { t } = useI18n()
const store = usePlannerStore()
const today = useTodayStore()
const dialogs = usePlanDialogs()

onMounted(() => void store.load())

const now = computed(() => today.currentDate())
const all = computed(() => dayPlan(store.known, now.value))
const shown = computed(() => (props.hard ? all.value.filter(({ item }) => item.kind === 'event' || item.doneDate !== null || item.energy === 'low') : all.value))
const waiting = computed(() => all.value.length - shown.value.length)
const earlier = computed(() => earlierTasks(store.known, now.value).length)
/** Counted among what is shown: on a hard day the tasks that wait are not on the list of things to do. */
const open = computed(() => shown.value.filter(({ item }) => isOpenTask(item)).length)
</script>

<template>
  <UCard v-if="store.loaded && store.known.length > 0">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-medium text-highlighted">
        {{ t('plan.todayCard.title') }}
      </h2>
      <p
        v-if="open > 0"
        class="text-sm text-muted tabular-nums"
      >
        {{ t('plan.todayCard.open', { n: open }) }}
      </p>
    </div>

    <ul
      v-if="shown.length > 0"
      class="mt-2 divide-y divide-default"
    >
      <PlanItemRow
        v-for="occurrence in shown"
        :key="occurrence.item.id"
        :item="occurrence.item"
        :date="occurrence.date"
      />
    </ul>
    <p
      v-else-if="all.length === 0"
      class="mt-2 text-sm text-muted"
    >
      {{ t('plan.empty.today') }}
    </p>

    <p
      v-if="hard && waiting > 0"
      class="mt-2 text-sm text-muted"
    >
      {{ t('plan.todayCard.waiting', { n: waiting }, waiting) }}
    </p>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <UButton
        :label="t('plan.todayCard.add')"
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="dialogs.create('task', now)"
      />
      <UButton
        to="/plan"
        :label="earlier > 0 ? t('plan.todayCard.earlier', { n: earlier }) : t('plan.todayCard.all')"
        color="neutral"
        variant="link"
        size="sm"
      />
    </div>
  </UCard>
</template>
