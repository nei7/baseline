import { type LeafletPage, type LeafletSettings, type Leaflets, MAX_OFFERS_AT_ONCE, type Offer, type OfferInput, type OfferProductInput, type OffersInput, type SimilarProductList, isValidOn, kindOf, offerFinder } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'offers:items'
const ENDED_KEY = 'offers:ended'

/**
 * Offers of shops. They are looked at in a shop, without a signal, so a copy stays on the device
 * and which of them fit the list is worked out here. They are noted down at home: saving needs
 * the server. Things whose offers are over stay among the products: `ended` has the last offer of
 * each, kept apart, so that nothing that counts what is on offer now sees them.
 */
export const useOffersStore = defineStore('offers', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const api = useApi()

  const items = ref<Offer[]>([])
  const loaded = ref(false)
  /** Only the products page asks for them. */
  const ended = ref<Offer[]>([])
  const endedLoaded = ref(false)
  /** What the products page shows: those that hold or begin later, and those over. */
  const all = computed(() => {
    const ids = new Set(items.value.map(offer => offer.id))
    return [...items.value, ...ended.value.filter(offer => !ids.has(offer.id))]
  })
  const errorKey = ref<string | null>(null)
  /** The day `current` is worked out for; it moves when the list is loaded. */
  const day = ref(today.currentDate())

  const current = computed(() => items.value.filter(offer => isValidOn(offer, day.value)))
  const upcoming = computed(() => items.value.filter(offer => offer.validFrom > day.value))

  /** The offers for the name of a product, the cheapest first. Screens ask for the same names over and over. */
  const offersFor = computed(() => {
    const find = offerFinder(current.value)
    const found = new Map<string, Offer[]>()
    return (name: string): Offer[] => {
      const known = found.get(name) ?? find(name)
      found.set(name, known)
      return known
    }
  })

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function take(offers: Offer[]) {
    items.value = offers
    loaded.value = true
    const local = db()
    if (local) await writeCached(local, ITEMS_KEY, offers)
  }

  /** The copy on the device is only of the whole list: a change made before it came is kept in memory. */
  async function takeEnded(offers: Offer[], whole = endedLoaded.value) {
    ended.value = offers
    if (!whole) return
    endedLoaded.value = true
    const local = db()
    if (local) await writeCached(local, ENDED_KEY, offers)
  }

  /** Things whose offers are over: what the device has at once, then what the server says. */
  async function loadEnded() {
    const local = db()
    if (!endedLoaded.value && local) {
      const stored = await readCached<Offer[]>(local, ENDED_KEY)
      if (stored && !endedLoaded.value) {
        const ids = new Set(ended.value.map(offer => offer.id))
        ended.value = [...stored.filter(offer => !ids.has(offer.id)), ...ended.value]
      }
    }
    try {
      await takeEnded((await unwrap(api.GET('/api/v1/offers/ended', { params: { query: { date: today.currentDate() } } }))).items, true)
    } catch {
      // Without a signal the copy stays: the products page has the offers that hold anyway.
    }
  }

  /** Changed offers in place of the old ones: one that is over among those over, the others among the offers. */
  async function replace(changed: Offer[]) {
    const ids = new Set(changed.map(offer => offer.id))
    const now = today.currentDate()
    const isOver = (offer: Offer) => offer.validTo < now
    await take([...items.value.filter(offer => !ids.has(offer.id)), ...changed.filter(offer => !isOver(offer))])
    await takeEnded([...ended.value.filter(offer => !ids.has(offer.id)), ...changed.filter(isOver)])
  }

  async function load() {
    errorKey.value = null
    day.value = today.currentDate()
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<Offer[]>(local, ITEMS_KEY)
      if (stored && !loaded.value) {
        items.value = stored
        loaded.value = true
      }
    }
    try {
      await take((await unwrap(api.GET('/api/v1/offers', { params: { query: { date: day.value } } }))).items)
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** Saves offers, new or changed. Repeating it with the same ids is safe. */
  async function save(entries: OffersInput['items']) {
    for (let at = 0; at < entries.length; at += MAX_OFFERS_AT_ONCE) {
      const { items: saved } = await unwrap(api.PUT('/api/v1/offers', { body: { items: entries.slice(at, at + MAX_OFFERS_AT_ONCE) } }))
      await replace(saved)
    }
  }

  /** As on the server, removing the last offer of a thing removes the thing from the products: the older offers over go with it. */
  async function remove(id: string) {
    const removed = all.value.find(offer => offer.id === id)
    await unwrap(api.DELETE('/api/v1/offers/{id}', { params: { path: { id } } }))
    const now = today.currentDate()
    const kind = removed && kindOf(removed)
    const goes = (offer: Offer) => offer.id === id || (removed !== undefined && offer.validTo < now && offer.validTo <= removed.validTo && kindOf(offer) === kind)
    await take(items.value.filter(offer => !goes(offer)))
    await takeEnded(ended.value.filter(offer => !goes(offer)))
  }

  /** Has the model read one page of a leaflet. Nothing is saved by it, on the server or here. */
  const read = (jpeg: string): Promise<LeafletPage> => unwrap(api.POST('/api/v1/offers/read', { body: { jpeg, date: today.currentDate() } }))

  /** Products an offer may be about, found by its name. */
  const similarTo = (id: string): Promise<SimilarProductList> => unwrap(api.GET('/api/v1/offers/{id}/products', { params: { path: { id } } }))

  /** Says which product an offer is about, or that it is none of those found (both null). */
  async function chooseProduct(id: string, body: OfferProductInput): Promise<Offer> {
    const offer = await unwrap(api.PUT('/api/v1/offers/{id}/product', { params: { path: { id } }, body }))
    await take(items.value.map(known => (known.id === id ? offer : known)))
    await takeEnded(ended.value.map(known => (known.id === id ? offer : known)))
    return offer
  }

  // ---- leaflets the server loads by itself ------------------------------------------------------

  const leaflets = ref<Leaflets | null>(null)

  async function loadLeaflets() {
    leaflets.value = await unwrap(api.GET('/api/v1/leaflets'))
  }

  async function saveLeaflets(settings: LeafletSettings) {
    leaflets.value = await unwrap(api.PUT('/api/v1/leaflets', { body: settings }))
  }

  function reset() {
    items.value = []
    ended.value = []
    leaflets.value = null
    loaded.value = false
    endedLoaded.value = false
    errorKey.value = null
  }

  return { items, ended, all, current, upcoming, offersFor, loaded, errorKey, load, loadEnded, save, remove, read, similarTo, chooseProduct, leaflets, loadLeaflets, saveLeaflets, reset }
})

export type OfferEntry = { id: string, offer: OfferInput }
