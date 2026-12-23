import type { Aim, AimKind, Aims } from '@baseline/shared'

/**
 * The aims a person set for their days and weeks, and where each stands today. Only the server says
 * whether an aim is met, from what is recorded, so this app shows its answer and keeps no copy.
 */
export const useAimsStore = defineStore('aims', () => {
  const today = useTodayStore()
  const api = useApi()

  const aims = ref<Aims | null>(null)
  const errorKey = ref<string | null>(null)
  /** Goes up with every question and every change: of two answers, the one to the later stays. */
  let latest = 0

  /** Every kind of aim, set or not, in the order the server gives them. */
  const items = computed<Aim[]>(() => aims.value?.items ?? [])
  const active = computed(() => activeAims(items.value))
  /** The points of the aims that are met as they stand: when it changes, the level on the screen is out of date. */
  const earned = computed(() => active.value.reduce((sum, aim) => sum + (aim.met ? aim.xp : 0), 0))

  /** Resolves to whether it worked. Reading the aims also settles their points on the server. */
  async function load(): Promise<boolean> {
    const turn = ++latest
    const date = today.currentDate()
    // Where the aims stood yesterday says nothing of today.
    if (aims.value && aims.value.date !== date) aims.value = null
    errorKey.value = null
    try {
      const fresh = await unwrap(api.GET('/api/v1/aims', { params: { query: { date } } }))
      if (turn === latest) aims.value = fresh
      return true
    } catch (error) {
      if (turn === latest && !aims.value) errorKey.value = problemMessageKey(error)
      return false
    }
  }

  /**
   * Sets an aim from today on, changes its number, or puts it away. Sent straight to the server, like
   * the targets of the food diary: it says at once where the aim stands. Days before today stay as they were.
   */
  async function save(kind: AimKind, active: boolean, amount: number | null): Promise<void> {
    const turn = ++latest
    const saved = await unwrap(api.PUT('/api/v1/aims/{kind}', { params: { path: { kind } }, body: { date: today.currentDate(), active, amount } }))
    if (turn === latest) aims.value = saved
  }

  function reset() {
    latest++
    aims.value = null
    errorKey.value = null
  }

  return { aims, items, active, earned, errorKey, load, save, reset }
})
