<script setup lang="ts">
import { AISLES, BAND_FROM, CLAIMS, type Offer } from '@baseline/shared'
import { SHELF_STEP } from '~/stores/products'
import type { ShelfCard } from '~/utils/products'

/** Everything the shops sell and have on offer, as cards to search, narrow down, put on the shopping list and cook from. */
const { t, d } = useI18n()
const store = useProductsStore()
const offers = useOffersStore()
const meals = useMealsStore()
const { filters } = store
const { problem, refresh } = useProductLists()
const { isOnList, addToList, pick, remove, forget, pricedAs, entryOf } = useProductActions()

// ---- what to look for ------------------------------------------------------------------------

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(known => known !== item) : [...list, item]
}

const chains = computed(() => [...new Set(store.cards.map(card => card.chain))].sort((a, b) => a.localeCompare(b, 'pl')))
/** A shop whose last offer is gone narrows nothing. */
const inChains = computed(() => filters.chains.filter(chain => chains.value.includes(chain)))
const chainChips = computed(() => chains.value.map(chain => ({ key: chain, label: chain, on: inChains.value.includes(chain), toggle: () => (filters.chains = toggled(inChains.value, chain)) })))
/** Before there is anything the shops may not have any more, there is nothing to choose. */
const hasUnconfirmed = computed(() => store.cards.some(isUnconfirmed))
const kindChips = computed(() => [
  { key: 'onOffer', label: t('products.onOffer'), on: filters.onOffer, toggle: () => (filters.onOffer = !filters.onOffer) },
  { key: 'priced', label: t('products.priced'), on: filters.priced, toggle: () => (filters.priced = !filters.priced) },
  ...(hasUnconfirmed.value ? [{ key: 'confirmed', label: t('products.confirmed'), on: filters.confirmed, toggle: () => (filters.confirmed = !filters.confirmed) }] : []),
  { key: 'rated', label: t('foodScore.filter', { n: BAND_FROM.often }), on: filters.rated, toggle: () => (filters.rated = !filters.rated) },
  { key: 'withList', label: t('products.withList'), on: filters.withList, toggle: () => (filters.withList = !filters.withList) }
])
const claimChips = computed(() => CLAIMS.map(claim => ({ key: claim, label: t(`claims.${claim}`), on: filters.claims.includes(claim), toggle: () => (filters.claims = toggled(filters.claims, claim)) })))

const aisleItems = computed(() => {
  const there = new Set(store.cards.map(card => card.aisle))
  return [{ label: t('products.allAisles'), value: 'all' as const }, ...AISLES.filter(value => there.has(value)).map(value => ({ label: t(`shopping.aisles.${value}`), value }))]
})
const orderItems = computed(() => SHELF_ORDERS.map(value => ({ label: t(`products.orders.${value}`), value })))

const chosen = computed(() => chosenCards(store.cards, { ...filters, chains: inChains.value }))

const shown = computed(() => chosen.value.slice(0, store.count))

/** Nobody knows of the other products of Open Food Facts who sells them, for how much or on which aisle: only words can find them. */
const onlyWords = computed(() => inChains.value.length === 0 && filters.aisle === 'all' && filters.claims.length === 0 && !filters.onOffer && !filters.priced && !filters.confirmed && !filters.rated && !filters.withList)

const isEmpty = computed(() => store.cards.length === 0)
const isLoading = computed(() => isEmpty.value && !(offers.loaded && store.loaded) && !problem.value)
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
    <OldProducts v-if="!isEmpty" />
    <USkeleton
      v-else-if="isLoading"
      class="h-40 rounded-lg"
    />
    <UAlert
      v-else-if="problem"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(problem)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void refresh() }]"
    />
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('products.empty') }}
    </p>

    <template v-if="!isEmpty">
      <UInput
        v-model="filters.query"
        icon="i-lucide-search"
        :placeholder="t('products.search')"
        :aria-label="t('products.search')"
        autocomplete="off"
        class="w-full"
      />
      <div
        role="group"
        :aria-label="t('products.filters')"
        class="grid gap-3"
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
          <div
            v-if="chainChips.length > 1"
            role="group"
            :aria-label="t('products.chains')"
            class="flex gap-2 sm:flex-wrap"
          >
            <UButton
              v-for="chip in chainChips"
              :key="chip.key"
              :label="chip.label"
              :color="chip.on ? 'primary' : 'neutral'"
              :variant="chip.on ? 'solid' : 'outline'"
              :aria-pressed="chip.on"
              icon="i-lucide-store"
              size="sm"
              @click="chip.toggle"
            />
          </div>
        </ButtonRow>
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

      <section :aria-label="t('products.title')">
        <p
          role="status"
          class="text-sm text-muted tabular-nums"
        >
          {{ chosen.length === 0 ? t('products.none') : t('products.found', { n: chosen.length }, chosen.length) }}
        </p>
        <ul
          v-if="shown.length > 0"
          class="mt-2 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4"
        >
          <ProductCard
            v-for="card in shown"
            :key="card.id"
            :card="card"
            :on-list="isOnList(card)"
            :picked="meals.pickedIds.has(card.id)"
            :show-protein="filters.order === 'protein'"
            @edit="edit(card.offer)"
            @remove="card.ended ? forget(card) : remove(card.offer!)"
            @add="addToList(card)"
            @pick="pick(card)"
            @price="pricing = card"
          />
        </ul>
        <UButton
          v-if="shown.length < chosen.length"
          :label="t('products.more')"
          icon="i-lucide-chevron-down"
          color="neutral"
          variant="outline"
          class="mt-4"
          @click="store.count += SHELF_STEP"
        />
      </section>

      <OtherProducts
        v-if="onlyWords"
        :query="filters.query"
      />

      <div class="grid gap-1 text-xs text-muted">
        <p v-if="store.asOf">
          {{ t('products.source', { date: d(new Date(`${store.asOf}T12:00:00Z`), { dateStyle: 'long', timeZone: 'UTC' }) }) }}
        </p>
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
