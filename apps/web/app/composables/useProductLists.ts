import type { MaybeRefOrGetter } from 'vue'

/**
 * The lists that a page of products is put together of: what of the shops concerns the person, the offers that hold and
 * those over, and the prices they paid.
 * @param page what the page asks the server for besides, and why that did not come.
 */
export function useProductLists(page: { ask: () => Promise<unknown>, problem: MaybeRefOrGetter<string | null> }) {
  const products = useProductsStore()
  const offers = useOffersStore()
  const prices = usePricesStore()

  /** Why one of them did not come, as the key of a text. What is shown then is the copy on the device, or nothing. */
  const problem = computed(() => products.problem ?? offers.problem ?? offers.endedProblem ?? toValue(page.problem))

  /** All of them anew. What is on the screen stays there until the answers come. */
  async function refresh() {
    await Promise.all([products.load(), offers.refresh(), prices.load(), page.ask()])
  }

  // A page left open over night is not of today, and what did not come may come once there is a connection.
  useEventListener(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh()
  })
  useEventListener(window, 'online', () => void refresh())

  return { problem, refresh }
}
