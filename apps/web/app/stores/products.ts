import type { Offer, ShopProduct, ShopProductList } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'products:items'
/** The server looks through the shops once a week, and the list is long: going to a product and back does not ask again. */
const FRESH_MS = 10 * 60_000
/** How many cards are shown at first, and with every "more": there are well over a thousand. */
export const SHELF_STEP = 48

/**
 * What the shops sell, and the offers, as cards of one page. They are looked at in a shop,
 * without a signal, so a copy stays on the device. The products are the same for everybody on
 * the server; the offers and the prices paid are the person's own.
 */
export const useProductsStore = defineStore('products', () => {
  const session = useSessionStore()
  const offers = useOffersStore()
  const prices = usePricesStore()
  const api = useApi()

  /** Over a thousand, and never changed one by one. */
  const items = shallowRef<ShopProduct[]>([])
  /** The day the sites of the shops were last looked through. */
  const asOf = ref<string | null>(null)
  const loaded = ref(false)
  /** Why the last answer did not come, as the key of a text; null when it came. What is here then is the copy on the device, or nothing. */
  const problem = ref<string | null>(null)
  /** How the page was narrowed down, kept for coming back from the list. */
  const filters = reactive(noFilters())
  /** How many cards are unfolded, for coming back to the same place. */
  const count = ref(SHELF_STEP)
  watch(filters, () => (count.value = SHELF_STEP))
  /** How far down the page was when a product was opened from it. */
  const place = ref(0)
  let freshAt = 0

  /** With the things whose offers are over: they stay as products, with the last offer. */
  const cards = computed(() => cardsOf(items.value, offers.all, prices.items, offers.day))

  /** What a food of the app is in the shops: their own product, or what the person said an offer is about. By the id of the food, without making the cards, which takes a phone a while. */
  const soldAs = computed(() => {
    const sold = new Map<string, Sold>()
    for (const offer of offers.all) if (offer.matched?.by === 'person' && offer.matched.foodId) sold.set(offer.matched.foodId, { product: null, offer })
    for (const product of items.value) for (const { foodId } of [product, ...twinsOf(product)]) if (foodId) sold.set(foodId, { product, offer: null })
    return sold
  })

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  function take(list: ShopProductList) {
    items.value = list.items
    asOf.value = list.asOf
    loaded.value = true
  }

  /** What the device has at once, then what the server says when it answers. */
  async function load() {
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<ShopProductList>(local, ITEMS_KEY)
      if (stored && !loaded.value) take(stored)
    }
    if (Date.now() - freshAt < FRESH_MS) return
    try {
      const list = await unwrap(api.GET('/api/v1/shop-products'))
      problem.value = null
      take(list)
      freshAt = Date.now()
      if (local) await writeCached(local, ITEMS_KEY, list)
    } catch (error) {
      problem.value = problemMessageKey(error)
    }
  }

  function reset() {
    items.value = []
    asOf.value = null
    loaded.value = false
    problem.value = null
    freshAt = 0
    count.value = SHELF_STEP
    place.value = 0
    Object.assign(filters, noFilters())
  }

  return { items, asOf, loaded, problem, filters, count, place, cards, soldAs, load, reset }
})

/** One of the two. */
export interface Sold { product: ShopProduct | null, offer: Offer | null }
