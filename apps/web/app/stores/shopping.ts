import { type FoodCategory, type ShoppingItem, type ShoppingItemInput, type WantedFood, addToShopping, newId } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'shopping:items'

/**
 * The shopping list. Shops are where a phone has no signal, so it works like the plan: the list
 * is on the device, changes are shown at once and go through the outbox.
 */
export const useShoppingStore = defineStore('shopping', () => {
  const session = useSessionStore()
  const outbox = useOutbox()
  const api = useApi()

  const items = ref<ShoppingItem[]>([])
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
    if (local) await writeCached(local, ITEMS_KEY, items.value)
  }

  /** What the device has at once, then what the server says when it answers. */
  async function load() {
    errorKey.value = null
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<ShoppingItem[]>(local, ITEMS_KEY)
      if (stored && !loaded.value) {
        items.value = stored
        loaded.value = true
      }
    }
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const fresh = await unwrap(api.GET('/api/v1/shopping/items'))
      // Something was changed here while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      items.value = fresh.items
      loaded.value = true
      await keep()
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** Keeps the list as it is now shown, sends what changed, and takes the server's list when it is through. */
  async function send(ops: { method: 'PUT' | 'DELETE', id: string, body?: ShoppingItemInput }[]) {
    changes++
    try {
      const sent = ops.map(({ method, id, body }) => outbox.change({ method, path: `/api/v1/shopping/items/${id}`, key: `shopping:${id}`, body }))
      await keep()
      await Promise.all(sent)
      if (outbox.pending.value === 0) await load()
    } catch (error) {
      console.error('[shopping] a change could not be stored', error)
      failed.value++
    }
  }

  const inputOf = ({ name, foodId, category, grams, measure, done }: ShoppingItemInput): ShoppingItemInput => ({ name, foodId, category, grams, measure, done })

  async function put(changed: (ShoppingItemInput & { id: string })[]) {
    const now = new Date().toISOString()
    const byId = new Map(items.value.map(item => [item.id, item]))
    for (const item of changed) byId.set(item.id, { ...item, createdAt: byId.get(item.id)?.createdAt ?? now, updatedAt: now })
    items.value = [...byId.values()]
    loaded.value = true
    await send(changed.map(item => ({ method: 'PUT', id: item.id, body: inputOf(item) })))
  }

  /** Something typed in by hand, or taken from an offer, which knows its part of the shop. */
  const add = (name: string, category: FoodCategory | null = null) => put([{ id: newId(), name, foodId: null, category, grams: null, measure: null, done: false }])

  /** Ingredients of a recipe: what is on the list already gets more of it. */
  async function addFoods(wanted: WantedFood[]) {
    // Amounts add up to what is there, so what is there has to be known first.
    await load()
    await put(addToShopping(items.value, wanted, newId))
  }

  const setDone = (item: ShoppingItem, done: boolean) => put([{ ...item, done }])

  async function remove(ids: string[]) {
    const gone = new Set(ids)
    items.value = items.value.filter(item => !gone.has(item.id))
    await send(ids.map(id => ({ method: 'DELETE', id })))
  }

  function reset() {
    items.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { items, loaded, errorKey, failed, load, add, addFoods, setDone, remove, reset }
})
