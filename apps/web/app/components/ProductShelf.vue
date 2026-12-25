<script setup lang="ts">
import { AISLES, BAND_FROM, CLAIMS, type Offer } from '@baseline/shared'
import type { ShelfCard } from '~/utils/products'

/** Everything the shops sell and have on offer, as cards to search, narrow down, put on the shopping list and cook from. */
const props = defineProps<{
  /** Why not all of it came, as the key of a text; null when it did. */
  problem: string | null
  /** Asks for it again. */
  refresh: () => Promise<void>
}>()

const { t } = useI18n()
const toast = useToast()
const store = useShelfStore()
const products = useProductsStore()
const offers = useOffersStore()
const meals = useMealsStore()
const { filters } = store
const { isOnList, addToList, pick, remove, forget, pricedAs, entryOf } = useProductActions()

// ---- what to look for ------------------------------------------------------------------------

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(known => known !== item) : [...list, item]
}

const chosenChains = computed({
  get: () => store.wanted.chains,
  set: chains => (filters.chains = chains)
})
const kindChips = computed(() => [
  { key: 'onOffer', label: t('products.onOffer'), on: filters.onOffer, toggle: () => (filters.onOffer = !filters.onOffer) },
  { key: 'priced', label: t('products.priced'), on: filters.priced, toggle: () => (filters.priced = !filters.priced) },
  { key: 'confirmed', label: t('products.confirmed'), on: filters.confirmed, toggle: () => (filters.confirmed = !filters.confirmed) },
  { key: 'rated', label: t('foodScore.filter', { n: BAND_FROM.often }), on: filters.rated, toggle: () => (filters.rated = !filters.rated) },
  { key: 'withList', label: t('products.withList'), on: filters.withList, toggle: () => (filters.withList = !filters.withList) }
])
const claimChips = computed(() => CLAIMS.map(claim => ({ key: claim, label: t(`claims.${claim}`), on: filters.claims.includes(claim), toggle: () => (filters.claims = toggled(filters.claims, claim)) })))
const aisleItems = computed(() => [{ label: t('products.allAisles'), value: 'all' as const }, ...AISLES.map(value => ({ label: t(`shopping.aisles.${value}`), value }))])
const orderItems = computed(() => SHELF_ORDERS.map(value => ({ label: t(`products.orders.${value}`), value })))

// Whoever types is not done yet.
watchDebounced(() => store.wanted.query, () => void store.ask(), { debounce: 250 })
watch(() => JSON.stringify({ ...store.wanted, query: null }), () => void store.ask())

// ---- what there is ----------------------------------------------------------------------------

/** On a new device the offers come a moment after the products, and would push them down. A copy is there at once. */
const isReady = computed(() => (offers.loaded && products.loaded) || props.problem !== null)
/** No shop sells anything here, and the person has no offer. */
const isEmpty = computed(() => store.chains.length === 0)
const isWaiting = computed(() => store.total === null && store.cards.length === 0)
/** Most answers are here before anybody would see that they were waited for. */
const isSlow = refDebounced(computed(() => store.searching), 300)

