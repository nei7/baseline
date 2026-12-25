<script setup lang="ts">
import { DELIVERERS } from '@baseline/shared'
import { type ShelfCard, savedThere } from '~/utils/products'

/**
 * Where a thing is sold. What is known is known of a chain, from its site, from who delivers from it or
 * its leaflet, or only from its brand: nobody says what is on a shelf today, so neither does this. Then
 * the person's own shops of the chain, and the same thing in other chains, with what goes by the same
 * name there and need not be the same.
 */
const props = defineProps<{
  card: ShelfCard
  /** What other chains have of it, the cheapest first. */
  others: readonly ShelfCard[]
}>()

const { t } = useI18n()
const store = useShopsStore()
const { hoursText, mapUrl } = useShopText()
const { monthText } = useOfferText()

/** Who says that the chain has it. */
const known = computed(() => {
  const { product, offer, later, ended, chain } = props.card
  if (product?.listedBy === 'site') return t('productPage.shops.known.site', { chain })
  const deliverer = DELIVERERS.find(one => one === product?.listedBy)
  if (deliverer) return t('productPage.shops.known.delivered', { chain, who: t(`products.deliverers.${deliverer}`) })
  // A leaflet says more than a brand does.
  return t(`productPage.shops.known.${offer ? (ended ? 'ended' : later ? 'later' : 'offer') : 'brand'}`, { chain })
})
/** What nobody can say: whether it is on the shelf today, or whether it is sold at all any more. */
const unsure = computed(() => {
  const { product, offer } = props.card
  if (offer !== null || product?.listedBy !== 'brand') return t('productPage.shops.shelf')
  const day = product.photographedOn
  return [t('productPage.shops.maybeGone'), day && t('productPage.shops.photographed', { month: monthText(day) })].filter(Boolean).join(' ')
})
const shops = computed(() =>
  store.items
    .filter(({ chain }) => chainOf(chain) === chainOf(props.card.chain))
    .map(({ id, name, address, openingHours, sourceId }) => ({ id, name, address, hours: hoursText(openingHours), map: mapUrl(sourceId) }))
)

/** There may be one in each of twenty chains. */
const FEW = 3
const unfolded = ref(false)
const shown = computed(() => (unfolded.value ? props.others : props.others.slice(0, FEW)).map(card => ({ card, saved: savedThere(props.card, card) })))
</script>

<template>
  <section :aria-label="t('productPage.shops.title')">
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.shops.title') }}
    </h2>
    <p class="mt-1 text-default">
      {{ known }}
      <span class="text-muted">{{ unsure }}</span>
    </p>

    <template v-if="shops.length > 0">
      <h3 class="mt-4 font-medium text-highlighted">
        {{ t('shops.mine') }}
      </h3>
      <ul class="divide-y divide-default">
        <li
          v-for="shop in shops"
          :key="shop.id"
          class="py-2"
        >
          <a
            :href="shop.map"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="t('productPage.shops.map', { name: shop.name })"
            class="inline-flex items-center gap-1 text-default underline decoration-1 underline-offset-2"
          >{{ shop.name }}<UIcon
            name="i-lucide-map-pin"
            class="size-4"
            aria-hidden="true"
          /></a>
          <p
            v-if="shop.address"
            class="text-sm text-muted"
          >
            {{ shop.address }}
          </p>
          <p
            v-if="shop.hours"
            class="text-sm text-muted tabular-nums"
          >
            {{ shop.hours }}
          </p>
        </li>
      </ul>
      <p class="mt-1 text-xs text-muted">
        {{ t('shops.source') }}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ t('shops.attribution') }}</a>
      </p>
    </template>
    <p
      v-else-if="store.loaded"
      class="mt-1 text-sm text-muted"
    >
      {{ t('productPage.shops.none') }}
      <NuxtLink
        to="/nutrition/shops"
        class="underline decoration-1 underline-offset-2"
      >{{ t('costs.toShops') }}</NuxtLink>
    </p>

    <template v-if="others.length > 0">
      <h3 class="mt-4 font-medium text-highlighted">
        {{ t('productPage.shops.elsewhere') }}
      </h3>
      <p class="text-sm text-muted">
        {{ t('productPage.shops.elsewhereLead') }}
      </p>
      <ul class="mt-2 grid grid-cols-1 gap-3">
        <ProductRow
          v-for="{ card: other, saved } in shown"
          :key="other.id"
          :card="other"
        >
          <UBadge
            v-if="saved"
            :label="t('productPage.shops.cheaper', { price: t(`offers.per.${saved.per}`, { price: formatPrice(saved.gr) }) })"
            variant="subtle"
            class="mt-1.5"
          />
        </ProductRow>
      </ul>
      <UButton
        v-if="others.length > FEW"
        :label="unfolded ? t('common.showLess') : t('common.showAll', { n: others.length })"
        :aria-expanded="unfolded"
        color="neutral"
        variant="link"
        size="sm"
        class="mt-1 px-0"
        @click="unfolded = !unfolded"
      />
    </template>
  </section>
</template>
