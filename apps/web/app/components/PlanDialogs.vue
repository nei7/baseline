<script setup lang="ts">
import { ENERGY_LEVELS, PLANNER_KINDS, PRIORITIES, type PlannerItemInput, REPEAT_UNITS, type RepeatUnit, addDays, findHabitTemplate, isoWeekday, newId } from '@baseline/shared'

/**
 * The two windows of the plan, once for the whole app: the form of a task or an event, and the
 * question "how was it" after an activity. Opened through usePlanDialogs from any list.
 */
const { t } = useI18n()
const store = usePlannerStore()
const today = useTodayStore()
const { editing, rating } = usePlanDialogs()
const phone = useMediaQuery('(max-width: 639px)')
const priorityId = useId()
const energyId = useId()

// ---- the form ---------------------------------------------------------------------------------

const state = ref<PlannerItemInput>(newPlanInput('task', null))
const problem = ref<string | null>(null)

watch(editing, (value) => {
  if (!value) return
  const { input } = value
  // A copy: nothing changes on the lists until the form is saved.
  state.value = { ...input, repeat: input.repeat ? { ...input.repeat, weekdays: [...input.repeat.weekdays] } : null, activity: input.activity ? { ...input.activity } : null }
  problem.value = null
})

// What was missing is said once; it goes away as soon as the form is touched again.
watch(state, () => {
  problem.value = null
}, { deep: true })

const formOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open) editing.value = null
  }
})

const isTask = computed(() => state.value.kind === 'task')
const isNew = computed(() => editing.value?.id === null)

// The fields of a day and an hour give an empty text for "none".
const dateText = computed({
  get: () => state.value.date ?? '',
  set: (text: string) => {
    state.value.date = text === '' ? null : text
  }
})
const timeText = computed({
  get: () => state.value.time ?? '',
  set: (text: string) => {
    state.value.time = text === '' ? null : text.slice(0, 5)
  }
})
const untilText = computed({
  get: () => state.value.repeat?.until ?? '',
  set: (text: string) => {
    if (state.value.repeat) state.value.repeat.until = text === '' ? null : text
  }
})

/** 0 stands for "not said": a select has no empty value. */
const duration = computed({
  get: () => state.value.durationMin ?? 0,
  set: (minutes: number) => {
    state.value.durationMin = minutes === 0 ? null : minutes
  }
})
const durationItems = computed(() => {
  const own = state.value.durationMin
  const minutes = own !== null && !DURATIONS.some(known => known === own) ? [...DURATIONS, own].sort((a, b) => a - b) : [...DURATIONS]
  return [{ label: t('plan.form.noDuration'), value: 0 }, ...minutes.map(value => ({ label: formatMinutes(value), value }))]
})

type RepeatChoice = RepeatUnit | 'none'
const repeatUnit = computed<RepeatChoice>({
  get: () => state.value.repeat?.every ?? 'none',
  set: (unit) => {
    const { repeat, date } = state.value
    if (unit === 'none') state.value.repeat = null
    else state.value.repeat = { every: unit, interval: repeat?.interval ?? 1, weekdays: unit === 'week' && date ? [isoWeekday(date)] : [], until: repeat?.until ?? null }
  }
})
const repeatItems = computed(() => (['none', ...REPEAT_UNITS] as const).map(value => ({ label: t(`plan.form.repeatUnit.${value}`), value })))
const interval = computed<number | null>({
  get: () => state.value.repeat?.interval ?? 1,
  set: (value) => {
    if (state.value.repeat) state.value.repeat.interval = value ?? 1
  }
})
const weekdays = [1, 2, 3, 4, 5, 6, 7]

function toggleWeekday(day: number) {
  const repeat = state.value.repeat
  if (!repeat) return
  repeat.weekdays = repeat.weekdays.includes(day) ? repeat.weekdays.filter(other => other !== day) : [...repeat.weekdays, day].sort((a, b) => a - b)
}

const isActivity = computed({
  get: () => state.value.activity !== null,
  set: (on: boolean) => {
    state.value.activity = on ? { expectPleasure: 5, expectMastery: 5, gotPleasure: null, gotMastery: null } : null
  }
})
const expectPleasure = computed({
  get: () => state.value.activity?.expectPleasure ?? 5,
  set: (value: number) => {
    if (state.value.activity) state.value.activity.expectPleasure = value
  }
})
const expectMastery = computed({
  get: () => state.value.activity?.expectMastery ?? 5,
  set: (value: number) => {
    if (state.value.activity) state.value.activity.expectMastery = value
  }
})

/** Where planning activities comes from, in the words and with the sources of the habit library. */
const background = findHabitTemplate('planned-activity')

