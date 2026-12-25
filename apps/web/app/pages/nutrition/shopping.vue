<script setup lang="ts">
import { AISLES, type ShoppingItem, type Split, aisleOf, kitchenName } from '@baseline/shared'

/**
 * The shopping lists, one at a time: in the order of a shop or split between shops, with what it costs. What is
 * in the basket moves to the end.
 */
const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useShoppingStore()
const offers = useOffersStore()
const prices = usePricesStore()
const shops = useShopsStore()
const outbox = useOutbox()
const { amountText } = useKitchenText()

useHead({ title: () => `${t('shopping.title')} · ${t('app.name')}` })

/** The list the address names, such as from "Otwórz listę"; without one, the one that was open last. */
async function openAsked() {
  await store.load()
  const { list } = route.query
  if (typeof list === 'string') await store.open(list)
}

onMounted(() => {
  outbox.listen()
  void openAsked()
  void offers.load()
  void shops.load()
  void prices.load()
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  void store.load()
  void offers.load()
  void prices.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const toBuy = computed(() => store.items.filter(item => !item.done))
const inBasket = computed(() => store.items.filter(item => item.done))

const cost = useCost(
  () => toBuy.value.map(({ name }) => name),
  () => ({ split: prices.split(toBuy.value), totals: prices.costs(toBuy.value), all: toBuy.value.length }),
  () => store.current
)
const NOWHERE: Split = { gr: 0, chains: [], items: new Map(), missing: [] }
/** Where each thing is cheapest in the shops compared. */
const split = computed(() => cost.value?.split ?? NOWHERE)
const costOf = (item: ShoppingItem) => (prices.chains.length > 0 ? split.value.items.get(item.id) : undefined)
/** A price outside an offer: an offer already stands at the item, with its name from the leaflet. */
const regularCost = (item: ShoppingItem) => {
  const cost = costOf(item)
  return cost?.found.kind === 'regular' ? cost : undefined
}
const order = ref<'aisle' | 'shop'>('aisle')
const byShop = computed(() => order.value === 'shop' && split.value.chains.length > 0)
const orderItems = computed(() => [
  { label: t('costs.byAisle'), value: 'aisle' as const },
  { label: t('costs.byShop'), value: 'shop' as const }
])

const groups = computed(() => [
  ...(byShop.value
    ? [
        ...split.value.chains.map(({ chain }) => ({ key: `chain:${chain}`, title: chain, items: toBuy.value.filter(item => split.value.items.get(item.id)?.found.chain === chain) })),
        { key: 'unpriced', title: t('costs.unpriced'), items: toBuy.value.filter(item => !split.value.items.has(item.id)) }
      ]
    : AISLES.map(aisle => ({ key: aisle, title: t(`shopping.aisles.${aisle}`), items: toBuy.value.filter(item => aisleOf(item) === aisle) }))),
  { key: 'basket', title: t('shopping.basket'), items: inBasket.value }
].filter(group => group.items.length > 0))

// ---- the price of a thing in the basket ---------------------------------------------------------

const pricing = ref<ShoppingItem | null>(null)
const pricingOpen = computed({
  get: () => pricing.value !== null,
  set: (open) => {
    if (!open) pricing.value = null
  }
})
const pricingChain = computed(() => (pricing.value ? (prices.split([pricing.value]).items.get(pricing.value.id)?.found.chain ?? null) : null))

const typed = ref('')

function add() {
  const name = typed.value.trim()
  if (name === '') return
  typed.value = ''
  void store.add(name)
}

// ---- taking it along as text ------------------------------------------------------------------

const { copy, copied } = useClipboard({ legacy: true })
const line = (item: ShoppingItem) => {
  const amount = amountText(item)
  return amount === '' ? `- ${item.name}` : `- ${item.name}: ${amount}`
}
const copyList = () => copy(groups.value.filter(group => group.key !== 'basket').flatMap(group => group.items.map(line)).join('\n'))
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
      :title="t('shopping.title')"
      :description="t('shopping.lead')"
    />

    <div class="grid gap-5">
      <ShoppingLists v-if="store.loaded" />

      <form
        class="flex gap-2"
        novalidate
        @submit.prevent="add"
      >
        <UInput
          v-model="typed"
          :placeholder="t('shopping.add')"
          :aria-label="t('shopping.add')"
          maxlength="120"
          autocomplete="off"
          enterkeyhint="done"
          class="min-w-0 flex-1"
        />
        <UButton
          type="submit"
          icon="i-lucide-plus"
          :label="t('shopping.addButton')"
        />
      </form>

      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
      />
      <USkeleton
        v-else-if="!store.loaded"
        class="h-40 rounded-lg"
      />
      <p
        v-else-if="store.items.length === 0"
        class="text-sm text-muted"
      >
        {{ t('shopping.empty') }}
      </p>

      <ShoppingCost
        v-if="store.loaded && toBuy.length > 0"
        :cost="cost"
      />

      <UTabs
        v-if="store.loaded && split.chains.length > 0 && prices.chains.length > 0"
        v-model="order"
        :items="orderItems"
        :content="false"
        :aria-label="t('costs.order')"
        size="sm"
      />

      <section
        v-for="group in groups"
        :key="group.key"
        :aria-label="group.title"
      >
        <h2 class="text-sm font-medium text-muted">
          {{ group.title }}
        </h2>
        <ul class="mt-1 divide-y divide-default">
          <li
            v-for="item in group.items"
            :key="item.id"
          >
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
                :aria-pressed="item.done"
                :aria-label="item.done ? t('shopping.putBack', { name: item.name }) : t('shopping.take', { name: item.name })"
                @click="store.setDone(item, !item.done)"
              >
                <span
                  class="flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                  :class="item.done ? 'border-primary bg-primary text-inverted' : 'border-accented text-transparent'"
                  aria-hidden="true"
                >
                  <UIcon
                    name="i-lucide-check"
                    class="size-4"
                  />
                </span>
                <span class="min-w-0">
                  <span
                    class="block"
                    :class="item.done ? 'text-muted line-through decoration-1' : 'text-highlighted'"
                  >{{ item.name }}</span>
                  <span
                    v-if="item.grams !== null || item.measure"
                    class="block text-sm text-muted tabular-nums"
                  >{{ amountText(item) }}</span>
                </span>
              </button>
              <UButton
                v-if="item.done"
                icon="i-lucide-receipt"
                color="neutral"
                variant="ghost"
                :aria-label="t('price.ask', { name: item.name })"
                @click="pricing = item"
              />
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                :aria-label="t('shopping.remove', { name: item.name })"
                @click="store.remove([item.id])"
              />
            </div>
            <div
              v-if="!item.done && (regularCost(item) || offers.offersFor(kitchenName(item.name)).length > 0)"
              class="grid gap-1 pb-2.5 pl-10"
            >
              <PriceLine
                v-if="regularCost(item)"
                :cost="regularCost(item)!"
              />
              <OfferMatches :name="item.name" />
            </div>
          </li>
        </ul>
        <UButton
          v-if="group.key === 'basket'"
          :label="t('shopping.clear')"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="outline"
          size="sm"
          class="mt-3"
          @click="store.remove(inBasket.map(item => item.id))"
        />
      </section>

      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="toBuy.length > 0"
          :label="copied ? t('common.copied') : t('shopping.copy')"
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          color="neutral"
          variant="outline"
          @click="copyList"
        />
        <UButton
          to="/nutrition/recipes"
          :label="t('shopping.toRecipes')"
          icon="i-lucide-cooking-pot"
          color="neutral"
          variant="outline"
        />
        <UButton
          to="/nutrition/products"
          :label="t('products.title')"
          icon="i-lucide-tag"
          color="neutral"
          variant="outline"
        />
      </div>
    </div>

    <PriceModal
      v-if="pricing"
      v-model:open="pricingOpen"
      :item="pricing"
      :chain="pricingChain"
    />
  </div>
</template>
