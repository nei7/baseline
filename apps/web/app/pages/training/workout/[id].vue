<script setup lang="ts">
import { type Exercise, type Workout, type WorkoutExercise, type WorkoutRecord, type WorkoutSet, newId } from '@baseline/shared'
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * A workout: in progress, where sets are ticked off one by one, or finished, where it can still
 * be corrected. Every change is kept on the device and sent when there is a connection.
 */
const { t, d } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useTrainingStore()
const outbox = useOutbox()
const timer = useRestTimer()
const setTimer = useSetTimer()
const api = useApi()

const id = computed(() => String(route.params.id))
const workout = ref<Workout | null>(null)
const errorKey = ref<string | null>(null)

useHead({ title: () => `${workout.value?.name ?? t('training.title')} · ${t('app.name')}` })

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

const inProgress = computed(() => workout.value !== null && workout.value.finishedAt === null)
const totals = computed(() => (workout.value ? workoutTotals(workout.value, store.exerciseById) : null))

// The screen stays on during a workout: nobody wants to unlock the phone between sets.
const wakeLock = useWakeLock()
watch(
  inProgress,
  (running) => {
    if (!wakeLock.isSupported.value) return
    if (running) void wakeLock.request('screen').catch(() => undefined)
    else void wakeLock.release().catch(() => undefined)
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  if (wakeLock.isSupported.value) void wakeLock.release().catch(() => undefined)
})

const now = useTimestamp({ interval: 1000 })
const elapsed = computed(() => (workout.value ? formatClock((now.value - Date.parse(workout.value.startedAt)) / 1000) : ''))

