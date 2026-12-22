import { type ListItem, type PastPrice, type Price, type PriceInput, type PriceList, cheapestSplit, listCosts, priceFinder } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'prices:items'
const OFF_KEY = 'prices:off'

interface Stored {
  items: Price[]
  openPricesAsOf: string | null
}

/**
 * Prices outside offers, and what a list or a recipe costs in the shops a person goes to. Costs
 * are looked at in a shop, without a signal, so a copy stays on the device, and so does the choice
 * of chains to compare. A price paid is noted down with the server.
 */
export const usePricesStore = defineStore('prices', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const offers = useOffersStore()
  const shops = useShopsStore()
  const api = useApi()

  const items = ref<Price[]>([])
  const openPricesAsOf = ref<string | null>(null)
  const loaded = ref(false)
  /** Chains the person left out of the comparison; a shop added later is in it. */
  const off = ref<string[]>([])

  const chains = computed(() => shops.chains.filter(chain => !off.value.includes(chain)))

  /** The price of a thing in a chain: an offer that holds, or the newest price known there. */
  const find = computed(() => priceFinder(offers.items, items.value, offers.day, new Set(shops.items.map(shop => shop.sourceId))))

  const costs = (list: readonly ListItem[]) => listCosts(list, chains.value, find.value)
  const split = (list: readonly ListItem[]) => cheapestSplit(list, chains.value, find.value)

  const fresh = answersOf<PriceList>()

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function take(prices: Price[], asOf = openPricesAsOf.value) {
    items.value = prices
    openPricesAsOf.value = asOf
    loaded.value = true
    const local = db()
    if (local) await writeCached(local, ITEMS_KEY, { items: prices, openPricesAsOf: asOf })
  }

  async function load() {
    const local = db()
    if (!loaded.value && local) {
      const [stored, left] = await Promise.all([readCached<Stored>(local, ITEMS_KEY), readCached<string[]>(local, OFF_KEY)])
      off.value = left ?? []
      if (stored && !loaded.value) {
        items.value = stored.items
        openPricesAsOf.value = stored.openPricesAsOf
        loaded.value = true
      }
    }
    try {
      const list = await fresh.ask(() => unwrap(api.GET('/api/v1/prices', { params: { query: { date: today.currentDate() } } })))
      await take(list.items, list.openPricesAsOf)
    } catch {
      // Without a signal the copy stays; the cost says how old its prices are.
    }
  }

  async function toggle(chain: string) {
    off.value = off.value.includes(chain) ? off.value.filter(known => known !== chain) : [...off.value, chain]
    const local = db()
    if (local) await writeCached(local, OFF_KEY, off.value)
  }

  /** Notes down a price paid. Repeating it with the same id is safe. */
  async function save(id: string, body: PriceInput) {
    const price = await unwrap(api.PUT('/api/v1/prices/{id}', { params: { path: { id } }, body }))
    fresh.changed()
    await take([...items.value.filter(known => known.id !== id), price])
    return price
  }

  /** Takes back a price paid. Repeating it is safe. */
  async function remove(id: string) {
    await unwrap(api.DELETE('/api/v1/prices/{id}', { params: { path: { id } } }))
    fresh.changed()
    await take(items.value.filter(known => known.id !== id))
  }

  /** Everything the server knows of what a thing has cost: a product of a shop, or what an offer is about. */
  const historyOf = async (id: string): Promise<PastPrice[]> => (await unwrap(api.GET('/api/v1/prices/history/{id}', { params: { path: { id }, query: { date: today.currentDate() } } }))).items

  function reset() {
    items.value = []
    openPricesAsOf.value = null
    off.value = []
    loaded.value = false
  }

  return { items, openPricesAsOf, loaded, off, chains, find, costs, split, load, toggle, save, remove, historyOf, reset }
})