function submit() {
  const current = editing.value
  if (!current) return
  const input: PlannerItemInput = { ...state.value, title: state.value.title.trim() }
  if (input.title === '') {
    problem.value = t('plan.form.titleRequired')
    return
  }
  if (input.kind === 'event') {
    if (input.date === null) {
      problem.value = t('plan.form.eventNeedsDay')
      return
    }
    // An event is not ticked off, rated or weighed against other things.
    Object.assign(input, { doneDate: null, activity: null, priority: 'normal', energy: null })
  }
  // An hour and a rule belong to a day.
  if (input.date === null) Object.assign(input, { time: null, repeat: null })
  if (input.repeat) {
    if (input.repeat.until !== null && input.date !== null && input.repeat.until < input.date) {
      problem.value = t('plan.form.untilBeforeStart')
      return
    }
    const onWeekdays = input.repeat.every === 'week'
    input.repeat = { ...input.repeat, weekdays: !onWeekdays ? [] : input.repeat.weekdays.length > 0 || input.date === null ? input.repeat.weekdays : [isoWeekday(input.date)] }
  }
  editing.value = null
  void store.save(current.id ?? newId(), input)
}

function remove() {
  const id = editing.value?.id
  editing.value = null
  if (id) void store.remove(id)
}

// ---- how an activity was ----------------------------------------------------------------------

const got = reactive({ pleasure: 5, mastery: 5 })

watch(rating, (item) => {
  if (!item) return
  got.pleasure = item.activity?.gotPleasure ?? item.activity?.expectPleasure ?? 5
  got.mastery = item.activity?.gotMastery ?? item.activity?.expectMastery ?? 5
})

const ratingOpen = computed({
  get: () => rating.value !== null,
  set: (open) => {
    if (!open) rating.value = null
  }
})

function saveRating() {
  const asked = rating.value
  rating.value = null
  // The task as it is now: ticked off a moment ago.
  const item = asked ? (store.known.find(other => other.id === asked.id) ?? asked) : null
  if (!item) return
  const expected = item.activity ?? { expectPleasure: null, expectMastery: null }
  void store.save(item.id, { ...planInput(item), activity: { expectPleasure: expected.expectPleasure, expectMastery: expected.expectMastery, gotPleasure: got.pleasure, gotMastery: got.mastery } })
}
</script>

