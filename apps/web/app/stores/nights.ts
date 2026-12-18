import { type Night, type Tracker, type TrackerKey, addDays, newId } from '@baseline/shared'

/** How far back the nights go: two months of a chart, with the usual range of every night in its second half. */
const NIGHTS_DAYS = 60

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
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)

  async function load() {
    errorKey.value = null
    try {
      const to = today.currentDate()
      const [measured, known] = await Promise.all([
        unwrap(api.GET('/api/v1/nights', { params: { query: { from: addDays(to, -NIGHTS_DAYS), to } } })),
        unwrap(api.GET('/api/v1/trackers'))
      ])
      nights.value = measured.items
      trackers.value = known.items
      loaded.value = true
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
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

  async function chooseTracker(id: string): Promise<void> {
    trackers.value = (await unwrap(api.PUT('/api/v1/trackers/main', { body: { id } }))).items
    await load()
  }

  async function removeTracker(id: string): Promise<void> {
    await unwrap(api.DELETE('/api/v1/trackers/{id}', { params: { path: { id } } }))
    await load()
  }

  function reset() {
    nights.value = []
    trackers.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { nights, trackers, loaded, errorKey, syncedAt, load, nightOf, trackerOf, addTracker, renewKey, chooseTracker, removeTracker, reset }
})
