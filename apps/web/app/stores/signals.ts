import { type Checkin, type HeartDay, type LoadReport, type StepDay, type WorkoutHeart, addDays } from '@baseline/shared'

/** How many days of steps are shown, as many as of nights. */
const STEP_DAYS = 60

/**
 * Steps and the pulse through the day. A phone sends them, and the server decides which device counts
 * when, so this app only shows them. Like nights, it keeps no copy of them.
 */
export const useSignalsStore = defineStore('signals', () => {
  const today = useTodayStore()
  const api = useApi()

  /** Oldest first, only days with something. */
  const steps = ref<StepDay[]>([])
  const checkins = ref<Checkin[]>([])
  const hearts = ref<Record<string, HeartDay>>({})
  /** By the last of the days each is about. */
  const loads = ref<Record<string, LoadReport>>({})
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  let latest = 0

  async function load(): Promise<void> {
    const turn = ++latest
    errorKey.value = null
    const to = today.currentDate()
    const query = { from: addDays(to, -STEP_DAYS), to }
    try {
      const [counted, said] = await Promise.all([unwrap(api.GET('/api/v1/steps', { params: { query } })), unwrap(api.GET('/api/v1/checkins', { params: { query } }))])
      if (turn !== latest) return
      steps.value = counted.items
      checkins.value = said.items
      loaded.value = true
    } catch (error) {
      if (turn === latest && !loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** What is there already stays on the screen while it is asked for anew. Resolves to whether it is there. */
  async function loadHeart(date: string): Promise<boolean> {
    try {
      const day = await unwrap(api.GET('/api/v1/heart/{date}', { params: { path: { date } } }))
      hearts.value = { ...hearts.value, [date]: day }
      return true
    } catch {
      return hearts.value[date] !== undefined
    }
  }

  /** The load of the days that end on one, and what is usual on it. The server works it out, so it is asked for like the pulse. */
  async function loadLoad(date: string): Promise<boolean> {
    try {
      const report = await unwrap(api.GET('/api/v1/load', { params: { query: { from: loadFrom(date), to: date } } }))
      loads.value = { ...loads.value, [date]: report }
      return true
    } catch {
      return loads.value[date] !== undefined
    }
  }

  const stepsOf = (date: string): StepDay | null => steps.value.find(day => day.date === date) ?? null
  const stressOf = (date: string): number | null => checkins.value.find(checkin => checkin.date === date)?.stress ?? null

  /** null when nothing measured it. */
  async function workoutHeart(id: string): Promise<WorkoutHeart | null> {
    const heart = await unwrap(api.GET('/api/v1/workouts/{id}/heart', { params: { path: { id } } }))
    return heart.average === null ? null : heart
  }

  function reset() {
    latest++
    steps.value = []
    checkins.value = []
    hearts.value = {}
    loads.value = {}
    loaded.value = false
    errorKey.value = null
  }

  return { steps, checkins, hearts, loads, loaded, errorKey, load, loadHeart, loadLoad, stepsOf, stressOf, workoutHeart, reset }
})
