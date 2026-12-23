<script setup lang="ts">
import { normaliseText } from '@baseline/shared'
import { type ShelfCard, elsewhere, savedThere } from '~/utils/products'

/**
 * Where a thing is sold. What is known is known of a chain, from its site, its shop at Glovo or its
 * leaflet, or only from its brand: nobody says what is on a shelf today, so neither does this. Then the person's own shops of the chain,
 * and what other chains sell under the same name, which need not be the same thing.
 */
const props = defineProps<{ card: ShelfCard, cards: readonly ShelfCard[] }>()

const { t } = useI18n()
const store = useShopsStore()
const { hoursText, mapUrl } = useShopText()
const { monthText } = useOfferText()

const known = computed(() => {
  const { product, offer, later, ended } = props.card
  // A copy kept on the device by an earlier version had only what the sites list.
  const by = product && (product.listedBy ?? 'site')
  if (by === 'site' || by === 'glovo') return by
  // A leaflet says more than a brand does.
  return offer ? (ended ? 'ended' : later ? 'later' : 'offer') : 'brand'
})
/** What nobody can say: whether it is on the shelf today, or whether it is sold at all any more. */
const unsure = computed(() => {
  if (known.value !== 'brand') return t('productPage.shops.shelf')
  const day = props.card.product!.photographedOn
  return [t('productPage.shops.maybeGone'), day && t('productPage.shops.photographed', { month: monthText(day) })].filter(Boolean).join(' ')
})
const shops = computed(() =>
  store.items
    .filter(({ chain }) => normaliseText(chain) === normaliseText(props.card.chain))
    .map(({ id, name, address, openingHours, sourceId }) => ({ id, name, address, hours: hoursText(openingHours), map: mapUrl(sourceId) }))
)
const others = computed(() => elsewhere(props.card, props.cards).map(card => ({ card, saved: savedThere(props.card, card) })))
</script>

<template>
  <section :aria-label="t('productPage.shops.title')">
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.shops.title') }}
    </h2>
    <p class="mt-1 text-default">
      {{ t(`productPage.shops.known.${known}`, { chain: card.chain }) }}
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
      <ul class="mt-2 grid grid-cols-1 gap-3">
        <ProductRow
          v-for="{ card: other, saved } in others"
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
    </template>
  </section>
</template>
