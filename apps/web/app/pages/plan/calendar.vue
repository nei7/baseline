<script setup lang="ts">
import { type LocalDate, newId, planBetween } from '@baseline/shared'
import type { DayMarks } from '~/components/MonthGrid.vue'

/**
 * A month of the plan. The grid shows which days have something; the day chosen is listed under
 * it with everything on it: tasks and events, and what training and the questionnaires put there.
 */
const { t, d } = useI18n()
const store = usePlannerStore()
const today = useTodayStore()
const outbox = useOutbox()
const dialogs = usePlanDialogs()

useHead({ title: () => `${t('plan.calendar.title')} · ${t('app.name')}` })

const now = computed(() => today.currentDate())
const selected = ref<LocalDate>(today.currentDate())
/** The first day of the month on the screen. */
const month = ref<LocalDate>(`${today.currentDate().slice(0, 7)}-01`)

const weeks = computed(() => monthGrid(month.value))
const from = computed(() => weeks.value[0]![0]!)
const to = computed(() => weeks.value.at(-1)![6]!)

onMounted(() => {
  outbox.listen()
  void store.load()
})

// The days on the screen may reach past what the device keeps: ask for them, and for what else is on them.
watch([from, to], ([first, last]) => void store.loadDays(first, last), { immediate: true })

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load().then(() => store.loadDays(from.value, to.value))
})

const monthLabel = computed(() => d(new Date(`${month.value}T12:00:00Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' }))
const dayLabel = computed(() => d(new Date(`${selected.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }))

const plan = computed(() => planBetween(store.known, from.value, to.value))

const marks = computed(() => {
  const days = new Map<LocalDate, DayMarks>()
  const at = (date: LocalDate) => {
    let day = days.get(date)
    if (!day) days.set(date, (day = { plan: 0, workout: false, questionnaire: false }))
    return day
  }
  for (const [date, occurrences] of plan.value) at(date).plan = occurrences.length
  for (const workout of store.layers.workouts) at(workout.date).workout = true
  for (const questionnaire of store.layers.questionnaires) at(questionnaire.date).questionnaire = true
  return days
})

const dayItems = computed(() => plan.value.get(selected.value) ?? [])
const dayWorkouts = computed(() => store.layers.workouts.filter(workout => workout.date === selected.value))
const dayQuestionnaires = computed(() => store.layers.questionnaires.filter(questionnaire => questionnaire.date === selected.value))
const nothing = computed(() => dayItems.value.length === 0 && dayWorkouts.value.length === 0 && dayQuestionnaires.value.length === 0)

function show(date: LocalDate) {
  selected.value = date
  // A day of the month before or after, shown at the edge of the grid, turns the page.
  if (date.slice(0, 7) !== month.value.slice(0, 7)) month.value = `${date.slice(0, 7)}-01`
}

function turn(by: number) {
  month.value = shiftMonth(month.value, by)
  // Keep a day chosen: today when its month comes up, the first of the month otherwise.
  selected.value = now.value.slice(0, 7) === month.value.slice(0, 7) ? now.value : month.value
}

const quick = ref('')

function addQuick() {
  const title = quick.value.trim()
  if (title === '') return
  quick.value = ''
  void store.save(newId(), { ...newPlanInput('task', selected.value), title })
}
</script>

<template>
  <div>
    <UButton
      to="/plan"
      :label="t('plan.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <header class="mb-4 flex items-center justify-between gap-2">
      <h1 class="text-2xl font-semibold tracking-tight text-highlighted first-letter:uppercase">
        {{ monthLabel }}
      </h1>
      <div class="flex shrink-0 items-center gap-1">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          :aria-label="t('plan.calendar.previous')"
          @click="turn(-1)"
        />
        <UButton
          v-if="selected !== now"
          :label="t('plan.calendar.today')"
          color="neutral"
          variant="outline"
          size="sm"
          @click="show(now)"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          :aria-label="t('plan.calendar.next')"
          @click="turn(1)"
        />
      </div>
    </header>

    <div class="grid gap-5">
      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />

      <UCard>
        <MonthGrid
          :month="month"
          :selected="selected"
          :today="now"
          :marks="marks"
          @select="show"
        />
      </UCard>

      <UCard
        as="section"
        :aria-label="dayLabel"
      >
        <h2 class="font-medium text-highlighted first-letter:uppercase">
          {{ dayLabel }}
        </h2>

        <ul
          v-if="!nothing"
          class="mt-2 divide-y divide-default"
        >
          <PlanItemRow
            v-for="occurrence in dayItems"
            :key="occurrence.item.id"
            :item="occurrence.item"
            :date="occurrence.date"
          />
          <!-- What other parts of the app put on the day. Each is changed where it lives. -->
          <li
            v-for="workout in dayWorkouts"
            :key="`workout-${workout.workoutId ?? workout.name}`"
          >
            <NuxtLink
              :to="workout.workoutId ? `/training/workout/${workout.workoutId}` : '/training'"
              class="flex items-center gap-3 py-2.5 focus-visible:outline-3 focus-visible:outline-primary/40"
            >
              <span class="flex size-11 shrink-0 items-center justify-center text-muted">
                <UIcon
                  :name="workout.done ? 'i-lucide-check' : 'i-lucide-dumbbell'"
                  class="size-5"
                />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">{{ workout.name }}</span>
                <span class="block text-sm text-muted">{{ workout.done ? t('plan.calendar.workoutDone') : t('plan.calendar.workoutPlanned') }}</span>
              </span>
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
          <li
            v-for="questionnaire in dayQuestionnaires"
            :key="`questionnaire-${questionnaire.questionnaire}`"
          >
            <NuxtLink
              :to="`/mind/questionnaires/${questionnaire.questionnaire}`"
              class="flex items-center gap-3 py-2.5 focus-visible:outline-3 focus-visible:outline-primary/40"
            >
              <span class="flex size-11 shrink-0 items-center justify-center text-muted">
                <UIcon
                  name="i-lucide-clipboard-list"
                  class="size-5"
                />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">{{ t(`questionnaires.names.${questionnaire.questionnaire}`) }}</span>
                <span class="block text-sm text-muted">{{ t('plan.calendar.questionnaireDue') }}</span>
              </span>
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
        <p
          v-else
          class="mt-2 text-sm text-muted"
        >
          {{ t('plan.empty.day') }}
        </p>

        <form
          class="mt-3 flex gap-2"
          @submit.prevent="addQuick"
        >
          <UInput
            v-model="quick"
            :placeholder="t('plan.quick.day')"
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
            @click="dialogs.create('task', selected, quick.trim()); quick = ''"
          />
        </form>
      </UCard>
    </div>
  </div>
</template>