<template>
  <div>
    <UModal
      v-model:open="formOpen"
      :title="isNew ? t(`plan.form.newTitle.${state.kind}`) : t(`plan.form.editTitle.${state.kind}`)"
      :description="t('plan.form.lead')"
      :fullscreen="phone"
    >
      <template #body>
        <form
          class="grid gap-5"
          novalidate
          @submit.prevent="submit"
        >
          <div
            role="radiogroup"
            :aria-label="t('plan.form.kind')"
            class="grid grid-cols-2 gap-2"
          >
            <button
              v-for="kind in PLANNER_KINDS"
              :key="kind"
              type="button"
              role="radio"
              :aria-checked="state.kind === kind"
              class="flex min-h-11 items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
              :class="state.kind === kind ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
              @click="state.kind = kind"
            >
              {{ t(`plan.kind.${kind}`) }}
            </button>
          </div>

          <UFormField
            :label="t('plan.form.title')"
            required
          >
            <UInput
              v-model="state.title"
              maxlength="200"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField
              :label="t('plan.form.date')"
              :hint="isTask ? t('common.optional') : undefined"
            >
              <UInput
                v-model="dateText"
                type="date"
                class="w-full"
              />
            </UFormField>
            <UFormField
              :label="t('plan.form.time')"
              :hint="t('common.optional')"
            >
              <UInput
                v-model="timeText"
                type="time"
                :disabled="state.date === null"
                class="w-full"
              />
            </UFormField>
          </div>
          <div class="-mt-2 flex flex-wrap gap-2">
            <UButton
              :label="t('plan.form.today')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="state.date = today.currentDate()"
            />
            <UButton
              :label="t('plan.form.tomorrow')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="state.date = addDays(today.currentDate(), 1)"
            />
            <UButton
              v-if="isTask"
              :label="t('plan.form.noDay')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="state.date = null"
            />
          </div>

          <UFormField :label="t('plan.form.duration')">
            <USelect
              v-model="duration"
              :items="durationItems"
              class="w-full"
            />
          </UFormField>

          <template v-if="isTask">
            <div>
              <p
                :id="priorityId"
                class="text-sm font-medium text-highlighted"
              >
                {{ t('plan.form.priority') }}
              </p>
              <div
                role="radiogroup"
                :aria-labelledby="priorityId"
                class="mt-2 grid grid-cols-3 gap-2"
              >
                <button
                  v-for="priority in PRIORITIES"
                  :key="priority"
                  type="button"
                  role="radio"
                  :aria-checked="state.priority === priority"
                  class="flex min-h-11 items-center justify-center rounded-md border px-2 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
                  :class="state.priority === priority ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="state.priority = priority"
                >
                  {{ t(`plan.form.priorityOption.${priority}`) }}
                </button>
              </div>
            </div>

            <div>
              <p
                :id="energyId"
                class="text-sm font-medium text-highlighted"
              >
                {{ t('plan.form.energy') }}
              </p>
              <div
                role="radiogroup"
                :aria-labelledby="energyId"
                class="mt-2 grid grid-cols-3 gap-2"
              >
                <button
                  v-for="energy in ENERGY_LEVELS"
                  :key="energy"
                  type="button"
                  role="radio"
                  :aria-checked="state.energy === energy"
                  class="flex min-h-11 items-center justify-center rounded-md border px-2 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
                  :class="state.energy === energy ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="state.energy = state.energy === energy ? null : energy"
                >
                  {{ t(`plan.form.energyOption.${energy}`) }}
                </button>
              </div>
              <p class="mt-1.5 text-sm text-muted">
                {{ t('plan.form.energyHelp') }}
              </p>
            </div>
          </template>

          <div class="grid gap-3">
            <UFormField
              :label="t('plan.form.repeat')"
              :help="state.date === null ? t('plan.form.repeatNeedsDay') : isTask && state.repeat ? t('plan.form.repeatTaskHelp') : undefined"
            >
              <USelect
                v-model="repeatUnit"
                :items="repeatItems"
                :disabled="state.date === null"
                class="w-full"
              />
            </UFormField>
            <template v-if="state.repeat && state.date !== null">
              <div class="grid grid-cols-2 gap-3">
                <UFormField :label="t(`plan.form.every.${state.repeat.every}`)">
                  <NumberField
                    v-model="interval"
                    integer
                    :min="1"
                    :max="30"
                    :label="t(`plan.form.every.${state.repeat.every}`)"
                  />
                </UFormField>
                <UFormField
                  :label="t('plan.form.until')"
                  :hint="t('common.optional')"
                >
                  <UInput
                    v-model="untilText"
                    type="date"
                    class="w-full"
                  />
                </UFormField>
              </div>
              <div
                v-if="state.repeat.every === 'week'"
                role="group"
                :aria-label="t('plan.form.weekdays')"
                class="grid grid-cols-7 gap-1"
              >
                <button
                  v-for="day in weekdays"
                  :key="day"
                  type="button"
                  :aria-pressed="state.repeat.weekdays.includes(day)"
                  :aria-label="weekdayLong(day)"
                  class="flex min-h-11 items-center justify-center rounded-md border text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
                  :class="state.repeat.weekdays.includes(day) ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="toggleWeekday(day)"
                >
                  {{ weekdayShort(day) }}
                </button>
              </div>
            </template>
          </div>

          <div
            v-if="isTask"
            class="grid gap-4 rounded-lg border border-default p-4"
          >
            <USwitch
              v-model="isActivity"
              :label="t('plan.activity.switch')"
              :description="t('plan.activity.switchHelp')"
            />
            <template v-if="isActivity">
              <RatingSlider
                v-model="expectPleasure"
                :label="t('plan.activity.expectPleasure')"
                :low="t('plan.activity.none')"
                :high="t('plan.activity.lots')"
              />
              <RatingSlider
                v-model="expectMastery"
                :label="t('plan.activity.expectMastery')"
                :low="t('plan.activity.none')"
                :high="t('plan.activity.lots')"
              />
            </template>
            <details
              v-if="background"
              class="text-sm text-muted"
            >
              <summary class="cursor-pointer text-default">
                {{ t('plan.activity.whyTitle') }}
              </summary>
              <div class="mt-2 grid gap-2">
                <p>{{ background.why.pl }}</p>
                <p>{{ background.caveat.pl }}</p>
                <p>{{ t('plan.activity.ownRecord') }}</p>
                <ul class="grid gap-1">
                  <li
                    v-for="source in background.sources"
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
          </div>

          <UFormField
            :label="t('plan.form.notes')"
            :hint="t('common.optional')"
          >
            <UTextarea
              v-model="state.notes"
              :rows="2"
              autoresize
              maxlength="2000"
              class="w-full"
            />
          </UFormField>

          <UAlert
            v-if="problem"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />

          <div class="flex flex-wrap justify-between gap-2">
            <UButton
              v-if="!isNew"
              :label="t('plan.form.remove')"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              @click="remove"
            />
            <span v-else />
            <UButton
              type="submit"
              :label="isNew ? t('plan.form.add') : t('common.save')"
            />
          </div>
        </form>
      </template>
    </UModal>

    <UModal
      v-model:open="ratingOpen"
      :title="t('plan.activity.howWasIt')"
      :description="rating?.title ?? ''"
    >
      <template #body>
        <form
          class="grid gap-5"
          novalidate
          @submit.prevent="saveRating"
        >
          <RatingSlider
            v-model="got.pleasure"
            :label="t('plan.activity.gotPleasure')"
            :low="t('plan.activity.none')"
            :high="t('plan.activity.lots')"
          />
          <RatingSlider
            v-model="got.mastery"
            :label="t('plan.activity.gotMastery')"
            :low="t('plan.activity.none')"
            :high="t('plan.activity.lots')"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('plan.activity.skip')"
              color="neutral"
              variant="ghost"
              @click="rating = null"
            />
            <UButton
              type="submit"
              :label="t('common.save')"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
