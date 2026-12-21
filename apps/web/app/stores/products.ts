import type { ShopProduct, ShopProductList } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'products:items'

/**
 * What the shops sell, and the offers, as cards of one page. They are looked at in a shop,
 * without a signal, so a copy stays on the device. The products are the same for everybody on
 * the server; the offers and the prices paid are the person's own.
 */
export const useProductsStore = defineStore('products', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const offers = useOffersStore()
  const prices = usePricesStore()
  const api = useApi()

  /** Over a thousand, and never changed one by one. */
  const items = shallowRef<ShopProduct[]>([])
  /** The day the sites of the shops were last looked through. */
  const asOf = ref<string | null>(null)
  const loaded = ref(false)
  /** How the page was narrowed down, kept for coming back from the list. */
  const filters = reactive(noFilters())

  /** With the things whose offers are over: they stay as products, with the last offer. */
  const cards = computed(() => cardsOf(items.value, offers.all, prices.items, today.currentDate()))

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
    try {
      const list = await unwrap(api.GET('/api/v1/shop-products'))
      take(list)
      if (local) await writeCached(local, ITEMS_KEY, list)
    } catch {
      // Without a signal the copy stays, and without a copy there are still the offers.
    }
  }

  function reset() {
    items.value = []
    asOf.value = null
    loaded.value = false
    Object.assign(filters, noFilters())
  }

  return { items, asOf, loaded, filters, cards, load, reset }
})
