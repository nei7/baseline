<script setup lang="ts">
/** The products of the shops, on offer or not, with the shopping list at hand; and what to cook out of them. */
definePageMeta({
  wide: true,
  // From a product the page goes back by itself to where it was left: the router does that only for the back button of the browser.
  scrollToTop: (_to, from) => !from.path.startsWith('/nutrition/products/')
})

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const products = useProductsStore()
const list = useShelfStore()
const offers = useOffersStore()
const prices = usePricesStore()
const shops = useShopsStore()
const shopping = useShoppingStore()
const meals = useMealsStore()
const { problem, refresh } = useProductLists({ ask: list.ask, problem: () => list.problem })

onMounted(() => {
  void products.load()
  void list.ask()
  void offers.load()
  // Things that were on offer stay here as products. Otherwise only the page of one asks for them.
  void offers.loadEnded()
  // Only for the words on the button: without it the button still leads there.
  void offers.loadLeaflets().catch(() => undefined)
  void prices.load()
  void shops.load()
  void shopping.load()
  void meals.load()
})

type Tab = 'shelf' | 'meals'
const tab = computed<Tab>({
  get: () => (route.query.tab === 'meals' ? 'meals' : 'shelf'),
  set: value => void router.replace({ query: value === 'meals' ? { tab: value } : {} })
})
const tabs = computed(() => [
  { label: t('products.title'), value: 'shelf' as const },
  { label: t('mealCreator.title'), value: 'meals' as const, badge: meals.picked.length || undefined }
])

// The card a product was opened with is where it was, whichever way led back. The meals begin at the top.
onBeforeRouteLeave(({ path }) => {
  list.place = path.startsWith('/nutrition/products/') ? window.scrollY : 0
})
onMounted(() => window.scrollTo(0, tab.value === 'shelf' ? list.place : 0))

// Below `tab`: opened by its address, the page needs its title at once.
useHead({ title: () => `${tab.value === 'meals' ? t('mealCreator.title') : t('products.title')} · ${t('app.name')}` })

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
      <UTabs
        v-model="tab"
        :items="tabs"
        :content="false"
        class="w-full sm:max-w-md"
      />
      <ButtonRow v-if="tab === 'shelf'">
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

      <!-- Coming back from the meals finds the shelf as it was left, with everything that was unfolded. -->
      <KeepAlive>
        <ProductShelf
          v-if="tab === 'shelf'"
          ref="shelf"
          :problem="problem"
          :refresh="refresh"
        />
        <MealCreator
          v-else
          @choose="tab = 'shelf'"
        />
      </KeepAlive>
    </div>

    <BasketBar :creating="tab === 'meals'" />
  </div>
</template>
