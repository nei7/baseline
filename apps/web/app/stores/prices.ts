import { type ListItem, type LocalDate, MOST_NAMES, type PastPrice, type Price, type PriceInput, type PriceList, TAP_WATER, cheapestSplit, listCosts, priceFinder } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'
import { NO_SITE_PRICES, type SitePrices, namesToAsk, withPrices } from '~/utils/site-prices'

const ITEMS_KEY = 'prices:items'
const SITE_KEY = 'prices:site'
const OFF_KEY = 'prices:off'

interface Stored {
  items: Price[]
  openPricesAsOf: string | null
}

/** A food with a longer name is no name on a list, and the server does not take it. */
const LONGEST_NAME = 120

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
  const site = shallowRef(NO_SITE_PRICES)
  const openPricesAsOf = ref<string | null>(null)
  const loaded = ref(false)
  /** Chains the person left out of the comparison; a shop added later is in it. */
  const off = ref<string[]>([])

  const chains = computed(() => shops.chains.filter(chain => !off.value.includes(chain)))

  /** The price of a thing in a chain: an offer that holds, or the newest price known there. */
  const find = computed(() => priceFinder(offers.items, [...items.value, ...site.value.items], offers.day, new Set(shops.items.map(shop => shop.sourceId))))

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

  let reading: Promise<void> | null = null
  /** What the device has, read once. */
  const read = () => (reading ??= (async () => {
    const local = db()
    if (!local) return
    const [stored, theirs, left] = await Promise.all([readCached<Stored>(local, ITEMS_KEY), readCached<SitePrices>(local, SITE_KEY), readCached<string[]>(local, OFF_KEY)])
    off.value = left ?? []
    site.value = theirs ?? NO_SITE_PRICES
    if (!stored || loaded.value) return
    items.value = stored.items
    openPricesAsOf.value = stored.openPricesAsOf
    loaded.value = true
  })())

  /** The day the server was last asked and has answered, or still may. */
  let askedOn: LocalDate | null = null
  /** The server could not be asked the last time. */
  const isLost = ref(false)

  async function askAll() {
    askedOn = today.currentDate()
    await read()
    void askWaiting()
    try {
      const list = await fresh.ask(() => unwrap(api.GET('/api/v1/prices', { params: { query: { date: today.currentDate() } } })))
      await take(list.items, list.openPricesAsOf)
      isLost.value = false
    } catch {
      // Without a signal the copy stays; the cost says how old its prices are.
      isLost.value = true
      askedOn = null
    }
  }
  let asking: Promise<void> | null = null
  /** Asked once, also when the page and something on it want them in the same moment. */
  const load = () => (asking ??= askAll().finally(() => (asking = null)))
  /** For whatever is one of many on the screen that need them. */
  async function ensure() {
    if (askedOn !== today.currentDate()) await load()
  }

  // ---- what the chains ask for it ---------------------------------------------------------------

  /** All that was asked about since the app was opened. */
  const wanted = new Set<string>()
  /** Of these the server could not be asked. */
  const unanswered = shallowRef<ReadonlySet<string>>(new Set())
  const answered = computed(() => new Set(site.value.names))
  let isAsking = false

  /** Asks for the prices of all that is wanted, as far as they are not here. */
  async function askWaiting() {
    if (isAsking) return
    isAsking = true
    // Every recipe on the screen asks by itself, and all in the same moment.
    await Promise.all([read(), nextTick()])
    try {
      for (;;) {
        const date = today.currentDate()
        const of = [date, ...shops.chains].join('|')
        const names = namesToAsk(site.value, wanted, of)
        if (names.length === 0 || shops.chains.length === 0) break
        const parts = Array.from({ length: Math.ceil(names.length / MOST_NAMES) }, (_, at) => names.slice(at * MOST_NAMES, (at + 1) * MOST_NAMES))
        const answers = await Promise.all(parts.map(some => unwrap(api.POST('/api/v1/prices/of-names', { body: { date, names: some } }))))
        site.value = withPrices(site.value, of, names, answers.flatMap(({ items }) => items))
        const local = db()
        if (local) await writeCached(local, SITE_KEY, site.value)
      }
      unanswered.value = new Set()
    } catch {
      unanswered.value = new Set(wanted)
    } finally {
      isAsking = false
    }
  }
  watch(() => shops.chains.join('|'), () => {
    if (wanted.size > 0) void askWaiting()
  })

  const isAskable = (name: string) => name !== TAP_WATER && name.trim() !== '' && name.length <= LONGEST_NAME

  /** Says that the prices of these things are wanted. */
  function askNames(names: readonly string[]) {
    for (const name of names) if (isAskable(name)) wanted.add(name)
    void askWaiting()
  }

  /** Whether everything is here that can be known of what these things cost, be it as old as the copy on the device: what is counted before that is counted again a moment later. */
  const isKnown = (names: readonly string[]): boolean =>
    (loaded.value || isLost.value) && (offers.loaded || offers.problem !== null)
    && (shops.chains.length === 0 || names.every(name => !isAskable(name) || answered.value.has(name) || unanswered.value.has(name)))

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
    site.value = NO_SITE_PRICES
    openPricesAsOf.value = null
    off.value = []
    loaded.value = false
    wanted.clear()
    unanswered.value = new Set()
    reading = null
    askedOn = null
    isLost.value = false
  }

  return { items, openPricesAsOf, loaded, off, chains, find, costs, split, load, ensure, askNames, isKnown, toggle, save, remove, historyOf, reset }
})
