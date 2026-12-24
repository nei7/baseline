<script setup lang="ts">
import { isKept, sleepHoursOf } from '@baseline/shared'

const { t, d } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const store = useTodayStore()
const nights = useNightsStore()
const signals = useSignalsStore()
const outbox = useOutbox()

useHead({ title: () => `${t('today.title')} · ${t('app.name')}` })

const day = computed(() => store.day)
const hard = computed(() => day.value?.mode === 'hard')
const name = computed(() => session.me?.profile?.displayName ?? session.me?.user.name ?? '')

const now = useNow({ interval: 60_000 })

const greeting = computed(() => {
  const hour = now.value.getHours()
  const key = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return t(`today.${key}`, { name: name.value })
})

// Noon UTC of the person's day shows the same calendar date in every time zone.
const dateLabel = computed(() => {
  const date = day.value?.date ?? store.currentDate()
  return d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
})

const due = computed(() => day.value?.habits.filter(item => item.due) ?? [])
const notDue = computed(() => day.value?.habits.filter(item => !item.due) ?? [])
const keptCount = computed(() => due.value.filter(item => isKept(item.log?.status)).length)

onMounted(() => {
  outbox.listen()
  void store.load()
  void nights.load()
  void signals.load()
})

// Coming back to the app after a while, or after midnight: show the day as it is now.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  void store.load()
  void nights.load()
  void signals.load()
})

// A button under a notification ticked a habit while this screen was open (public/push-sw.js).
useEventListener('serviceWorker' in navigator ? navigator.serviceWorker : null, 'message', (event: MessageEvent) => {
  if ((event.data as { type?: unknown } | null)?.type === 'day-changed') void store.load()
})

const checkinCard = useTemplateRef('checkinCard')
/** The habit a notification was about. */
const marked = ref<string | null>(null)
const { start: unmarkSoon } = useTimeoutFn(() => (marked.value = null), 4000, { immediate: false })

/**
 * Where a notification leads on this screen: `?checkin=1` to the check-in, `?habit=<id>` to one
 * habit. Followed once, when the day is there, and then gone from the address: coming back to
 * this screen later should not jump anywhere. A habit that is not on the list changes nothing.
 */
async function followLink() {
  const { checkin, habit, ...rest } = route.query
  if (!day.value || (checkin === undefined && habit === undefined)) return
  await router.replace({ query: rest })
  if (checkin !== undefined) return checkinCard.value?.show()
  if (!day.value.habits.some(item => item.habit.id === habit)) return
  marked.value = habit as string
  unmarkSoon()
}
onMounted(followLink)
watch([() => day.value !== null, () => route.query.checkin, () => route.query.habit], followLink, { flush: 'post' })

