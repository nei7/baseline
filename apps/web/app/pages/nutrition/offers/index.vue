<script setup lang="ts">
import { AISLES, type Aisle, CLAIMS, type Claim, type Offer, type OfferInput, aisleOf, newId, normaliseText, proteinPerZloty } from '@baseline/shared'
import type { OfferFields } from '~/components/OfferForm.vue'

/** The offers noted down, shop by shop: those that hold today, and those that begin soon. */
definePageMeta({ wide: true })

const { t } = useI18n()
const toast = useToast()
const store = useOffersStore()
const shops = useShopsStore()
const shopping = useShoppingStore()
const { claimsFor } = useProductText()

useHead({ title: () => `${t('offers.title')} · ${t('app.name')}` })

onMounted(() => {
  void store.load()
  // Only for the words on the button: without it the button still leads there.
  void store.loadLeaflets().catch(() => undefined)
  void shops.load()
  void shopping.load()
})

const query = ref('')
const matches = (offer: Offer) => {
  const text = normaliseText(`${offer.name} ${offer.product} ${offer.chain}`)
  return normaliseText(query.value).split(/\s+/).filter(Boolean).every(word => text.includes(word))
}

// ---- what to look for ------------------------------------------------------------------------

/** The shops to look in: none chosen means all of them. One whose last offer is gone narrows nothing. */
const chains = computed(() => [...new Set(store.items.map(offer => offer.chain))].sort((a, b) => a.localeCompare(b, 'pl')))
const pickedChains = ref<string[]>([])
const inChains = computed(() => pickedChains.value.filter(chain => chains.value.includes(chain)))
const chainChips = computed(() =>
  chains.value.map(chain => ({
    key: chain,
    on: inChains.value.includes(chain),
    toggle: () => (pickedChains.value = inChains.value.includes(chain) ? inChains.value.filter(known => known !== chain) : [...inChains.value, chain])
  }))
)

const aisleOfOffer = (offer: Offer) => aisleOf({ name: offer.product, category: offer.category })
const aisle = ref<Aisle | 'all'>('all')
const aisleItems = computed(() => {
  const there = new Set(store.items.map(aisleOfOffer))
  return [{ label: t('offers.allAisles'), value: 'all' as const }, ...AISLES.filter(value => there.has(value)).map(value => ({ label: t(`shopping.aisles.${value}`), value }))]
})

/** What the product has to be, as a label in the EU may say it: all of them at once. */
const wanted = ref<Claim[]>([])
const claimChips = computed(() =>
  CLAIMS.map(claim => ({
    key: claim,
    label: t(`claims.${claim}`),
    on: wanted.value.includes(claim),
    toggle: () => (wanted.value = wanted.value.includes(claim) ? wanted.value.filter(known => known !== claim) : [...wanted.value, claim])
  }))
)

const ORDERS = ['name', 'protein'] as const
const order = ref<(typeof ORDERS)[number]>('name')
const orderItems = computed(() => ORDERS.map(value => ({ label: t(`offers.orders.${value}`), value })))

const proteinOf = (offer: Offer) => (offer.matched ? proteinPerZloty(offer, offer.matched.per100.proteinG) : null)
const isNarrowed = computed(() => query.value.trim() !== '' || inChains.value.length > 0 || aisle.value !== 'all' || wanted.value.length > 0)

const fits = (offer: Offer) =>
  matches(offer)
  && (inChains.value.length === 0 || inChains.value.includes(offer.chain))
  && (aisle.value === 'all' || aisleOfOffer(offer) === aisle.value)
  && (wanted.value.length === 0 || (offer.matched !== null && wanted.value.every(claim => claimsFor(offer.matched!).includes(claim))))

const byName = (a: Offer, b: Offer) => a.product.localeCompare(b.product, 'pl')
/** The most protein for a złoty first; those it is not known of after them, by name. */
const byProtein = (a: Offer, b: Offer) => (proteinOf(b) ?? -1) - (proteinOf(a) ?? -1) || byName(a, b)
const groups = computed(() => {
  const chainsOf = (offers: Offer[]) => [...new Set(offers.map(offer => offer.chain))].sort((a, b) => a.localeCompare(b, 'pl'))
  const group = (offers: Offer[], later: boolean) =>
    chainsOf(offers).map(chain => ({
      key: `${chain}-${later}`,
      title: later ? t('offers.upcomingAt', { chain }) : chain,
      later,
      offers: offers.filter(offer => offer.chain === chain).sort(order.value === 'protein' ? byProtein : byName)
    }))
  return [...group(store.current.filter(fits), false), ...group(store.upcoming.filter(fits), true)]
})

