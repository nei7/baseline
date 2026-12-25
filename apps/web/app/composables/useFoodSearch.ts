/** The likeliest come first, and one more word finds the rest sooner than looking through them. */
const MOST_OF_SHOPS = 24

/**
 * Looking for a food: among those of the app and of the person, and in the shops and the leaflets, put together as one
 * answer. What is typed runs ahead of the answers, and only the last question counts. Without a signal it finds what
 * the device has.
 * @param withRecent whether what was eaten lately is there while nothing is typed.
 */
export function useFoodSearch({ withRecent }: { withRecent: boolean }) {
  const nutrition = useNutritionStore()
  const products = useProductsStore()
  const offers = useOffersStore()
  const today = useTodayStore()
  const api = useApi()

  const query = ref('')
  const answer = shallowRef(nothingFound())
  const searching = ref(false)

  const found = computed(() => {
    const { foods, products: theirs } = answer.value
    const sold = foods.flatMap(({ id }) => products.soldAs.get(id)?.product ?? [])
    return foundBy(answer.value, withOwn(products.own, theirs ? [...theirs, ...sold] : products.everything(), offers.day))
  })
  /** What is there is for no words: nothing was typed, or the answer to it has not come yet. */
  const isForNothing = computed(() => answer.value.words === '')

  let last: AbortController | null = null

  /** Nobody waits for anything any more. */
  function forget() {
    last?.abort()
    last = null
    answer.value = nothingFound()
    searching.value = false
  }

  function clear() {
    query.value = ''
    forget()
  }

  async function search() {
    const typed = query.value.trim()
    if (typed.length < LEAST_TYPED && !withRecent) return forget()
    last?.abort()
    const mine = last = new AbortController()
    const { signal } = mine
    const enough = setTimeout(() => mine.abort(), PATIENCE_MS)
    searching.value = true
    const fresh = await findFood(typed, {
      foods: (words, withShops) => nutrition.search(words, withShops, signal),
      products: words => unwrap(api.GET('/api/v1/shop-products', { params: { query: { date: today.currentDate(), q: words.slice(0, 100), order: 'match', once: 'true', limit: MOST_OF_SHOPS } }, signal })).catch(() => null)
    }, products.own)
    if (mine !== last) return
    // What only a shop sells stands with the shops: nobody sees it move there.
    await products.askFoods(fresh.foods.filter(food => isShopFood(food) && food.lastGrams === null).map(({ id }) => id), signal)
    clearTimeout(enough)
    if (mine !== last) return
    products.remember(fresh.products ?? [])
    answer.value = fresh
    searching.value = false
    // The others gain a picture and the way to their page when that comes.
    void products.askFoods(fresh.foods.filter(isShopFood).map(({ id }) => id))
  }
  watchDebounced(query, () => void search(), { debounce: 250 })
  onScopeDispose(() => last?.abort())

  return { query, answer, found, isForNothing, searching, search, clear }
}
