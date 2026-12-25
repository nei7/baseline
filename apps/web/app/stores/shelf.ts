import type { LocalDate, ShopProduct } from '@baseline/shared'

/** How many cards are shown at first, and with every "more". */
export const SHELF_STEP = 48

interface Question { filters: ShelfFilters, date: LocalDate }

/** The server has not said anything yet. */
const NOTHING_YET: Part<ShopProduct> = { items: [], total: 0, elsewhere: {}, given: 0, whole: false }

/**
 * The page of products as it was left, so that coming back from one of them finds the same place in the same list: what
 * is looked for, how far the list was unfolded and what the server has of it. The server puts tens of thousands of products
 * in order and gives them part by part, and the person's own cards come between them here (putAmong). Without a signal
 * the list is made of what the device has.
 */
export const useShelfStore = defineStore('shelf', () => {
  const today = useTodayStore()
  const products = useProductsStore()
  const api = useApi()

  /** What is looked for. The list follows when there is an answer to it. */
  const filters = reactive(noFilters())
  /** How many cards are unfolded. */
  const count = ref(SHELF_STEP)
  /** How far down the page was when a product was opened from it. */
  const place = ref(0)
  /** What is on the screen, and what of it the server has; null where it did not answer. */
  const shown = shallowRef<Question & { served: Part<ShopProduct> | null } | null>(null)
  /** Another list is on its way, or more of this one. */
  const searching = ref(false)
  const growing = ref(false)
  /** Why the last answer did not come, as the key of a text; null when it came. */
  const problem = ref<string | null>(null)

  /** The chains there is anything of, the largest first. A card of the person that is about no product counts too. */
  const chains = computed(() => {
    const things = new Map(products.chains.map(chain => [chain.chain, chain.products]))
    const others = things.size > 0 ? products.own.filter(({ product }) => product === null) : products.cards
    for (const { chain } of others) things.set(chainOf(chain), (things.get(chainOf(chain)) ?? 0) + 1)
    return [...things].map(([chain, count]) => ({ chain, count })).sort((a, b) => b.count - a.count || a.chain.localeCompare(b.chain, 'pl'))
  })
  /** What is looked for, but for a chain there is nothing of any more: that narrows nothing. */
  const wanted = computed<ShelfFilters>(() => {
    const known = new Set(chains.value.map(({ chain }) => chain))
    return { ...filters, query: filters.query.trim(), chains: filters.chains.filter(chain => known.has(chain)), claims: [...filters.claims] }
  })

  const parts = partsOf<Question, ShopProduct>(({ filters: its, date }, offset, signal) =>
    // Only the person has offers, and all of those are here.
    its.onOffer
      ? Promise.resolve({ items: [], total: 0, elsewhere: {} })
      : unwrap(api.GET('/api/v1/shop-products', { params: { query: { ...questionOf(its, date), offset, limit: SHELF_STEP } }, signal }))
  )

  /** As many parts as it takes to have so many cards; null when another list was asked for meanwhile. */
  async function partsFor(question: Question, before: Part<ShopProduct> | null, least: number): Promise<Part<ShopProduct> | null> {
    let part = before ?? await parts.first(question)
    while (part && !part.whole && putAmong(products.own, part, question.filters, question.date).cards.length < least) part = await parts.next(question, part)
    return part
  }

  const list = computed((): { cards: ShelfCard[], total: number } => {
    if (!shown.value) return { cards: [], total: 0 }
    const { filters: its, date, served } = shown.value
    if (served) return putAmong(products.own, served, its, date)
    const cards = chosenCards(products.cards, its)
    return { cards, total: cards.length }
  })
  const cards = computed(() => list.value.cards.slice(0, count.value))
  /** In how many other chains the thing on a card is, as far as the server has said. */
  const alsoIn = ({ product }: ShelfCard): number => (product && shown.value?.served?.elsewhere[product.id]) ?? 0
  /** How many there are in all; null while nobody knows. */
  const total = computed(() => (shown.value === null || shown.value.served === NOTHING_YET ? null : list.value.total))
  const hasMore = computed(() => total.value !== null && (list.value.cards.length > count.value || shown.value!.served?.whole === false))

  /** The last question that was not lost. */
  let asked: string | null = null

  /** Asks for the list of what is looked for now, unless it is here. What is on the screen stays until there is an answer. */
  async function ask() {
    const question = { filters: wanted.value, date: today.currentDate() }
    const its = JSON.stringify(question)
    if (its === asked) return
    asked = its
    const isSame = shown.value !== null && JSON.stringify(shown.value.filters) === JSON.stringify(question.filters)
    // Offers stand in front of everything the server has: they need not wait for it.
    shown.value ??= { ...question, served: NOTHING_YET }
    const show = (served: Part<ShopProduct> | null) => {
      if (!isSame) count.value = SHELF_STEP
      shown.value = { ...question, served }
    }
    searching.value = true
    try {
      const served = await partsFor(question, null, isSame ? count.value : 0)
      if (!served) return
      show(served)
      products.look(served.items)
      problem.value = null
    } catch (error) {
      asked = null
      problem.value = problemMessageKey(error)
      // The list that is on the screen is better than what the device can make of it.
      if (!isSame || !shown.value.served || shown.value.served === NOTHING_YET) show(null)
    }
    searching.value = false
  }

  /** Unfolds more of the list. Throws when the rest does not come: what is here is unfolded then. */
  async function more() {
    // The list is about to be another one, or longer.
    if (!shown.value || searching.value || growing.value) return
    count.value += SHELF_STEP
    const { served, ...question } = shown.value
    if (!served) return
    growing.value = true
    try {
      const grown = await partsFor(question, served, count.value)
      if (!grown || grown === served) return
      shown.value = { ...question, served: grown }
      products.look(grown.items.slice(served.items.length))
    } catch (error) {
      count.value = Math.max(SHELF_STEP, Math.min(count.value, list.value.cards.length))
      throw error
    } finally {
      growing.value = false
    }
  }

  function reset() {
    parts.stop()
    Object.assign(filters, noFilters())
    count.value = SHELF_STEP
    place.value = 0
    shown.value = null
    searching.value = false
    problem.value = null
    asked = null
  }

  return { filters, wanted, chains, shown, cards, alsoIn, total, hasMore, place, searching, growing, problem, ask, more, reset }
})