/** A leaflet loaded by the server has hundreds of offers: of each shop a few are shown, and the rest on request. */
const FEW = 12
const opened = ref<string[]>([])
const shownOf = ({ key, offers }: { key: string, offers: Offer[] }) => (opened.value.includes(key) || isNarrowed.value ? offers : offers.slice(0, FEW))

const byItself = computed(() => (store.leaflets?.settings.on ? t('offers.auto.onEvery', { n: store.leaflets.settings.everyDays }, store.leaflets.settings.everyDays) : t('offers.auto.title')))

// ---- to the shopping list ---------------------------------------------------------------------

const toBuy = computed(() => new Set(shopping.items.filter(item => !item.done).map(item => normaliseText(item.name))))
const isOnList = (offer: Offer) => toBuy.value.has(normaliseText(offer.product))
const addToList = (offer: Offer) => shopping.add(capitalised(offer.product), offer.category)

// ---- typing one in, changing and removing -----------------------------------------------------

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

async function save(offer: OfferFields) {
  saving.value = true
  try {
    // The form gives no offer without its days unless it is one of a leaflet.
    await store.save([{ id: id.value, offer: offer as OfferInput }])
    open.value = false
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const looking = ref(false)
const looked = ref<Offer | null>(null)
function look(offer: Offer) {
  looked.value = offer
  looking.value = true
}

async function remove(offer: Offer) {
  try {
    await store.remove(offer.id)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}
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
      :title="t('offers.title')"
      :description="t('offers.lead')"
    />

    <div class="grid gap-5">
      <div class="flex flex-wrap gap-2">
        <UButton
          to="/nutrition/offers/new"
          :label="t('offers.fromLeaflet')"
          icon="i-lucide-newspaper"
        />
        <UButton
          :label="t('offers.byHand')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          @click="edit(null)"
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
      </div>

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
        {{ t('offers.empty') }}
      </p>
      <template v-else>
        <UInput
          v-model="query"
          icon="i-lucide-search"
          :placeholder="t('offers.search')"
          :aria-label="t('offers.search')"
          autocomplete="off"
          class="w-full"
        />
        <div
          role="group"
          :aria-label="t('offers.filters')"
          class="grid gap-3"
        >
          <div
            v-if="chainChips.length > 1"
            role="group"
            :aria-label="t('offers.chains')"
            class="flex flex-wrap gap-2"
          >
            <UButton
              v-for="chip in chainChips"
              :key="chip.key"
              :label="chip.key"
              :color="chip.on ? 'primary' : 'neutral'"
              :variant="chip.on ? 'solid' : 'outline'"
              :aria-pressed="chip.on"
              icon="i-lucide-store"
              size="sm"
              @click="chip.toggle"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <USelect
              v-model="aisle"
              :items="aisleItems"
              :aria-label="t('offers.aisle')"
              class="w-56"
            />
            <USelect
              v-model="order"
              :items="orderItems"
              :aria-label="t('offers.order')"
              class="w-56"
            />
          </div>
          <div
            role="group"
            :aria-label="t('claims.group')"
            class="flex flex-wrap gap-2"
          >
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
          </div>
          <p
            v-if="wanted.length > 0"
            class="text-sm text-muted"
          >
            {{ t('offers.onlyKnown') }} {{ t('claims.lead') }}
          </p>
        </div>
        <p
          v-if="groups.length === 0"
          class="text-sm text-muted"
        >
          {{ t('offers.none') }}
        </p>
      </template>

      <section
        v-for="group in groups"
        :key="group.key"
        :aria-label="group.title"
      >
        <h2 class="font-medium text-highlighted">
          {{ group.title }}
        </h2>
        <ul class="mt-2 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
          <OfferCard
            v-for="offer in shownOf(group)"
            :key="offer.id"
            :offer="offer"
            :later="group.later"
            :on-list="isOnList(offer)"
            :show-protein="order === 'protein'"
            @look="look(offer)"
            @edit="edit(offer)"
            @remove="remove(offer)"
            @add="addToList(offer)"
          />
        </ul>
        <UButton
          v-if="shownOf(group).length < group.offers.length"
          :label="t('offers.showAll', { n: group.offers.length })"
          :aria-label="t('offers.showAllNamed', { n: group.offers.length, chain: group.title })"
          color="neutral"
          variant="link"
          class="mt-2 px-0"
          @click="opened.push(group.key)"
        />
      </section>
    </div>

    <OfferPreview
      v-if="looked"
      :key="looked.id"
      v-model:open="looking"
      :offer="looked"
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
