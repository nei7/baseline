import { type LeafletPage, type LeafletSettings, type Leaflets, MAX_OFFERS_AT_ONCE, type Offer, type OfferInput, type OfferProductInput, type OffersInput, type SimilarProductList, isValidOn, offerFinder } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'offers:items'

/**
 * Offers of shops. They are looked at in a shop, without a signal, so a copy stays on the device
 * and which of them fit the list is worked out here. They are noted down at home: saving needs
 * the server.
 */
export const useOffersStore = defineStore('offers', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const api = useApi()

  const items = ref<Offer[]>([])
  const loaded = ref(false)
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
      const ids = new Set(saved.map(offer => offer.id))
      await take([...items.value.filter(offer => !ids.has(offer.id)), ...saved])
    }
  }

  async function remove(id: string) {
    await unwrap(api.DELETE('/api/v1/offers/{id}', { params: { path: { id } } }))
    await take(items.value.filter(offer => offer.id !== id))
  }

  /** Has the model read one page of a leaflet. Nothing is saved by it, on the server or here. */
  const read = (jpeg: string): Promise<LeafletPage> => unwrap(api.POST('/api/v1/offers/read', { body: { jpeg, date: today.currentDate() } }))

  /** Products an offer may be about, found by its name. */
  const similarTo = (id: string): Promise<SimilarProductList> => unwrap(api.GET('/api/v1/offers/{id}/products', { params: { path: { id } } }))

  /** Says which product an offer is about, or that it is none of those found (both null). */
  async function chooseProduct(id: string, body: OfferProductInput): Promise<Offer> {
    const offer = await unwrap(api.PUT('/api/v1/offers/{id}/product', { params: { path: { id } }, body }))
    await take(items.value.map(known => (known.id === id ? offer : known)))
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
    leaflets.value = null
    loaded.value = false
    errorKey.value = null
  }

  return { items, current, upcoming, offersFor, loaded, errorKey, load, save, remove, read, similarTo, chooseProduct, leaflets, loadLeaflets, saveLeaflets, reset }
})

export type OfferEntry = { id: string, offer: OfferInput }
