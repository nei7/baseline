import { MAX_PLAN_DAYS, type MealPlanDay, type MealPlanIngredients, type MealPlanProposal, type MealPlanRating, newId } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const PLANS_KEY = 'meal-plans'
/** As long as a name may be. */
const NAME_LENGTH = 80

/**
 * Meal plans. A plan is one document: a change is shown at once, kept on the device and sent whole
 * through the outbox, with a revision that goes up, so a newer change simply takes the place of one
 * that still waits. How good the days are, dishes for the empty meals and what to buy only the
 * server can tell.
 */
export const useMealPlansStore = defineStore('meal-plans', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  const plans = ref<KeptPlan[]>([])
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  const failed = ref(0)

  let changes = 0

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function keep() {
    const local = db()
    if (local) await writeCached(local, PLANS_KEY, plans.value)
  }

  /** What the device has at once, then what the server says when it answers. */
  async function load() {
    errorKey.value = null
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<KeptPlan[]>(local, PLANS_KEY)
      if (!loaded.value && stored) {
        plans.value = stored
        loaded.value = true
      }
    }
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const { items } = await unwrap(api.GET('/api/v1/meal-plans'))
      // Something was changed here while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      plans.value = items
      loaded.value = true
      await keep()
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  async function send(op: { method: 'PUT' | 'DELETE', id: string, body?: unknown }) {
    changes++
    try {
      const sent = outbox.change({ method: op.method, path: `/api/v1/meal-plans/${op.id}`, key: `meal-plan:${op.id}`, body: op.body })
      await keep()
      if (await sent) await load()
    } catch (error) {
      console.error('[meal-plans] a change could not be stored', error)
      failed.value++
    }
  }

  const find = (id: string) => plans.value.find(plan => plan.id === id)

  /** Changes a plan: its name, its days or both. */
  async function change(id: string, to: { name?: string, days?: MealPlanDay[] }) {
    const plan = find(id)
    if (!plan) return
    const { score, ...rest } = plan
    // Another name leaves the plan as good as it was.
    const changed: KeptPlan = { ...rest, ...(to.days ? {} : { score }), ...to, rev: plan.rev + 1, updatedAt: new Date().toISOString() }
    plans.value = plans.value.map(other => (other.id === id ? changed : other))
    await send({ method: 'PUT', id, body: planInputOf(changed) })
  }

  function put(name: string, days: MealPlanDay[]): { id: string, sent: Promise<void> } {
    const plan: KeptPlan = { id: newId(), rev: 1, name: name.slice(0, NAME_LENGTH).trim(), days, updatedAt: new Date().toISOString() }
    plans.value = [...plans.value, plan]
    loaded.value = true
    return { id: plan.id, sent: send({ method: 'PUT', id: plan.id, body: planInputOf(plan) }) }
  }

  /** Begins a plan with as many empty days, and gives its id: sending it may take as long as the connection does. */
  const begin = (name: string, days: number) => put(name, Array.from({ length: Math.min(MAX_PLAN_DAYS, Math.max(1, days)) }, emptyDay))

  /** A second plan with the same days, to change without losing the first. */
  function duplicate(id: string, name: string) {
    const plan = find(id)
    return plan ? put(name, plan.days.map(copyOfDay)) : null
  }

  async function remove(id: string) {
    plans.value = plans.value.filter(plan => plan.id !== id)
    await send({ method: 'DELETE', id })
  }

  // ---- what only the server can tell; it takes the days as they are here, saved or not ----------

  const asked = (days: readonly MealPlanDay[]) => ({ date: today.currentDate(), days: planDaysOf(days) })

  const rate = (days: readonly MealPlanDay[]): Promise<MealPlanRating> => unwrap(api.POST('/api/v1/meal-plans/rating', { body: asked(days) }))
  const propose = (days: readonly MealPlanDay[], options: { meatless: boolean, seed: number }): Promise<MealPlanProposal> => unwrap(api.POST('/api/v1/meal-plans/proposal', { body: { ...asked(days), ...options } }))
  const ingredients = (days: readonly MealPlanDay[]): Promise<MealPlanIngredients> => unwrap(api.POST('/api/v1/meal-plans/ingredients', { body: asked(days) }))

  function reset() {
    plans.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { plans, loaded, errorKey, failed, load, find, change, begin, duplicate, remove, rate, propose, ingredients, reset }
})
