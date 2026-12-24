import { type Exercise, type ExerciseInput, type ProgramDay, type ProgramInput, type TrainingPack, type Workout, type WorkoutExercise, isoWeekday, newId, nextPlanDay } from '@baseline/shared'
import { deleteCached, localDb, readCached, writeCached } from '~/offline/db'

const PACK_KEY = 'training:pack'
const EXERCISES_KEY = 'training:exercises'
const ACTIVE_KEY = 'training:active'

/**
 * Training on this device: the exercises, the plans with what was done last time, and the
 * workout in progress.
 *
 * A gym is where the connection is worst, so the workout in progress lives here first. Every
 * change is kept on the device and sent through the outbox as the whole workout with a revision
 * number; the server keeps the highest revision it has seen. What the server says replaces what
 * is here only when everything was sent and nothing changed in the meantime.
 */
export const useTrainingStore = defineStore('training', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  const exercises = ref<Exercise[]>([])
  const pack = ref<TrainingPack | null>(null)
  /** The workout in progress on this device. */
  const active = ref<Workout | null>(null)
  const loading = ref(false)
  const errorKey = ref<string | null>(null)
  /** Counts changes that could not be stored at all; screens tell the person each time it grows. */
  const failed = ref(0)

  /** Grows with every change made here, so an answer of the server that is older can be told. */
  let changes = 0
  let exercisesAreFresh = false
  let restored = false

  const exerciseById = computed(() => new Map(exercises.value.map(exercise => [exercise.id, exercise])))
  const historyById = computed(() => new Map((pack.value?.history ?? []).map(entry => [entry.exerciseId, entry])))
  const activeProgram = computed(() => pack.value?.programs.find(program => program.active) ?? null)
  /** The day of the active plan to offer now. */
  const nextDay = computed<ProgramDay | null>(() => {
    const program = activeProgram.value
    return program ? nextPlanDay(program.days, isoWeekday(today.currentDate()), pack.value?.lastProgramDayId ?? null) : null
  })

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  /** What this device kept from last time, for a start without a connection. */
  async function restore() {
    const local = db()
    if (restored || !local) return
    restored = true
    active.value ??= await readCached<Workout>(local, ACTIVE_KEY)
    pack.value ??= await readCached<TrainingPack>(local, PACK_KEY)
    if (exercises.value.length === 0) exercises.value = (await readCached<Exercise[]>(local, EXERCISES_KEY)) ?? []
  }

  async function keepActive() {
    const local = db()
    if (!local) return
    if (active.value) await writeCached(local, ACTIVE_KEY, active.value)
    else await deleteCached(local, ACTIVE_KEY)
  }

  async function keepPack() {
    const local = db()
    if (local && pack.value) await writeCached(local, PACK_KEY, pack.value)
  }

  /**
   * Loads what the server has; without a connection the screen works from what the device kept.
   * The list of exercises is large and changes rarely: it is fetched once, and only for screens
   * that name exercises.
   */
  async function load(withExercises = true) {
    await restore()
    loading.value = pack.value === null
    errorKey.value = null
    try {
      // Changes still waiting would be missing from the server's answer.
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const fresh = await unwrap(api.GET('/api/v1/training/pack', { params: { query: { date: today.currentDate() } } }))
      if (withExercises && !exercisesAreFresh) {
        exercises.value = (await unwrap(api.GET('/api/v1/exercises'))).items
        exercisesAreFresh = true
        const local = db()
        if (local) await writeCached(local, EXERCISES_KEY, exercises.value)
      }
      // Something changed here while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      pack.value = fresh
      await keepPack()
      // Everything was sent, so the server knows best which workout is in progress, unless this
      // device is ahead of it.
      const mine = active.value
      const theirs = fresh.activeWorkout
      if (!mine || !theirs || theirs.id !== mine.id || theirs.rev > mine.rev) {
        active.value = theirs
        await keepActive()
      }
    } catch (error) {
      if (pack.value === null) errorKey.value = problemMessageKey(error)
    } finally {
      loading.value = false
    }
  }

  /**
   * Keeps a changed workout and sends it. Resolves to whether the server has it now.
   * The caller hands over the workout with its revision already raised.
   */
  async function commit(workout: Workout): Promise<boolean> {
    changes++
    const wasActive = active.value?.id === workout.id
    if (workout.finishedAt === null) {
      active.value = workout
    } else {
      if (wasActive) active.value = null
      if (pack.value) pack.value = withFinishedWorkout(pack.value, workout, exerciseById.value)
    }
    try {
      // Into the outbox first: once it is there, closing the app cannot lose the change.
      const sent = outbox.change({ method: 'PUT', path: `/api/v1/workouts/${workout.id}`, key: `workout:${workout.id}`, body: workoutInput(workout) })
      await Promise.all([keepActive(), keepPack()])
      return await sent
    } catch (error) {
      console.error('[training] a change could not be stored', error)
      failed.value++
      return false
    }
  }

  /**
   * Writes down a set its clock has timed. The person may have left the workout for another screen
   * meanwhile, so it is done here and not there. null when the set is gone, or ticked off already.
   */
  function finishTimedSet(workoutId: string, setId: string, seconds: number, endedAt: Date): WorkoutExercise | null {
    const workout = active.value
    const entry = workout?.exercises.find(item => item.sets.some(set => set.id === setId && set.completedAt === null))
    if (!workout || workout.id !== workoutId || !entry) return null
    const done = { ...entry, sets: entry.sets.map(set => (set.id === setId ? { ...set, durationSec: seconds, completedAt: endedAt.toISOString() } : set)) }
    void commit({ ...workout, rev: workout.rev + 1, updatedAt: new Date().toISOString(), exercises: workout.exercises.map(item => (item.id === entry.id ? done : item)) })
    return done
  }

  /** Starts a workout from a day of the active plan, or an empty one. */
  async function start(day: ProgramDay | null, name: string): Promise<Workout> {
    const workout = newWorkout({
      id: newId(),
      date: today.currentDate(),
      now: new Date(),
      name,
      program: day ? activeProgram.value : null,
      day,
      bodyweightKg: pack.value?.bodyweightKg ?? null,
      makeId: newId
    })
    await commit(workout)
    return workout
  }

  async function remove(id: string): Promise<void> {
    changes++
    if (active.value?.id === id) active.value = null
    if (pack.value) pack.value = { ...pack.value, recent: pack.value.recent.filter(item => item.id !== id), history: pack.value.history.map(entry => ({ ...entry, sessions: entry.sessions.filter(item => item.workoutId !== id) })) }
    try {
      const sent = outbox.change({ method: 'DELETE', path: `/api/v1/workouts/${id}`, key: `workout:${id}` })
      await Promise.all([keepActive(), keepPack()])
      if (await sent) await load()
    } catch (error) {
      console.error('[training] a removal could not be stored', error)
      failed.value++
    }
  }

  /** A workout by id: the one in progress from here, any other from the server. */
  async function fetchWorkout(id: string): Promise<Workout> {
    await restore()
    if (active.value?.id === id) return active.value
    return unwrap(api.GET('/api/v1/workouts/{id}', { params: { path: { id } } }))
  }

  // Plans and the person's own exercises are changed rarely and need a connection, like habits:
  // a plan that exists on one device only would be a puzzle later.

  async function saveProgram(id: string, program: ProgramInput) {
    const saved = await unwrap(api.PUT('/api/v1/programs/{id}', { params: { path: { id } }, body: program }))
    await load()
    return saved
  }

  async function removeProgram(id: string) {
    await unwrap(api.DELETE('/api/v1/programs/{id}', { params: { path: { id } } }))
    await load()
  }

  /** Loads again, the list of exercises too: one was added elsewhere. */
  async function reload() {
    exercisesAreFresh = false
    await load()
  }

  async function keepExercise(exercise: Exercise) {
    exercises.value = [...exercises.value.filter(other => other.id !== exercise.id), exercise]
    const local = db()
    if (local) await writeCached(local, EXERCISES_KEY, exercises.value)
  }

  async function saveExercise(id: string, input: ExerciseInput): Promise<Exercise> {
    const saved = await unwrap(api.PUT('/api/v1/exercises/{id}', { params: { path: { id } }, body: input }))
    await keepExercise(saved)
    return saved
  }

  async function removeExercise(id: string) {
    await unwrap(api.DELETE('/api/v1/exercises/{id}', { params: { path: { id } } }))
    const removed = exerciseById.value.get(id)
    if (removed) await keepExercise({ ...removed, archived: true })
  }

  function reset() {
    exercises.value = []
    pack.value = null
    active.value = null
    errorKey.value = null
    exercisesAreFresh = false
    restored = false
  }

  return { exercises, pack, active, loading, errorKey, failed, exerciseById, historyById, activeProgram, nextDay, load, reload, commit, finishTimedSet, start, remove, fetchWorkout, saveProgram, removeProgram, saveExercise, removeExercise, reset }
})
