<script setup lang="ts">
/** The products of the shops, on offer or not, with the shopping list at hand. */
definePageMeta({ wide: true })

const { t } = useI18n()
const store = useProductsStore()
const offers = useOffersStore()
const prices = usePricesStore()
const shops = useShopsStore()
const shopping = useShoppingStore()

useHead({ title: () => `${t('products.title')} · ${t('app.name')}` })

onMounted(() => {
  void store.load()
  void offers.load()
  // Only for the words on the button: without it the button still leads there.
  void offers.loadLeaflets().catch(() => undefined)
  void prices.load()
  void shops.load()
  void shopping.load()
})

const shelf = useTemplateRef('shelf')

const byItself = computed(() => (offers.leaflets?.settings.on ? t('offers.auto.onEvery', { n: offers.leaflets.settings.everyDays }, offers.leaflets.settings.everyDays) : t('offers.auto.title')))
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('products.title')"
      :description="t('products.lead')"
    />

    <div class="grid gap-5">
      <ButtonRow>
        <UButton
          to="/nutrition/offers/new"
          :label="t('offers.fromLeaflet')"
          icon="i-lucide-newspaper"
          color="neutral"
          variant="outline"
        />
        <UButton
          :label="t('offers.byHand')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          @click="shelf?.edit(null)"
        />
        <UButton
          to="/nutrition/offers/auto"
          :label="byItself"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
        />
        <UButton
          to="/nutrition/shops"
          :label="t('shops.title')"
          icon="i-lucide-store"
          color="neutral"
          variant="outline"
        />
      </ButtonRow>

      <ProductShelf ref="shelf" />
    </div>

    <BasketBar />
  </div>
</template>
