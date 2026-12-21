<script setup lang="ts">
/** What waits on the shopping list and about how much it costs, always at hand below the products. */
const { t } = useI18n()
const shopping = useShoppingStore()
const prices = usePricesStore()

const toBuy = computed(() => shopping.items.filter(item => !item.done))
const split = computed(() => prices.split(toBuy.value))
const cost = computed(() => {
  const { gr, items } = split.value
  const [n, all, price] = [items.size, toBuy.value.length, formatPrice(gr)]
  if (n === 0) return null
  return n === all ? t('products.bar.cost', { price }) : t('products.bar.costOfSome', { price, n, all })
})
</script>

<template>
  <!-- On a phone above the tab bar of the app. -->
  <section
    v-if="toBuy.length > 0"
    :aria-label="t('shopping.title')"
    class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-6 flex items-center justify-between gap-3 rounded-lg border border-default bg-default/95 px-4 py-2.5 shadow-lg backdrop-blur lg:bottom-4"
  >
    <p class="min-w-0 text-sm tabular-nums">
      <span class="block font-medium text-highlighted">{{ t('products.bar.items', { n: toBuy.length }, toBuy.length) }}</span>
      <span
        v-if="cost"
        class="block text-muted"
      >{{ cost }}</span>
    </p>
    <UButton
      to="/nutrition/shopping"
      :label="t('products.bar.open')"
      icon="i-lucide-shopping-basket"
      class="shrink-0"
    />
  </section>
</template>
