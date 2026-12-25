/**
 * What things cost, without jumping about: worked out once the prices of all of them are here, and until then as it was.
 * @param names of the things, as they stand on the list or in the recipe.
 * @param work the cost, out of the prices there are.
 * @param of what they are for. The cost of another list says nothing of this one.
 * @returns null while nobody knows it yet.
 */
export function useCost<Cost>(names: () => readonly string[], work: () => Cost, of: () => unknown = () => null) {
  const prices = usePricesStore()
  const shops = useShopsStore()

  const cost = shallowRef<Cost | null>(null)
  watch(of, () => (cost.value = null))
  watch(names, all => prices.askNames(all), { immediate: true })
  watchEffect(() => {
    if (prices.isKnown(names())) cost.value = work()
  })
  onMounted(() => {
    if (!shops.loaded) void shops.load()
    void prices.ensure()
  })

  return cost
}