const dateLabel = computed(() => (workout.value ? d(new Date(`${workout.value.date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : ''))

onMounted(async () => {
  outbox.listen()
  if (!store.pack || store.exercises.length === 0) await store.load()
  try {
    workout.value = clone(await store.fetchWorkout(id.value))
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

/** Applies a change, raises the revision, and hands the workout over to be kept and sent. */
function change(mutate: (draft: Workout) => void): Promise<boolean> {
  if (!workout.value) return Promise.resolve(false)
  const draft = clone(workout.value)
  mutate(draft)
  draft.rev++
  draft.updatedAt = new Date().toISOString()
  workout.value = draft
  return store.commit(clone(draft))
}

function updateEntry(index: number, entry: WorkoutExercise) {
  void change((draft) => {
    draft.exercises[index] = entry
  })
}

// The note is taken when the field is left, like the numbers.
const note = ref('')
watch(
  () => workout.value?.note,
  (value) => {
    note.value = value ?? ''
  }
)

function saveNote() {
  const next = note.value.trim() || null
  if (workout.value && next !== workout.value.note) {
    void change((draft) => {
      draft.note = next
    })
  }
}

// A set can be written down outside this screen, by its clock: the newer workout is the right one.
watch(
  () => store.active,
  (active) => {
    if (active && workout.value?.id === active.id && active.rev > workout.value.rev) workout.value = clone(active)
  }
)

const restAfter = (entry: WorkoutExercise) => entry.prescription?.restSec ?? DEFAULT_REST_SEC

function onSetDone(entry: WorkoutExercise) {
  if (!inProgress.value) return
  // Ticked off by hand while its clock was running: the person knows better.
  if (entry.sets.some(set => set.id === setTimer.clock.value?.setId && set.completedAt !== null)) setTimer.drop()
  timer.start(restAfter(entry))
}

function onTime(name: string, set: WorkoutSet, targetSec: number | null) {
  const workoutId = id.value
  timer.stop()
  setTimer.start({
    setId: set.id,
    name,
    targetSec,
    onDone: (seconds, endedAt) => {
      const entry = store.finishTimedSet(workoutId, set.id, seconds, endedAt)
      if (entry) timer.start(restAfter(entry), endedAt.getTime())
    }
  })
}

// ---- adding and swapping exercises ------------------------------------------------------------

const picking = ref(false)
/** The position being swapped, or null when the picker adds a new exercise. */
const swapping = ref<number | null>(null)

function pickNew() {
  swapping.value = null
  picking.value = true
}

function pickSwap(index: number) {
  swapping.value = index
  picking.value = true
}

function onPicked(exercise: Exercise) {
  const at = swapping.value
  void change((draft) => {
    const existing = at === null ? undefined : draft.exercises[at]
    if (existing) {
      // What was already done stays done; what was only planned starts clean for the new exercise.
      existing.exerciseId = exercise.id
      existing.sets = existing.sets.map(set => (set.completedAt ? set : { ...set, weightKg: null, reps: null, rir: null, durationSec: null }))
    } else {
      draft.exercises.push({ id: newId(), exerciseId: exercise.id, supersetGroup: null, note: null, prescription: null, sets: [newWorkoutSet(newId)] })
    }
  })
}

function removeEntry(index: number) {
  void change((draft) => {
    draft.exercises.splice(index, 1)
  })
}

// ---- how an exercise is done ------------------------------------------------------------------

const previewing = ref(false)
const previewed = ref<Exercise | null>(null)

function preview(exercise: Exercise) {
  previewed.value = exercise
  previewing.value = true
}

// ---- finishing --------------------------------------------------------------------------------

const confirmingFinish = ref(false)
const finishing = ref(false)
const summary = ref<{ records: WorkoutRecord[], xp: number | null, sets: number, volumeKg: number, minutes: number | null } | null>(null)

const undone = computed(() => workout.value?.exercises.reduce((count, entry) => count + entry.sets.filter(set => set.completedAt === null).length, 0) ?? 0)
const doneSets = computed(() => workout.value?.exercises.reduce((count, entry) => count + entry.sets.filter(set => set.completedAt !== null).length, 0) ?? 0)

async function totalXp(): Promise<number | null> {
  try {
    return (await unwrap(api.GET('/api/v1/progress'))).overall.xp
  } catch {
    return null
  }
}

function askFinish() {
  if (undone.value > 0 || doneSets.value === 0) confirmingFinish.value = true
  else void finish()
}

async function finish() {
  if (!workout.value) return
  confirmingFinish.value = false
  finishing.value = true
  timer.stop()
  setTimer.drop()
  try {
    const before = await totalXp()
    const done = finishedWorkout(workout.value, new Date())
    // Told from what the device knows, so the answer is there with or without a connection.
    const records = recordsOfWorkout(done, store.pack, store.exerciseById)
    const sent = await change((draft) => {
      draft.finishedAt = done.finishedAt
      draft.exercises = done.exercises
    })
    const after = sent && before !== null ? await totalXp() : null
    summary.value = { records, xp: after !== null && before !== null && after > before ? after - before : null, ...workoutTotals(done, store.exerciseById) }
    if (sent) void store.load()
  } finally {
    finishing.value = false
  }
}

function reopen() {
  void change((draft) => {
    draft.finishedAt = null
  })
}

async function closeSummary() {
  summary.value = null
  await navigateTo('/training')
}

// ---- removing ---------------------------------------------------------------------------------

const confirmingRemove = ref(false)

async function remove() {
  confirmingRemove.value = false
  timer.stop()
  setTimer.drop()
  await store.remove(id.value)
  await navigateTo('/training', { replace: true })
}

const menu = computed<DropdownMenuItem[][]>(() => [
  ...(inProgress.value ? [] : [[{ label: t('training.workout.reopen'), icon: 'i-lucide-rotate-cw', onSelect: reopen }]]),
  [{ label: t('training.workout.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => (confirmingRemove.value = true) }]
])

const recordText = (record: WorkoutRecord) =>
  t(`training.records.${record.kind}`, { value: formatDecimal(record.value, 1), previous: formatDecimal(record.previous, 1) })
</script>

<template>
  <div>
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('training.backToTraining'), color: 'neutral', variant: 'outline', to: '/training' }]"
    />
    <template v-else-if="workout">
      <header class="mb-5 flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-sm text-muted first-letter:uppercase">
            {{ dateLabel }}
          </p>
          <h1 class="mt-1 truncate text-2xl font-semibold tracking-tight text-highlighted">
            {{ workout.name }}
          </h1>
          <p
            v-if="inProgress"
            class="mt-1 text-sm text-muted tabular-nums"
            role="timer"
            :aria-label="t('training.workout.elapsed')"
          >
            {{ elapsed }}
          </p>
          <p
            v-else-if="totals"
            class="mt-1 text-sm text-muted"
          >
            {{ t('training.workout.finishedLine', { minutes: totals.minutes ?? 0, sets: totals.sets, volume: formatDecimal(totals.volumeKg, 0) }) }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <UButton
            v-if="inProgress"
            :label="t('training.workout.finish')"
            icon="i-lucide-flag"
            :loading="finishing"
            @click="askFinish"
          />
          <UDropdownMenu :items="menu">
            <UButton
              icon="i-lucide-ellipsis-vertical"
              color="neutral"
              variant="ghost"
              :aria-label="t('training.workout.menu')"
            />
          </UDropdownMenu>
        </div>
      </header>

      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
        class="mb-4"
      />

      <div class="grid gap-4">
        <WorkoutHeartCard
          v-if="!inProgress"
          :workout="workout"
        />
        <WorkoutExerciseCard
          v-for="(entry, index) in workout.exercises"
          :key="entry.id"
          :entry="entry"
          :exercise="store.exerciseById.get(entry.exerciseId)"
          :history="store.historyById.get(entry.exerciseId)"
          :date="workout.date"
          :going="inProgress"
          :timed-set-id="setTimer.clock.value?.setId ?? null"
          @update="updateEntry(index, $event)"
          @done="onSetDone"
          @time="(set, targetSec) => onTime(exerciseName(store.exerciseById.get(entry.exerciseId)), set, targetSec)"
          @stop-time="setTimer.stop()"
          @swap="pickSwap(index)"
          @remove="removeEntry(index)"
          @preview="preview"
        />

        <UCard v-if="workout.exercises.length === 0">
          <p class="text-sm text-muted">
            {{ t('training.workout.empty') }}
          </p>
        </UCard>

        <UButton
          :label="t('training.workout.addExercise')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          class="justify-self-start"
          @click="pickNew"
        />

        <UCard>
          <div class="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <UFormField
              :label="t('training.workout.bodyweight')"
              :help="t('training.workout.bodyweightHelp')"
            >
              <NumberField
                :model-value="workout.bodyweightKg"
                :min="20"
                :max="400"
                :label="t('training.workout.bodyweight')"
                @update:model-value="change((draft) => { draft.bodyweightKg = $event })"
              />
            </UFormField>
            <UFormField :label="t('training.workout.note')">
              <UTextarea
                v-model="note"
                :rows="2"
                autoresize
                maxlength="1000"
                class="w-full"
                @blur="saveNote"
              />
            </UFormField>
          </div>
        </UCard>
      </div>

      <!-- Room for the rest timer, so it never covers the last field. -->
      <div
        v-if="inProgress"
        class="h-24"
        aria-hidden="true"
      />
      <RestTimerBar v-if="inProgress" />

      <ExercisePicker
        v-model:open="picking"
        @select="onPicked"
      />

      <ExercisePreview
        v-if="previewed"
        v-model:open="previewing"
        :exercise="previewed"
      />

      <UModal
        v-model:open="confirmingFinish"
        :title="t('training.workout.finishTitle')"
        :description="doneSets === 0 ? t('training.workout.finishEmpty') : t('training.workout.finishUndone', { n: undone }, undone)"
      >
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton
              :label="t('training.workout.keepGoing')"
              color="neutral"
              variant="ghost"
              @click="confirmingFinish = false"
            />
            <UButton
              :label="t('training.workout.finishNow')"
              @click="finish"
            />
          </div>
        </template>
      </UModal>

      <UModal
        v-model:open="confirmingRemove"
        :title="t('training.workout.removeTitle')"
        :description="t('training.workout.removeBody')"
      >
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="confirmingRemove = false"
            />
            <UButton
              :label="t('training.workout.remove')"
              color="error"
              @click="remove"
            />
          </div>
        </template>
      </UModal>

      <UModal
        :open="summary !== null"
        :title="t('training.summary.title')"
        :description="t('training.summary.lead')"
        :dismissible="false"
        :close="false"
      >
        <template #body>
          <div
            v-if="summary"
            class="grid gap-5"
          >
            <dl class="grid grid-cols-3 gap-3 text-center">
              <div>
                <dt class="text-sm text-muted">
                  {{ t('training.summary.time') }}
                </dt>
                <dd class="mt-1 text-2xl font-semibold text-highlighted tabular-nums">
                  {{ summary.minutes ?? 0 }} <span class="text-sm font-normal text-muted">{{ t('training.summary.minutes') }}</span>
                </dd>
              </div>
              <div>
                <dt class="text-sm text-muted">
                  {{ t('training.summary.sets') }}
                </dt>
                <dd class="mt-1 text-2xl font-semibold text-highlighted tabular-nums">
                  {{ summary.sets }}
                </dd>
              </div>
              <div>
                <dt class="text-sm text-muted">
                  {{ t('training.summary.volume') }}
                </dt>
                <dd class="mt-1 text-2xl font-semibold text-highlighted tabular-nums">
                  {{ formatDecimal(summary.volumeKg, 0) }} <span class="text-sm font-normal text-muted">kg</span>
                </dd>
              </div>
            </dl>

            <div v-if="summary.records.length > 0">
              <h3 class="flex items-center gap-2 font-medium text-highlighted">
                <UIcon
                  name="i-lucide-trophy"
                  class="size-5 text-primary"
                />
                {{ t('training.summary.records', summary.records.length) }}
              </h3>
              <ul class="mt-2 grid gap-1.5 text-sm">
                <li
                  v-for="record in summary.records"
                  :key="`${record.exerciseId}:${record.kind}`"
                >
                  <span class="font-medium text-highlighted">{{ exerciseName(store.exerciseById.get(record.exerciseId)) }}</span>
                  <span class="text-muted"> · {{ recordText(record) }}</span>
                </li>
              </ul>
            </div>

            <p
              v-if="summary.xp"
              class="flex items-center gap-2 text-sm text-default"
            >
              <UIcon
                name="i-lucide-sparkles"
                class="size-5 text-primary"
              />
              {{ t('training.summary.xp', { xp: summary.xp }) }}
            </p>
            <p
              v-if="outbox.pending.value > 0"
              class="text-sm text-muted"
            >
              {{ t('training.summary.waiting') }}
            </p>
          </div>
        </template>
        <template #footer>
          <div class="flex w-full justify-end">
            <UButton
              :label="t('training.summary.done')"
              @click="closeSummary"
            />
          </div>
        </template>
      </UModal>
    </template>
    <template v-else>
      <USkeleton class="h-16 rounded-lg" />
      <USkeleton class="mt-4 h-56 rounded-lg" />
      <USkeleton class="mt-4 h-56 rounded-lg" />
    </template>
  </div>
</template>
