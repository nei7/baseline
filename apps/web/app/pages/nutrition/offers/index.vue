<script setup lang="ts">
import { AISLES, type Aisle, CLAIMS, type Claim, type Offer, type OfferInput, aisleOf, newId, normaliseText, proteinPerZloty } from '@baseline/shared'
import type { OfferFields } from '~/components/OfferForm.vue'

/** The offers noted down, shop by shop: those that hold today, and those that begin soon. */
const { t } = useI18n()
const toast = useToast()
const store = useOffersStore()
const shops = useShopsStore()
const shopping = useShoppingStore()
const { offerText, datesText } = useOfferText()
const { shortText, claimsFor } = useProductText()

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
const isNarrowed = computed(() => query.value.trim() !== '' || aisle.value !== 'all' || wanted.value.length > 0)

const fits = (offer: Offer) =>
  matches(offer)
  && (aisle.value === 'all' || aisleOfOffer(offer) === aisle.value)
  && (wanted.value.length === 0 || (offer.matched !== null && wanted.value.every(claim => claimsFor(offer.matched!).includes(claim))))

const byName = (a: Offer, b: Offer) => a.product.localeCompare(b.product, 'pl')
/** The most protein for a złoty first; those it is not known of after them, by name. */
const byProtein = (a: Offer, b: Offer) => (proteinOf(b) ?? -1) - (proteinOf(a) ?? -1) || byName(a, b)
const groups = computed(() => {
  const chains = (offers: Offer[]) => [...new Set(offers.map(offer => offer.chain))].sort((a, b) => a.localeCompare(b, 'pl'))
  const group = (offers: Offer[], later: boolean) =>
    chains(offers).map(chain => ({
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

/** A picture of the page where the offer stood, else one of its product. */
const missing = ref<string[]>([])
function pictureOf(offer: Offer): string | null {
  if (offer.hasPicture && !missing.value.includes(offer.id)) return `/api/v1/offers/${offer.id}/picture`
  const barcode = offer.matched?.hasPicture ? offer.matched.barcode : null
  return barcode && !missing.value.includes(barcode) ? `/api/v1/products/${barcode}/picture` : null
}
const pictureFailed = (offer: Offer) => missing.value.push(offer.hasPicture && !missing.value.includes(offer.id) ? offer.id : offer.matched!.barcode!)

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
        <ul class="mt-1 divide-y divide-default">
          <li
            v-for="offer in shownOf(group)"
            :key="offer.id"
            class="py-3"
          >
            <div class="flex items-start justify-between gap-3">
              <button
                v-if="pictureOf(offer)"
                type="button"
                class="shrink-0 rounded-md focus-visible:outline-3 focus-visible:outline-primary/40"
                tabindex="-1"
                aria-hidden="true"
                @click="look(offer)"
              >
                <img
                  :src="pictureOf(offer)!"
                  alt=""
                  loading="lazy"
                  class="size-18 rounded-md border border-default bg-white object-contain"
                  @error="pictureFailed(offer)"
                >
              </button>
              <div class="min-w-0 flex-1">
                <p class="text-highlighted">
                  {{ offer.name }}
                </p>
                <p class="text-sm text-default tabular-nums">
                  {{ offerText(offer) }}
                </p>
                <p class="text-sm text-muted tabular-nums">
                  {{ datesText(offer, group.later) }}<template v-if="offer.regularPriceGr !== null">
                    · {{ t('offers.before', { price: formatPrice(offer.regularPriceGr) }) }}
                  </template>
                </p>
                <template v-if="offer.matched">
                  <p class="text-sm text-muted tabular-nums">
                    {{ offer.matched.name }} · {{ shortText(offer.matched) }}<template v-if="offer.matched.by === 'model'">
                      · {{ t('offers.matchedByModel') }}
                    </template>
                  </p>
                  <p
                    v-if="order === 'protein' && proteinOf(offer) !== null"
                    class="text-sm text-default tabular-nums"
                  >
                    {{ t('offers.proteinPerZloty', { n: formatDecimal(proteinOf(offer)!, 1) }) }}
                  </p>
                  <ProductClaims
                    :claims="claimsFor(offer.matched)"
                    class="mt-1"
                  />
                </template>
                <p
                  v-if="offer.leafletUrl"
                  class="text-sm text-muted"
                >
                  {{ t('offers.unchecked') }}
                  <a
                    :href="offer.leafletUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline decoration-1 underline-offset-2"
                  >{{ t('offers.seeLeaflet') }}</a>
                </p>
              </div>
              <div class="flex shrink-0">
                <UButton
                  icon="i-lucide-pencil"
                  color="neutral"
                  variant="ghost"
                  :aria-label="t('offers.editNamed', { name: offer.name })"
                  @click="edit(offer)"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  :aria-label="t('offers.removeNamed', { name: offer.name })"
                  @click="remove(offer)"
                />
              </div>
            </div>
            <div class="mt-2 flex flex-wrap gap-2">
              <UButton
                :label="isOnList(offer) ? t('offers.onList') : t('offers.toList')"
                :aria-label="isOnList(offer) ? t('offers.onListNamed', { name: offer.product }) : t('offers.toListNamed', { name: offer.product })"
                :icon="isOnList(offer) ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
                :disabled="isOnList(offer)"
                color="neutral"
                variant="outline"
                size="sm"
                @click="addToList(offer)"
              />
              <UButton
                :label="t('offers.preview.open')"
                :aria-label="t('offers.preview.openNamed', { name: offer.name })"
                icon="i-lucide-eye"
                color="neutral"
                variant="ghost"
                size="sm"
                @click="look(offer)"
              />
            </div>
          </li>
        </ul>
        <UButton
          v-if="shownOf(group).length < group.offers.length"
          :label="t('offers.showAll', { n: group.offers.length })"
          :aria-label="t('offers.showAllNamed', { n: group.offers.length, chain: group.title })"
          color="neutral"
          variant="link"
          class="px-0"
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
