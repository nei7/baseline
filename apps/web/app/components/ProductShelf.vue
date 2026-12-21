<script setup lang="ts">
import { AISLES, BAND_FROM, CLAIMS, MAX_PICKED, type Offer, type OfferInput, newId, normaliseText } from '@baseline/shared'
import type { OfferFields } from '~/components/OfferForm.vue'
import type { ShelfCard } from '~/utils/products'

/** Everything the shops sell and have on offer, as cards to search, narrow down, put on the shopping list and cook from. */
const { t, d } = useI18n()
const toast = useToast()
const store = useProductsStore()
const offers = useOffersStore()
const shops = useShopsStore()
const shopping = useShoppingStore()
const meals = useMealsStore()
const { filters } = store

// ---- what to look for ------------------------------------------------------------------------

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(known => known !== item) : [...list, item]
}

const chains = computed(() => [...new Set(store.cards.map(card => card.chain))].sort((a, b) => a.localeCompare(b, 'pl')))
/** A shop whose last offer is gone narrows nothing. */
const inChains = computed(() => filters.chains.filter(chain => chains.value.includes(chain)))
const chainChips = computed(() => chains.value.map(chain => ({ key: chain, label: chain, on: inChains.value.includes(chain), toggle: () => (filters.chains = toggled(inChains.value, chain)) })))
const kindChips = computed(() => [
  { key: 'onOffer', label: t('products.onOffer'), on: filters.onOffer, toggle: () => (filters.onOffer = !filters.onOffer) },
  { key: 'priced', label: t('products.priced'), on: filters.priced, toggle: () => (filters.priced = !filters.priced) },
  { key: 'rated', label: t('foodScore.filter', { n: BAND_FROM.often }), on: filters.rated, toggle: () => (filters.rated = !filters.rated) }
])
const claimChips = computed(() => CLAIMS.map(claim => ({ key: claim, label: t(`claims.${claim}`), on: filters.claims.includes(claim), toggle: () => (filters.claims = toggled(filters.claims, claim)) })))

const aisleItems = computed(() => {
  const there = new Set(store.cards.map(card => card.aisle))
  return [{ label: t('products.allAisles'), value: 'all' as const }, ...AISLES.filter(value => there.has(value)).map(value => ({ label: t(`shopping.aisles.${value}`), value }))]
})
const orderItems = computed(() => SHELF_ORDERS.map(value => ({ label: t(`products.orders.${value}`), value })))

const chosen = computed(() => chosenCards(store.cards, { ...filters, chains: inChains.value }))

/** There are well over a thousand: so many are shown at first, and with every "more". */
const STEP = 48
const count = ref(STEP)
watch(filters, () => (count.value = STEP))
const shown = computed(() => chosen.value.slice(0, count.value))

const isEmpty = computed(() => store.cards.length === 0)
const isLoading = computed(() => isEmpty.value && !(offers.loaded && store.loaded) && !offers.errorKey)
/** An estimate is made of its products too. */
const hasOpenFoodFacts = computed(() => store.cards.some(({ matched, factsFrom, product, score }) => matched?.barcode || ['barcode', 'same', 'alike'].includes(factsFrom ?? '') || ['barcode', 'same'].includes(product?.ingredientsFrom ?? '') || score?.basis === 'alike'))

// ---- to the shopping list ---------------------------------------------------------------------

const toBuy = computed(() => new Set(shopping.items.filter(item => !item.done).map(item => normaliseText(item.name))))
const isOnList = (card: ShelfCard) => toBuy.value.has(normaliseText(card.listed))
const addToList = (card: ShelfCard) => shopping.add(card.listed, card.category)

function pick(card: ShelfCard) {
  if (!meals.toggle(card)) toast.add({ title: t('mealCreator.full', { n: MAX_PICKED }), color: 'neutral', icon: 'i-lucide-chef-hat' })
}

// ---- a price of one's own ---------------------------------------------------------------------

const pricing = ref<ShelfCard | null>(null)
const pricingOpen = computed({
  get: () => pricing.value !== null,
  set: (open) => {
    if (!open) pricing.value = null
  }
})

// ---- an offer: typing one in, changing, looking closer and removing ---------------------------

const open = ref(false)
/** null: a new one. */
const editing = ref<Offer | null>(null)
const id = ref('')
const saving = ref(false)

function edit(offer: Offer | null) {
  editing.value = offer
  id.value = offer?.id ?? newId()
  open.value = true
}
defineExpose({ edit })

async function save(offer: OfferFields) {
  saving.value = true
  try {
    // The form gives no offer without its days unless it is one of a leaflet.
    await offers.save([{ id: id.value, offer: offer as OfferInput }])
    open.value = false
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const looking = ref(false)
const lookedId = ref<string | null>(null)
/** As it is now: saying which product an offer is about changes the card. */
const looked = computed(() => store.cards.find(card => card.id === lookedId.value) ?? null)
function look(card: ShelfCard) {
  lookedId.value = card.id
  looking.value = true
}
/** One of the other offers of a card: its form takes the place of the closer look. */
function editLooked(offer: Offer) {
  looking.value = false
  edit(offer)
}

async function remove(offer: Offer) {
  try {
    await offers.remove(offer.id)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}

/** A thing whose offers are over leaves the products with all of them: the server keeps it while its last one is there. */
async function forget({ offer, more }: ShelfCard) {
  try {
    for (const { id } of [offer!, ...more.map(other => other.offer)]) await offers.remove(id)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}

/** How it is sold: as the shop says, else as its last offer did. */
const packOf = ({ product, offer }: ShelfCard) => product ?? (offer ? { amount: offer.amount, unit: offer.unit, loose: false } : undefined)
</script>

<template>
  <div class="grid gap-5">
    <UAlert
      v-if="offers.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(offers.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void offers.load() }]"
    />
    <USkeleton
      v-if="isLoading"
      class="h-40 rounded-lg"
    />
    <p
      v-else-if="isEmpty && !offers.errorKey"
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
            @look="look(card)"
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
          @click="count += STEP"
        />
      </section>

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

    <OfferPreview
      v-if="looked?.offer"
      :key="looked.id"
      v-model:open="looking"
      :card="looked"
      :offer="looked.offer"
      @edit="editLooked"
      @remove="remove"
    />
    <ProductPreview
      v-else-if="looked"
      :key="looked.id"
      v-model:open="looking"
      :card="looked"
    />

    <PriceModal
      v-if="pricing"
      v-model:open="pricingOpen"
      :item="{ name: pricing.listed, foodId: null, measure: null }"
      :chain="pricing.chain"
      :pack="packOf(pricing)"
      :entry-id="pricing.price?.paidId"
    />

    <UModal
      v-model:open="open"
      :title="editing ? t('offers.form.change') : t('offers.form.new')"
      :description="t('offers.form.lead')"
    >
      <template #body>
        <OfferForm
          :key="id"
          :initial="editing ?? undefined"
          :chains="shops.chains"
          :loading="saving"
          @submit="save"
          @cancel="open = false"
        />
      </template>
    </UModal>
  </div>
</template>