/** What a strap measured last night, to fill in the check-in with. */
const measuredSleep = computed(() => {
  const night = day.value && nights.nightOf(day.value.date)
  return night ? sleepHoursOf(night) : null
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

watch(
  () => store.lastGain,
  (gain) => {
    if (gain <= 0) return
    toast.add({ title: t('today.xpGained', { xp: gain }), icon: 'i-lucide-sparkles', duration: 2500 })
    store.lastGain = 0
  }
)

watch(
  () => store.levelUp,
  (level) => {
    if (level === null) return
    toast.add({ title: t('today.levelUp', { level }), description: t('today.levelUpBody'), icon: 'i-lucide-party-popper', actions: [{ label: t('progress.open'), color: 'neutral', variant: 'outline', onClick: () => void navigateTo('/progress') }] })
    store.levelUp = null
  }
)
</script>

<template>
  <div class="grid gap-6">
    <header class="flex items-start justify-between gap-4">
      <div class="min-w-0">
        <p class="text-sm text-muted first-letter:uppercase">
          {{ dateLabel }}
        </p>
        <h1 class="mt-1 text-2xl font-semibold tracking-tight text-highlighted">
          {{ greeting }}
        </h1>
      </div>
      <UButton
        v-if="day"
        :label="hard ? t('today.hardOn') : t('today.hardOff')"
        :icon="hard ? 'i-lucide-cloud-sun' : 'i-lucide-cloud-rain'"
        :color="hard ? 'primary' : 'neutral'"
        :variant="hard ? 'soft' : 'ghost'"
        size="sm"
        class="shrink-0"
        :aria-pressed="hard"
        @click="store.setMode(hard ? 'normal' : 'hard')"
      />
    </header>

    <UAlert
      v-if="hard"
      color="primary"
      variant="subtle"
      icon="i-lucide-feather"
      :title="t('today.hardTitle')"
      :description="t('today.hardBody')"
    />

    <UAlert
      v-if="outbox.pending.value > 0"
      color="neutral"
      variant="subtle"
      icon="i-lucide-cloud-upload"
      :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
      :description="t('sync.pendingBody')"
    />
    <UAlert
      v-if="outbox.dead.value > 0"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="t('sync.rejected', { n: outbox.dead.value }, outbox.dead.value)"
      :description="t('sync.rejectedBody')"
      :actions="[{ label: t('common.close'), color: 'neutral', variant: 'outline', onClick: () => void outbox.discardDead() }]"
    />

    <template v-if="day">
      <CheckinCard
        ref="checkinCard"
        :checkin="day.checkin"
        :measured-sleep="measuredSleep"
        @save="store.saveCheckin"
      />

      <ScoresTodayCard :date="day.date" />

      <UCard>
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-medium text-highlighted">
            {{ t('today.habits') }}
          </h2>
          <p
            v-if="due.length > 0"
            class="text-sm text-muted tabular-nums"
          >
            {{ t('today.habitsKept', { kept: keptCount, all: due.length }) }}
          </p>
        </div>

        <ul
          v-if="due.length > 0"
          class="mt-2 divide-y divide-default"
        >
          <HabitRow
            v-for="item in due"
            :key="item.habit.id"
            :item="item"
            :hard="hard"
            :marked="marked === item.habit.id"
            @log="store.logHabit(item.habit.id, $event)"
            @clear="store.clearHabitLog(item.habit.id)"
          />
        </ul>

        <template v-if="notDue.length > 0">
          <h3 class="mt-4 text-sm text-muted">
            {{ t('today.notDue') }}
          </h3>
          <ul class="divide-y divide-default">
            <HabitRow
              v-for="item in notDue"
              :key="item.habit.id"
              :item="item"
              :hard="hard"
              :marked="marked === item.habit.id"
              @log="store.logHabit(item.habit.id, $event)"
              @clear="store.clearHabitLog(item.habit.id)"
            />
          </ul>
        </template>

        <UButton
          v-if="day.habits.length > 0"
          to="/habits"
          :label="t('today.allHabits')"
          color="neutral"
          variant="link"
          size="sm"
          class="mt-2 -ml-2.5"
        />

        <div
          v-if="day.habits.length === 0"
          class="mt-3"
        >
          <p class="text-sm text-muted">
            {{ t('today.noHabits') }}
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <UButton
              to="/habits/library"
              :label="t('habits.fromLibrary')"
              icon="i-lucide-library"
            />
            <UButton
              to="/habits/new"
              :label="t('habits.own')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
            />
          </div>
        </div>
      </UCard>

      <AimsTodayCard />

      <NightTodayCard :date="day.date" />

      <StepsTodayCard :date="day.date" />

      <TimeTodayCard :date="day.date" />

      <PlanTodayCard :hard="hard" />

      <TrainingTodayCard />

      <NutritionTodayCard />

      <LevelCard
        :progress="day.progress"
        link
      />
    </template>

    <UAlert
      v-else-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
    />
    <template v-else>
      <USkeleton class="h-28 rounded-lg" />
      <USkeleton class="h-48 rounded-lg" />
      <USkeleton class="h-64 rounded-lg" />
    </template>
  </div>
</template>
