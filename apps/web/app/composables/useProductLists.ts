/**
 * The lists that the products are put together of, for the pages that show them: what the shops
 * sell, the offers that hold and those over, and the prices of the person.
 */
export function useProductLists() {
  const store = useProductsStore()
  const offers = useOffersStore()
  const prices = usePricesStore()

  /** Why one of them did not come, as the key of a text. What is shown then is the copy on the device, or nothing. */
  const problem = computed(() => store.problem ?? offers.problem ?? offers.endedProblem)

  /** All of them anew. What is on the screen stays there until the answers come. */
  async function refresh() {
    await Promise.all([store.load(), offers.refresh(), prices.load()])
  }

  /** For a page: one left open over night is not of today, and what did not come may come once there is a connection. */
  function keepFresh() {
    useEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') void refresh()
    })
    useEventListener(window, 'online', () => void refresh())
  }

  return { problem, refresh, keepFresh }
}
