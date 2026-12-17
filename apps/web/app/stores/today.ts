import { type CheckinInput, type DayMode, type HabitLogInput, type LocalDate, type Today, localDateAt } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

/**
 * The day on the first screen. Every change is shown at once, kept on the device, and sent
 * through the outbox; when the server has everything, its version of the day replaces the local one.
 */
export const useTodayStore = defineStore('today', () => {
  const session = useSessionStore()
  const outbox = useOutbox()
  const api = useApi()

  const day = ref<Today | null>(null)
  const loading = ref(false)
  const errorKey = ref<string | null>(null)
  /** Points earned by the last change, for a brief "+10 XP". */
  const lastGain = ref(0)
  /** A level just reached, until the screen has said so. */
  const levelUp = ref<number | null>(null)
  /** Counts changes that could not be stored at all; the screen tells the person each time it grows. */
  const failed = ref(0)

  /** The person's own day right now: before the day-start hour it is still yesterday. */
  function currentDate(): LocalDate {
    const profile = session.me?.profile
    const zone = profile?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    return localDateAt(new Date(), zone, profile?.dayStartHour ?? 0)
  }

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function keep(today: Today) {
    const local = db()
    if (local) await writeCached(local, `today:${today.date}`, today)
  }

  /** Loads the day: from the server when it answers, otherwise the copy on the device. */
  async function load() {
    const date = currentDate()
    if (day.value?.date !== date) day.value = null
    loading.value = day.value === null
    errorKey.value = null
    try {
      // Changes still waiting would be missing from the server's answer and vanish from the screen.
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const fresh = await unwrap(api.GET('/api/v1/today', { params: { query: { date } } }))
      // Something was tapped while the answer was on its way: that answer is already out of date,
      // and the load that follows the new change will bring the right one.
      if (outbox.pending.value > 0 && day.value) return
      const before = day.value?.progress.overall.xp
      const levelBefore = day.value?.progress.overall.level
      day.value = fresh
      if (before !== undefined && fresh.progress.overall.xp > before) lastGain.value = fresh.progress.overall.xp - before
      if (levelBefore !== undefined && fresh.progress.overall.level > levelBefore) levelUp.value = fresh.progress.overall.level
      await keep(fresh)
    } catch (error) {
      const local = db()
      const stored = day.value ?? (local ? await readCached<Today>(local, `today:${date}`) : null)
      if (stored) day.value = stored
      else errorKey.value = problemMessageKey(error)
    } finally {
      loading.value = false
    }
  }

  /** Shows a change at once, stores it, sends it, and takes the server's version when it is through. */
  async function apply(change: (today: Today) => Today, op: { method: 'PUT' | 'DELETE', path: string, key: string, body?: unknown }) {
    if (!day.value) return
    const before = day.value
    day.value = change(before)
    try {
      // The change goes into the outbox first: once it is there, closing the app cannot lose it.
      const [synced] = await Promise.all([outbox.change(op), keep(day.value)])
      if (synced) await load()
    } catch (error) {
      // The change could not even be stored on the device. Showing it would be a lie: put the
      // screen back and say so.
      console.error('[today] a change could not be stored', error)
      day.value = before
      failed.value++
    }
  }

  const habitPath = (habitId: string, date: LocalDate) => `/api/v1/habits/${habitId}/logs/${date}`

  function logHabit(habitId: string, input: HabitLogInput) {
    const date = day.value?.date
    if (!date) return
    return apply(
      today => ({ ...today, habits: today.habits.map(item => (item.habit.id === habitId ? withLocalLog(item, date, input) : item)) }),
      { method: 'PUT', path: habitPath(habitId, date), key: `habit-log:${habitId}:${date}`, body: input }
    )
  }

  function clearHabitLog(habitId: string) {
    const date = day.value?.date
    if (!date) return
    return apply(
      today => ({ ...today, habits: today.habits.map(item => (item.habit.id === habitId ? withLocalLog(item, date, null) : item)) }),
      { method: 'DELETE', path: habitPath(habitId, date), key: `habit-log:${habitId}:${date}` }
    )
  }

  function saveCheckin(input: CheckinInput) {
    const date = day.value?.date
    if (!date) return
    return apply(
      today => ({ ...today, checkin: { date, ...input, updatedAt: new Date().toISOString() } }),
      { method: 'PUT', path: `/api/v1/checkins/${date}`, key: `checkin:${date}`, body: input }
    )
  }

  function setMode(mode: DayMode) {
    const date = day.value?.date
    if (!date) return
    return apply(today => ({ ...today, mode }), { method: 'PUT', path: `/api/v1/days/${date}/mode`, key: `day-mode:${date}`, body: { mode } })
  }

  function reset() {
    day.value = null
    errorKey.value = null
    lastGain.value = 0
    levelUp.value = null
  }

  return { day, loading, errorKey, lastGain, levelUp, failed, currentDate, load, logHabit, clearHabitLog, saveCheckin, setMode, reset }
})