async function more() {
  try {
    await store.more()
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}

/** Nobody knows of the other products of Open Food Facts who sells them, for how much or on which aisle: only words can find them. */
const onlyWords = computed(() => store.wanted.chains.length === 0 && filters.aisle === 'all' && filters.claims.length === 0 && !filters.onOffer && !filters.priced && !filters.confirmed && !filters.rated && !filters.withList)
const hasOpenFoodFacts = computed(() => store.cards.some(isOfOpenFoodFacts))

// ---- a price of one's own ---------------------------------------------------------------------

const pricing = ref<ShelfCard | null>(null)
const pricingOpen = computed({
  get: () => pricing.value !== null,
  set: (open) => {
    if (!open) pricing.value = null
  }
})

const form = useTemplateRef('form')
useKeptFocus(useTemplateRef('shelf'))
const edit = (offer: Offer | null) => form.value?.edit(offer)
defineExpose({ edit })
</script>

<template>
  <div
    ref="shelf"
    class="grid grid-cols-1 gap-5"
  >
    <USkeleton
      v-if="!isReady || (isEmpty && isWaiting && !problem)"
      class="h-40 rounded-lg"
    />
    <UAlert
      v-else-if="isEmpty && problem"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(problem)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void refresh() }]"
    />
    <p
      v-else-if="isEmpty"
      class="text-sm text-muted"
    >
      {{ t('products.empty') }}
    </p>

    <template v-else>
      <OldProducts
        :problem="problem"
        :refresh="refresh"
      />
      <UInput
        v-model="filters.query"
        icon="i-lucide-search"
        :loading="store.searching && isSlow"
        :placeholder="t('products.search')"
        :aria-label="t('products.search')"
        autocomplete="off"
        enterkeyhint="search"
        maxlength="100"
        class="w-full"
      />
      <div
        role="group"
        :aria-label="t('products.filters')"
        class="grid grid-cols-1 gap-3"
      >
        <ButtonRow>
          <UButton
            v-for="chip in kindChips"
            :key="chip.key"
            :label="chip.label"
            :color="chip.on ? 'primary' : 'neutral'"
            :variant="chip.on ? 'solid' : 'outline'"
            :aria-pressed="chip.on"
            size="sm"
            @click="chip.toggle"
          />
        </ButtonRow>
        <ChainFilter
          v-if="store.chains.length > 1"
          v-model="chosenChains"
          :chains="store.chains"
        />
        <div class="grid grid-cols-2 gap-2 sm:flex">
          <USelect
            v-model="filters.aisle"
            :items="aisleItems"
            :aria-label="t('products.aisle')"
            class="w-full sm:w-56"
          />
          <USelect
            v-model="filters.order"
            :items="orderItems"
            :aria-label="t('products.order')"
            class="w-full sm:w-56"
          />
        </div>
        <ButtonRow :label="t('claims.group')">
          <UButton
            v-for="chip in claimChips"
            :key="chip.key"
            :label="chip.label"
            :color="chip.on ? 'primary' : 'neutral'"
            :variant="chip.on ? 'solid' : 'outline'"
            :aria-pressed="chip.on"
            size="sm"
            @click="chip.toggle"
          />
        </ButtonRow>
        <p
          v-if="filters.claims.length > 0"
          class="text-sm text-muted"
        >
          {{ t('products.onlyKnown') }} {{ t('claims.lead') }}
        </p>
      </div>

      <section
        :aria-label="t('products.title')"
        :aria-busy="store.searching"
      >
        <p
          v-if="store.total !== null"
          role="status"
          class="text-sm text-muted tabular-nums"
        >
          {{ store.total === 0 ? t('products.none') : t('products.found', { n: formatCount(store.total) }, store.total) }}
        </p>
        <USkeleton
          v-if="isWaiting"
          class="mt-2 h-40 rounded-lg"
        />
        <ul
          v-if="store.cards.length > 0"
          class="mt-2 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4"
        >
          <ProductCard
            v-for="card in store.cards"
            :key="card.id"
            :card="card"
            :also-in="store.alsoIn(card)"
            :on-list="isOnList(card)"
            :picked="meals.pickedIds.has(card.id)"
            :show-protein="store.shown?.filters.order === 'protein'"
            @edit="edit(card.offer)"
            @remove="card.ended ? forget(card) : remove(card.offer!)"
            @add="addToList(card)"
            @pick="pick(card)"
            @price="pricing = card"
          />
        </ul>
        <UButton
          v-if="store.hasMore"
          :label="t('products.more')"
          :loading="store.growing"
          icon="i-lucide-chevron-down"
          color="neutral"
          variant="outline"
          class="mt-4"
          @click="more"
        />
      </section>

      <OtherProducts
        v-if="onlyWords"
        :query="filters.query"
      />

      <div class="grid gap-1 text-xs text-muted">
        <ProductSources v-if="products.chains.length > 0" />
        <p v-if="hasOpenFoodFacts">
          {{ t('products.openFoodFacts') }}
          <a
            href="https://pl.openfoodfacts.org/"
            target="_blank"
            rel="noopener noreferrer"
            class="underline decoration-1 underline-offset-2"
          >{{ t('offers.preview.sourceLink') }}</a>
        </p>
      </div>
    </template>

    <PriceModal
      v-if="pricing"
      v-model:open="pricingOpen"
      v-bind="pricedAs(pricing)"
      :entry="entryOf(pricing)"
    />

    <OfferModal ref="form" />
  </div>
</template>
