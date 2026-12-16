import { type LocalDate, type PlannerItem, type PlannerItemInput, type PlannerLayers, addDays } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'planner:items'
const layersKey = (from: LocalDate, to: LocalDate) => `planner:layers:${from}:${to}`

/** How far back and ahead the plan kept on the device goes. Together under the 100 days one request may ask for. */
const BACK_DAYS = 14
const AHEAD_DAYS = 84

const NO_LAYERS: PlannerLayers = { workouts: [], questionnaires: [] }

/**
 * The plan: tasks and events.
 *
 * A plan is looked at on the way somewhere, so it has to open and change without a connection.
 * The device keeps every task still to do, and what the days around today hold; changes are
 * shown at once and go through the outbox. Views are worked out here from that one list, with
 * the same rules the server uses.
 */
export const usePlannerStore = defineStore('planner', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  /** Every open task, and the tasks and events of the days around today. */
  const items = ref<PlannerItem[]>([])
  /** Items of a month of the calendar that lies outside those days. */
  const far = ref<PlannerItem[]>([])
  /** What training and the questionnaires put on the days the calendar shows. */
  const layers = ref<PlannerLayers>(NO_LAYERS)
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  const failed = ref(0)

  let changes = 0

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  /** The days the list on the device covers. */
  const span = () => {
    const now = today.currentDate()
    return { from: addDays(now, -BACK_DAYS), to: addDays(now, AHEAD_DAYS) }
  }

  /** Everything known, each item once: what is on the device wins over what a far month brought. */
  const known = computed(() => {
    const ids = new Set(items.value.map(item => item.id))
    return [...items.value, ...far.value.filter(item => !ids.has(item.id))]
  })

  async function keep() {
    const local = db()
    if (local) await writeCached(local, ITEMS_KEY, items.value)
  }

  /** Loads the plan: what the device has at once, then what the server says when it answers. */
  async function load() {
    errorKey.value = null
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<PlannerItem[]>(local, ITEMS_KEY)
      if (stored && !loaded.value) {
        items.value = stored
        loaded.value = true
      }
    }
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const fresh = await unwrap(api.GET('/api/v1/planner/items', { params: { query: { ...span(), open: 'true' } } }))
      // Something was changed here while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      items.value = fresh.items
      loaded.value = true
      await keep()
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /**
   * Makes sure the days between `from` and `to` are known: the calendar may show a month the
   * list on the device does not reach. Also asks what else is on those days.
   */
  async function loadDays(from: LocalDate, to: LocalDate) {
    const local = db()
    const stored = local ? await readCached<PlannerLayers>(local, layersKey(from, to)) : null
    layers.value = stored ?? NO_LAYERS
    const covered = span()
    try {
      const [fresh, range] = await Promise.all([
        unwrap(api.GET('/api/v1/planner/layers', { params: { query: { from, to, date: today.currentDate() } } })),
        from < covered.from || to > covered.to ? unwrap(api.GET('/api/v1/planner/items', { params: { query: { from, to } } })) : null
      ])
      layers.value = fresh
      if (range) far.value = range.items
      if (local) await writeCached(local, layersKey(from, to), fresh)
    } catch {
      // Without a connection the calendar shows what the device has.
    }
  }

  const find = (id: string) => known.value.find(item => item.id === id)

  /** Shows a change at once, stores it, sends it, and takes the server's list when it is through. */
  async function send(op: { method: 'PUT' | 'DELETE', path: string, key: string, body?: unknown }) {
    changes++
    try {
      const sent = outbox.change(op)
      await keep()
      if (await sent) {
        // The server may have made the next round of a repeating task: ask for the list again.
        await load()
        // A task ticked off earns points: let the first screen show the new level.
        if (today.day) void today.load()
      }
    } catch (error) {
      console.error('[planner] a change could not be stored', error)
      failed.value++
    }
  }

  /** Creates an item or changes it. */
  async function save(id: string, input: PlannerItemInput) {
    const now = new Date().toISOString()
    const existing = find(id)
    const item: PlannerItem = {
      id,
      ...input,
      seriesId: existing?.seriesId ?? null,
      doneAt: input.doneDate === null ? null : (existing?.doneAt ?? now),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    }
    items.value = [...items.value.filter(other => other.id !== id), item]
    far.value = far.value.filter(other => other.id !== id)
    await send({ method: 'PUT', path: `/api/v1/planner/items/${id}`, key: `planner:${id}`, body: input })
  }

  /** Ticks a task off for today, or opens it again. */
  async function setDone(item: PlannerItem, done: boolean) {
    await save(item.id, { ...planInput(item), doneDate: done ? today.currentDate() : null })
  }

  /** Puts a task on another day, or on none. The hour stays with a day; without a day there is none. */
  async function moveTo(item: PlannerItem, date: LocalDate | null) {
    await save(item.id, { ...planInput(item), date, time: date === null ? null : item.time, repeat: date === null ? null : item.repeat })
  }

  async function remove(id: string) {
    items.value = items.value.filter(item => item.id !== id)
    far.value = far.value.filter(item => item.id !== id)
    await send({ method: 'DELETE', path: `/api/v1/planner/items/${id}`, key: `planner:${id}` })
  }

  function reset() {
    items.value = []
    far.value = []
    layers.value = NO_LAYERS
    loaded.value = false
    errorKey.value = null
  }

  return { items, known, layers, loaded, errorKey, failed, load, loadDays, save, setDone, moveTo, remove, reset }
})
