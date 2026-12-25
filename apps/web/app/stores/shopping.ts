import { type FoodCategory, type NamedList, type Shopping, type ShoppingItem, type ShoppingItemInput, type WantedFood, addToShopping, newId } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ALL_KEY = 'shopping:all'
const CURRENT_KEY = 'shopping:current'
/** The one list there was before there were many. */
const BEFORE_KEY = 'shopping:items'

/**
 * The shopping lists. Shops are where a phone has no signal, so they work like the plan: they are
 * on the device, changes are shown at once and go through the outbox.
 *
 * One of them is open at a time, and things are put on that one: the main list (null) or one with
 * a name. Which one, the device remembers.
 */
export const useShoppingStore = defineStore('shopping', () => {
  const session = useSessionStore()
  const outbox = useOutbox()
  const api = useApi()

  const lists = ref<NamedList[]>([])
  /** What is on all of them. */
  const everything = ref<ShoppingItem[]>([])
  const current = ref<string | null>(null)
  const itemsOn = (listId: string | null) => everything.value.filter(item => item.listId === listId)
  /** What is on the open one. */
  const items = computed(() => itemsOn(current.value))
  /** How many things on a list still wait to be bought. */
  const waitingOn = (listId: string | null) => itemsOn(listId).filter(item => !item.done).length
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
    if (local) await writeCached(local, ALL_KEY, { lists: lists.value, items: everything.value } satisfies Shopping)
  }

  function take(all: Shopping) {
    lists.value = all.lists
    everything.value = all.items
    loaded.value = true
    // Removed on another device.
    if (current.value !== null && !all.lists.some(({ id }) => id === current.value)) current.value = null
  }

  /** Opens a list; one that is not there is the main one. */
  async function open(id: string | null) {
    current.value = lists.value.some(list => list.id === id) ? id : null
    const local = db()
    if (local) await writeCached(local, CURRENT_KEY, current.value)
  }

  /** What the device has at once, then what the server says when it answers. */
  async function load() {
    errorKey.value = null
    const local = db()
    if (!loaded.value && local) {
      const [stored, opened] = await Promise.all([readCached<Shopping>(local, ALL_KEY), readCached<string>(local, CURRENT_KEY)])
      if (!loaded.value) {
        current.value ??= opened ?? null
        if (stored) {
          take(stored)
        } else {
          const before = await readCached<Omit<ShoppingItem, 'listId'>[]>(local, BEFORE_KEY)
          if (before && !loaded.value) take({ lists: [], items: before.map(item => ({ ...item, listId: null })) })
        }
      }
    }
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const fresh = await unwrap(api.GET('/api/v1/shopping'))
      // Something was changed here while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      take(fresh)
      await keep()
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** Keeps the lists as they are now shown, sends what changed, and takes the server's when it is through. */
  async function send(ops: { method: 'PUT' | 'DELETE', path: string, key: string, body?: unknown }[]) {
    changes++
    try {
      const sent = ops.map(op => outbox.change(op))
      await keep()
      await Promise.all(sent)
      if (outbox.pending.value === 0) await load()
    } catch (error) {
      console.error('[shopping] a change could not be stored', error)
      failed.value++
    }
  }

  type Placed = ShoppingItemInput & { listId: string | null }
  const ofItem = (id: string) => ({ path: `/api/v1/shopping/items/${id}`, key: `shopping:${id}` })
  const inputOf = ({ name, listId, foodId, category, grams, measure, done }: Placed): Placed => ({ name, listId, foodId, category, grams, measure, done })

  async function put(changed: (Placed & { id: string })[]) {
    const now = new Date().toISOString()
    const byId = new Map(everything.value.map(item => [item.id, item]))
    for (const item of changed) byId.set(item.id, { ...item, createdAt: byId.get(item.id)?.createdAt ?? now, updatedAt: now })
    everything.value = [...byId.values()]
    loaded.value = true
    await send(changed.map(item => ({ method: 'PUT', ...ofItem(item.id), body: inputOf(item) })))
  }

  /** Something typed in by hand, or taken from an offer, which knows its part of the shop. */
  const add = (name: string, category: FoodCategory | null = null) => put([{ id: newId(), listId: current.value, name, foodId: null, category, grams: null, measure: null, done: false }])

  /** Ingredients of a recipe: what is on the list already gets more of it. */
  async function addFoods(wanted: WantedFood[], to: string | null) {
    // Amounts add up to what is there, so what is there has to be known first.
    await load()
    // The list may be gone since it was picked.
    const listId = lists.value.some(list => list.id === to) ? to : null
    await put(addToShopping(itemsOn(listId), wanted, newId).map(item => ({ ...item, listId })))
  }

  const setDone = (item: ShoppingItem, done: boolean) => put([{ ...item, done }])

  async function remove(ids: string[]) {
    const gone = new Set(ids)
    everything.value = everything.value.filter(item => !gone.has(item.id))
    await send(ids.map(id => ({ method: 'DELETE', ...ofItem(id) })))
  }

  // ---- the lists themselves ----

  /**
   * Beginning a list, naming it anew and removing it are changes of their own in the outbox. Were they
   * one, a new name given without a connection would take the place of the beginning, and the things
   * put on the list meanwhile would reach the server before it.
   */
  const ofList = (id: string, what: 'new' | 'name' | 'gone') => ({ path: `/api/v1/shopping/lists/${id}`, key: `shopping-list:${id}:${what}` })

  /** Begins a list and gives its id. */
  async function begin(name: string): Promise<string> {
    const now = new Date().toISOString()
    const id = newId()
    lists.value = [...lists.value, { id, name, createdAt: now, updatedAt: now }]
    await send([{ method: 'PUT', ...ofList(id, 'new'), body: { name } }])
    return id
  }

  async function rename(id: string, name: string) {
    lists.value = lists.value.map(list => (list.id === id ? { ...list, name } : list))
    await send([{ method: 'PUT', ...ofList(id, 'name'), body: { name } }])
  }

  /** Removes a list with everything on it. */
  async function removeList(id: string) {
    lists.value = lists.value.filter(list => list.id !== id)
    everything.value = everything.value.filter(item => item.listId !== id)
    if (current.value === id) await open(null)
    await send([{ method: 'DELETE', ...ofList(id, 'gone') }])
  }

  function reset() {
    lists.value = []
    everything.value = []
    current.value = null
    loaded.value = false
    errorKey.value = null
  }

  return { lists, current, items, waitingOn, loaded, errorKey, failed, load, open, begin, rename, removeList, add, addFoods, setDone, remove, reset }
})
