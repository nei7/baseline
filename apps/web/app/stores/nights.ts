import { type Night, type NightDetail, type NightInput, type Signal, type Tracker, type TrackerInput, type TrackerKey, addDays, newId } from '@baseline/shared'

/** How many days back the nights go. Two months make a chart, and have the usual range of every night in their second half. */
export const NIGHT_PERIODS = { months: 60, year: 365, all: 36_500 }
export type NightPeriod = keyof typeof NIGHT_PERIODS

/**
 * Nights measured by straps and watches, and the trackers they come from. The trackers send them
 * to the server, so this app only shows them. It keeps no copy: without a connection there is
 * nothing to show.
 */
export const useNightsStore = defineStore('nights', () => {
  const today = useTodayStore()
  const api = useApi()

  /** Oldest first. */
  const nights = ref<Night[]>([])
  /** The main one first. */
  const trackers = ref<Tracker[]>([])
  /** The nights that were looked at closely, by their day: each with its timeline and its pulse. */
  const details = ref<Record<string, NightDetail>>({})
  /** The server knows no nights by the day: an older one, which is not asked again until the nights are. */
  let withoutDetails = false
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  /** Goes up with every load: of two that overlap, the answer to the later one stays. */
  let latest = 0

  /** Resolves to whether it worked. When it did not, what was here before stays. */
  async function load(period: NightPeriod = 'months'): Promise<boolean> {
    const turn = ++latest
    errorKey.value = null
    const until = async (to: string) => (await unwrap(api.GET('/api/v1/nights', { params: { query: { from: addDays(to, -NIGHT_PERIODS[period]), to } } }))).items
    try {
      const [lately, known] = await Promise.all([until(today.currentDate()), unwrap(api.GET('/api/v1/trackers'))])
      // Nothing lately, though there were nights before: a strap put away, or a copy from another app. Then the last there were are shown.
      const last = known.items.flatMap(tracker => tracker.lastNight ?? []).sort().at(-1)
      const measured = lately.length === 0 && last ? await until(last) : lately
      if (turn === latest) {
        nights.value = measured
        trackers.value = known.items
        loaded.value = true
        withoutDetails = false
      }
      return true
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
      return false
    }
  }

  /**
   * Asks for the timeline and the pulse of a night. Resolves to whether they are there: a server from
   * before it could answer, or one that cannot be reached, leaves the night as the list has it.
   */
  async function loadDetail(date: string): Promise<boolean> {
    if (withoutDetails) return false
    try {
      const detail = await unwrap(api.GET('/api/v1/nights/{date}', { params: { path: { date } } }))
      details.value = { ...details.value, [date]: detail }
      // Measured anew since the list was asked for: then the list has the night as it is now, too.
      nights.value = nights.value.map(night => (night.date === date && night.updatedAt < detail.night.updatedAt ? detail.night : night))
      return true
    } catch (error) {
      if (error instanceof ApiProblem && error.status === 404) withoutDetails = true
      return detailOf(date) !== null
    }
  }

  /** What is known of a night beyond the list, as long as it is still the same night there. */
  function detailOf(date: string): NightDetail | null {
    const detail = details.value[date]
    return detail && detail.night.updatedAt === nightOf(date)?.updatedAt ? detail : null
  }

  /** The night that ended on a day, when there is one. */
  const nightOf = (date: string): Night | null => nights.value.find(night => night.date === date) ?? null

  const trackerOf = (night: Night): Tracker | null => trackers.value.find(tracker => tracker.id === night.tracker) ?? null

  /** When any of them was last heard of. */
  const syncedAt = computed(() => trackers.value.flatMap(tracker => tracker.syncedAt ?? []).sort().at(-1) ?? null)

  // Which night counts on which day is worked out by the server, so after each change the nights are asked for again.

  /** Resolves to the key, which is shown once and kept nowhere. */
  async function addTracker(name: string): Promise<TrackerKey> {
    const made = await unwrap(api.POST('/api/v1/trackers', { body: { id: newId(), name } }))
    await load()
    return made
  }

  async function renewKey(id: string): Promise<TrackerKey> {
    const made = await unwrap(api.POST('/api/v1/trackers/{id}/key', { params: { path: { id } } }))
    await load()
    return made
  }

  /** Makes a tracker the main one for sleep, steps or the pulse. */
  async function chooseTracker(id: string, signal: Signal): Promise<void> {
    trackers.value = (await unwrap(api.PUT('/api/v1/trackers/main', { body: { id, signal } }))).items
    await load()
  }

  /** Shows a tracker as one with another, or takes it apart when `to` is null. */
  async function joinTracker(id: string, to: string | null): Promise<void> {
    trackers.value = (await unwrap(api.PUT('/api/v1/trackers/{id}/joined', { params: { path: { id } }, body: { to } }))).items
    await load()
  }

  /** Takes in the nights of a file, oldest first. The same ones again change nothing, so what stopped half way can be done once more. */
  async function addNights(tracker: TrackerInput, measured: readonly NightInput[]): Promise<void> {
    for (const piece of inPieces(measured)) await unwrap(api.PUT('/api/v1/nights', { body: { tracker, ...piece } }))
    await load()
  }

  async function removeTracker(id: string): Promise<void> {
    await unwrap(api.DELETE('/api/v1/trackers/{id}', { params: { path: { id } } }))
    await load()
  }

  function reset() {
    nights.value = []
    trackers.value = []
    details.value = {}
    withoutDetails = false
    loaded.value = false
    errorKey.value = null
  }

  return { nights, trackers, details, loaded, errorKey, syncedAt, load, loadDetail, detailOf, nightOf, trackerOf, addTracker, renewKey, chooseTracker, joinTracker, addNights, removeTracker, reset }
})
