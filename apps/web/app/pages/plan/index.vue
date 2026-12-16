<script setup lang="ts">
import { type LocalDate, type PlannerItem, addDays, dayPlan, earlierTasks, inboxTasks, newId, planBetween } from '@baseline/shared'

/** The plan as lists: today, the days to come, tasks without a day, and what was done lately. */
const { t, d } = useI18n()
const toast = useToast()
const store = usePlannerStore()
const today = useTodayStore()
const outbox = useOutbox()
const dialogs = usePlanDialogs()

useHead({ title: () => `${t('plan.title')} · ${t('app.name')}` })

/** How far ahead "the days to come" look. */
const UPCOMING_DAYS = 60

type View = 'today' | 'upcoming' | 'inbox' | 'done'
const view = ref<View>('today')

onMounted(() => {
  outbox.listen()
  void store.load()
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const now = computed(() => today.currentDate())
const earlier = computed(() => earlierTasks(store.known, now.value))
const forToday = computed(() => dayPlan(store.known, now.value))
const inbox = computed(() => inboxTasks(store.known))
const upcoming = computed(() => [...planBetween(store.known, addDays(now.value, 1), addDays(now.value, UPCOMING_DAYS)).entries()].sort(([a], [b]) => (a < b ? -1 : 1)))
const done = computed(() => {
  const days = new Map<LocalDate, PlannerItem[]>()
  for (const item of store.known) {
    if (item.kind !== 'task' || item.doneDate === null) continue
    days.set(item.doneDate, [...(days.get(item.doneDate) ?? []), item])
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? 1 : -1))
})

const tabs = computed(() => [
  { label: t('plan.views.today'), value: 'today' as const },
  { label: t('plan.views.upcoming'), value: 'upcoming' as const },
  { label: inbox.value.length > 0 ? t('plan.views.inboxCount', { n: inbox.value.length }) : t('plan.views.inbox'), value: 'inbox' as const },
  { label: t('plan.views.done'), value: 'done' as const }
])

const dayLabel = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

// ---- adding with one line ---------------------------------------------------------------------

const quick = ref('')

/** A line typed in becomes a task: for today, or without a day when the inbox is open. */
function addQuick() {
  const title = quick.value.trim()
  if (title === '') return
  quick.value = ''
  void store.save(newId(), { ...newPlanInput('task', view.value === 'inbox' ? null : now.value), title })
}

function moveEarlierToToday() {
  for (const item of earlier.value) void store.moveTo(item, now.value)
}
</script>

<template>
  <div>
    <PageHeader
      :title="t('plan.title')"
      :description="t('plan.lead')"
    >
      <UButton
        to="/plan/calendar"
        :label="t('plan.calendar.title')"
        icon="i-lucide-calendar-days"
        color="neutral"
        variant="outline"
      />
    </PageHeader>

    <div class="grid gap-5">
      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
      />

      <form
        class="flex gap-2"
        @submit.prevent="addQuick"
      >
        <UInput
          v-model="quick"
          :placeholder="view === 'inbox' ? t('plan.quick.inbox') : t('plan.quick.today')"
          :aria-label="t('plan.quick.label')"
          maxlength="200"
          autocomplete="off"
          enterkeyhint="done"
          class="min-w-0 flex-1"
        />
        <UButton
          type="submit"
          :label="t('plan.quick.add')"
          :disabled="quick.trim() === ''"
        />
        <UButton
          icon="i-lucide-sliders-horizontal"
          color="neutral"
          variant="outline"
          :aria-label="t('plan.quick.more')"
          @click="dialogs.create('task', view === 'inbox' ? null : now, quick.trim()); quick = ''"
        />
      </form>

      <UTabs
        v-model="view"
        :items="tabs"
        :content="false"
        class="w-full"
      />

      <USkeleton
        v-if="!store.loaded && !store.errorKey"
        class="h-40 rounded-lg"
      />

      <template v-else-if="view === 'today'">
        <UCard
          v-if="earlier.length > 0"
          as="section"
          :aria-label="t('plan.earlier.title')"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-medium text-highlighted">
              {{ t('plan.earlier.title') }}
            </h2>
            <UButton
              :label="t('plan.earlier.moveAll')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="moveEarlierToToday"
            />
          </div>
          <p class="mt-1 text-sm text-muted">
            {{ t('plan.earlier.lead') }}
          </p>
          <ul class="mt-2 divide-y divide-default">
            <PlanItemRow
              v-for="item in earlier"
              :key="item.id"
              :item="item"
              show-date
            />
          </ul>
        </UCard>

        <UCard
          as="section"
          :aria-label="t('plan.views.today')"
        >
          <h2 class="font-medium text-highlighted first-letter:uppercase">
            {{ dayLabel(now) }}
          </h2>
          <ul
            v-if="forToday.length > 0"
            class="mt-2 divide-y divide-default"
          >
            <PlanItemRow
              v-for="occurrence in forToday"
              :key="occurrence.item.id"
              :item="occurrence.item"
              :date="occurrence.date"
            />
          </ul>
          <p
            v-else
            class="mt-2 text-sm text-muted"
          >
            {{ t('plan.empty.today') }}
          </p>
        </UCard>
      </template>

      <template v-else-if="view === 'upcoming'">
        <UCard
          v-for="[date, occurrences] in upcoming"
          :key="date"
          as="section"
          :aria-label="dayLabel(date)"
        >
          <h2 class="font-medium text-highlighted first-letter:uppercase">
            {{ dayLabel(date) }}
          </h2>
          <ul class="mt-2 divide-y divide-default">
            <PlanItemRow
              v-for="occurrence in occurrences"
              :key="occurrence.item.id"
              :item="occurrence.item"
              :date="occurrence.date"
            />
          </ul>
        </UCard>
        <p
          v-if="upcoming.length === 0"
          class="text-sm text-muted"
        >
          {{ t('plan.empty.upcoming') }}
        </p>
      </template>

      <template v-else-if="view === 'inbox'">
        <UCard
          v-if="inbox.length > 0"
          as="section"
          :aria-label="t('plan.views.inbox')"
        >
          <ul class="divide-y divide-default">
            <PlanItemRow
              v-for="item in inbox"
              :key="item.id"
              :item="item"
            />
          </ul>
        </UCard>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('plan.empty.inbox') }}
        </p>
      </template>

      <template v-else>
        <UCard
          v-for="[date, items] in done"
          :key="date"
          as="section"
          :aria-label="dayLabel(date)"
        >
          <h2 class="font-medium text-highlighted first-letter:uppercase">
            {{ dayLabel(date) }}
          </h2>
          <ul class="mt-2 divide-y divide-default">
            <PlanItemRow
              v-for="item in items"
              :key="item.id"
              :item="item"
            />
          </ul>
        </UCard>
        <p
          v-if="done.length === 0"
          class="text-sm text-muted"
        >
          {{ t('plan.empty.done') }}
        </p>
      </template>
    </div>
  </div>
</template>
