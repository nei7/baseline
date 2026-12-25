<script setup lang="ts">
/** What waits on the shopping list, about how much it costs, and what is picked to cook from: always at hand below the products. */
defineProps<{
  /** The meal creator is what is open, so there is no need to lead there. */
  creating: boolean
}>()

const { t } = useI18n()
const shopping = useShoppingStore()
const prices = usePricesStore()
const meals = useMealsStore()

const toBuy = computed(() => shopping.items.filter(item => !item.done))
/** Which list it is, once there are more than one. */
const listName = computed(() => (shopping.lists.length === 0 ? null : (shopping.lists.find(({ id }) => id === shopping.current)?.name ?? t('shopping.lists.main'))))
const cost = useCost(
  () => toBuy.value.map(({ name }) => name),
  () => {
    const { gr, items } = prices.split(toBuy.value)
    return { price: formatPrice(gr), n: items.size, all: toBuy.value.length }
  },
  () => shopping.current
)
const costText = computed(() => {
  if (prices.chains.length === 0) return null
  if (!cost.value) return t('costs.counting')
  const { price, n, all } = cost.value
  if (n === 0) return null
  return n === all ? t('products.bar.cost', { price }) : t('products.bar.costOfSome', { price, n, all })
})
</script>

<template>
  <!-- On a phone above the tab bar of the app. -->
  <section
    v-if="toBuy.length > 0 || (meals.picked.length > 0 && !creating)"
    :aria-label="t('products.bar.title')"
    class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-default bg-default/95 px-4 py-2.5 shadow-lg backdrop-blur lg:bottom-4"
  >
    <p
      v-if="toBuy.length > 0"
      class="min-w-0 text-sm tabular-nums"
    >
      <span
        v-if="listName"
        class="block truncate text-muted"
      >{{ listName }}</span>
      <span class="block font-medium text-highlighted">{{ t('products.bar.items', { n: toBuy.length }, toBuy.length) }}</span>
      <span
        v-if="costText"
        class="block text-muted"
      >{{ costText }}</span>
    </p>
    <div class="ml-auto flex flex-wrap gap-2">
      <UButton
        v-if="meals.picked.length > 0 && !creating"
        :to="{ path: '/nutrition/products', query: { tab: 'meals' } }"
        :label="t('products.bar.cook', { n: meals.picked.length })"
        icon="i-lucide-chef-hat"
        :color="toBuy.length > 0 ? 'neutral' : 'primary'"
        :variant="toBuy.length > 0 ? 'outline' : 'solid'"
      />
      <UButton
        v-if="toBuy.length > 0"
        to="/nutrition/shopping"
        :label="t('products.bar.open')"
        icon="i-lucide-shopping-basket"
      />
    </div>
  </section>
</template>
