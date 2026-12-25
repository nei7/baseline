import { MOST_FOODS, type Offer, type ShopChainList, type ShopProduct, type ShopProductsLike } from '@baseline/shared'
import { deleteCached, localDb, readCached, writeCached } from '~/offline/db'

const MINE_KEY = 'products:mine'
const CHAINS_KEY = 'products:chains'
const SEEN_KEY = 'products:seen'
/** Where an earlier version kept all the products there were: several megabytes. */
const ALL_KEY = 'products:items'
/** The server looks through the shops once a week: going to a product and back does not ask again. */
const FRESH_MS = 10 * 60_000
/** How many of those looked at lately are kept. */
const MOST_SEEN = 300

/** What a food of the app is in the shops: one of the two. */
export interface Sold { product: ShopProduct | null, offer: Offer | null }

/**
 * What of the products of the shops is here. The server has tens of thousands of them, so these are those the offers
 * of the person and the prices they paid may be about, and those they have looked at lately. They are looked at in a
 * shop, without a signal, so a copy of both stays on the device. The list of them all is in the store of the shelf.
 */
export const useProductsStore = defineStore('products', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const offers = useOffersStore()
  const prices = usePricesStore()
  const shops = useShopsStore()
  const api = useApi()

  /** Those the person has something of their own to say about, and some that only may be. */
  const mine = shallowRef<readonly ShopProduct[]>([])
  /** Others that were on the screen, the last one at the end. */
  const seen = shallowRef<ReadonlyMap<string, ShopProduct>>(new Map())
  /** The chains there are products of, and how many. */
  const chains = shallowRef<ShopChainList['items']>([])
  const loaded = ref(false)
  /** Why the last answer did not come, as the key of a text; null when it came. What is here then is the copy on the device, or nothing. */
  const problem = ref<string | null>(null)

  /** Everything that is here as cards, with the things whose offers are over: they stay as products, with the last offer. */
  const cards = computed(() => {
    const ids = new Set(mine.value.flatMap(product => [product, ...twinsOf(product)]).map(({ id }) => id))
    return cardsOf([...mine.value, ...[...seen.value.values()].filter(({ id }) => !ids.has(id))], offers.all, prices.items, offers.day)
  })
  /** The person's own among all the products there are: on offer now, soon or before, or paid for. They stay as they are whatever is looked at. */
  const own = computed(() => cardsOf(mine.value, offers.all, prices.items, offers.day).filter(isOwn))

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  // ---- all that has come ------------------------------------------------------------------------

  /** By every number it has, so that a page opened from anywhere has something to show at once. */
  const got = new Map<string, ShopProduct>()
  function remember(products: readonly ShopProduct[]) {
    for (const product of products) for (const { id } of [product, ...twinsOf(product)]) got.set(id, product)
  }
  /** Also what was only found on the way to something else: to look through while the server does not answer. */
  const everything = (): ShopProduct[] => [...new Set(got.values())]

  const keepSeen = useDebounceFn(async () => {
    const local = db()
    if (local) await writeCached(local, SEEN_KEY, [...seen.value.values()])
  }, 1_000)

  /** Products that are on the screen now. The cards of the person are made anew only when one of theirs has changed. */
  function look(products: readonly ShopProduct[]) {
    remember(products)
    const now = new Map(products.map(product => [product.id, product]))
    const theirs = mine.value.map((product) => {
      const its = now.get(product.id)
      now.delete(product.id)
      return its && JSON.stringify(its) !== JSON.stringify(product) ? its : product
    })
    if (theirs.some((product, at) => product !== mine.value[at])) mine.value = theirs
    if (now.size === 0) return
    seen.value = new Map([...[...seen.value].filter(([id]) => !now.has(id)), ...now].slice(-MOST_SEEN))
    void keepSeen()
  }

  function forget(id: string) {
    const isOther = (product: ShopProduct) => ![product, ...twinsOf(product)].some(one => one.id === id)
    got.delete(id)
    mine.value = mine.value.filter(isOther)
    seen.value = new Map([...seen.value].filter(([, product]) => isOther(product)))
    void keepSeen()
  }

  // ---- those of the person ----------------------------------------------------------------------

  const answers = answersOf<readonly ShopProduct[]>()
  let freshAt = 0
  /** Some page needs them. */
  let isWanted = false
  /** The offers the last answer knows of. */
  let about: ReadonlySet<string> = new Set()

  /** What the device has at once, then what the server says when it answers. */
  async function load() {
    isWanted = true
    const local = db()
    if (!loaded.value && local) {
      const [theirs, last, known] = await Promise.all([readCached<ShopProduct[]>(local, MINE_KEY), readCached<ShopProduct[]>(local, SEEN_KEY), readCached<ShopChainList['items']>(local, CHAINS_KEY), deleteCached(local, ALL_KEY)])
      if (!loaded.value && theirs) {
        remember([...theirs, ...last ?? []].filter(({ id }) => !got.has(id)))
        mine.value = theirs
        seen.value = new Map([...(last ?? []).map(product => [product.id, product] as const), ...seen.value])
        chains.value = known ?? []
        loaded.value = true
      }
    }
    if (Date.now() - freshAt < FRESH_MS) return
    try {
      const [theirs, all] = await Promise.all([
        answers.ask(async () => (await unwrap(api.GET('/api/v1/shop-products/mine', { params: { query: { date: today.currentDate() } } }))).items),
        unwrap(api.GET('/api/v1/shop-products/chains'))
      ])
      remember(theirs)
      mine.value = theirs
      chains.value = all.items
      loaded.value = true
      problem.value = null
      freshAt = Date.now()
      about = new Set(offers.all.map(({ id }) => id))
      if (local) await Promise.all([writeCached(local, MINE_KEY, theirs), writeCached(local, CHAINS_KEY, all.items)])
    } catch (error) {
      problem.value = problemMessageKey(error)
    }
  }

  function askAgain() {
    if (!isWanted) return
    answers.changed()
    freshAt = 0
    void load()
  }

  /** What was noted down just now may be about a product only looked at before: from now on that is one of the person's too. */
  function adopt() {
    const ids = new Set(mine.value.map(({ id }) => id))
    const theirs = cards.value.filter(isOwn).flatMap(({ product }) => (product && !ids.has(product.id) ? [product] : []))
    if (theirs.length > 0) mine.value = [...mine.value, ...theirs]
  }

  prices.$onAction(({ name, after }) => {
    if (name === 'save') after(adopt)
  })
  offers.$onAction(({ name, after }) => {
    if (name !== 'save' && name !== 'chooseProduct') return
    after(() => {
      adopt()
      // Or about one that has never been here.
      askAgain()
    })
  })
  // The server reads leaflets by itself too, so offers come that the last answer knows nothing of.
  watchDebounced(() => offers.all, (all) => {
    if (freshAt > 0 && all.some(({ id }) => !about.has(id))) askAgain()
  }, { debounce: 300 })

  // ---- by what somebody asks about --------------------------------------------------------------

  /**
   * The product whose page is open. What is known of it is there at once, and the server is asked all the same.
   * @returns whether there is one.
   */
  async function open(id: string): Promise<boolean> {
    const known = got.get(id)
    if (known) look([known])
    try {
      const product = await unwrap(api.GET('/api/v1/shop-products/{id}', { params: { path: { id } } }))
      // When nothing has changed, neither has the page.
      if (JSON.stringify(product) !== JSON.stringify(known)) look([product])
      return true
    } catch (error) {
      if (!(error instanceof ApiProblem) || error.code !== 'not_found') throw error
      forget(id)
      return false
    }
  }

  /** What is like a thing in all the chains. It is looked at on one page, so nothing of it is kept on the device. */
  async function likeOf(card: ShelfCard): Promise<ShopProductsLike> {
    const like = await unwrap(api.GET('/api/v1/shop-products/like', { params: { query: likeQuestionOf(card) } }))
    remember([...like.same, ...like.namesakes, ...like.alike])
    return like
  }

  /** What shops sell of the foods somebody has asked about. */
  const ofFoods = shallowRef<readonly ShopProduct[]>([])
  const askedAbout = new Set<string>()
  /** Asks what some foods are in the shops, about each of them once. Without an answer they are only foods. */
  async function askFoods(foodIds: readonly string[], signal?: AbortSignal) {
    const wanted = [...new Set(foodIds)].filter(id => !askedAbout.has(id))
    if (wanted.length > 0 && !shops.loaded) void shops.load()
    for (let at = 0; at < wanted.length; at += MOST_FOODS) {
      const some = wanted.slice(at, at + MOST_FOODS)
      for (const id of some) askedAbout.add(id)
      try {
        const { items } = await unwrap(api.POST('/api/v1/shop-products/of-foods', { body: { foodIds: some }, signal }))
        remember(items)
        ofFoods.value = [...ofFoods.value, ...items]
      } catch {
        for (const id of some) askedAbout.delete(id)
      }
    }
  }

  /** What a food of the app is in the shops: their own product, of several chains that of most use, or what the person said an offer is about. By the id of the food. */
  const soldAs = computed(() => {
    const said = offers.all.flatMap(offer => (offer.matched?.by === 'person' && offer.matched.foodId ? [[offer.matched.foodId, { product: null, offer }] as const] : []))
    const products = [...ofFoods.value, ...mine.value, ...seen.value.values()].sort(byUse(new Set(shops.chains.map(chainOf)), offers.day))
    // Of several for one food the last one stays.
    return new Map<string, Sold>([...said, ...byFood(products.reverse()).map(([foodId, product]) => [foodId, { product, offer: null }] as const)])
  })

  function reset() {
    mine.value = []
    seen.value = new Map()
    chains.value = []
    ofFoods.value = []
    got.clear()
    askedAbout.clear()
    about = new Set()
    loaded.value = false
    problem.value = null
    freshAt = 0
    isWanted = false
  }

  return { mine, chains, loaded, problem, cards, own, soldAs, load, look, remember, everything, open, likeOf, askFoods, reset }
})
