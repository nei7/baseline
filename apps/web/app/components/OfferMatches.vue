<script setup lang="ts">
import { type Offer, TAP_WATER, isValidOn, kitchenName } from '@baseline/shared'

/**
 * The offers that hold today for one thing to buy: the best one, and the rest on request. Names
 * are matched by a rule of thumb, so the name from the leaflet always stands next to the price.
 * Each leads to the page of its product: any offer is an address of it.
 * An ingredient that is itself a product of a shop, or was made from an offer, leads to its own
 * page first.
 */
const props = defineProps<{
  name: string
  /** The food it is, where that is known. */
  foodId?: string | null
}>()

const { t } = useI18n()
const store = useOffersStore()
const products = useProductsStore()
const { priceText, datesText } = useOfferText()

interface Line { id: string, to: string, first: string, second: string, isOffer: boolean }

const lineOf = (offer: Offer): Line => ({
  id: offer.id,
  to: productPath({ id: offer.id, product: null }),
  first: `${t('offers.at', { chain: offer.chain })} ${[priceText(offer) ?? offer.condition, datesText(offer)].join(', ')}`,
  second: [offer.name, priceText(offer) && offer.condition, offer.leafletUrl && t('offers.uncheckedShort')].filter(Boolean).join(' · '),
  isOffer: true
})

const itself = computed((): Line | null => {
  const sold = props.foodId ? products.soldAs.get(props.foodId) : undefined
  if (!sold) return null
  if (sold.offer) return isValidOn(sold.offer, store.day) ? lineOf(sold.offer) : { ...lineOf(sold.offer), first: sold.offer.chain, second: sold.offer.name, isOffer: false }
  const { id, chain, name, brand } = sold.product!
  return { id, to: productPath({ id, product: sold.product }), first: [chain, brand].filter(Boolean).join(' · '), second: name, isOffer: false }
})

const offers = computed(() => {
  const found = props.name === TAP_WATER ? [] : store.offersFor(kitchenName(props.name)).map(lineOf)
  return itself.value ? [itself.value, ...found.filter(({ id }) => id !== itself.value!.id)] : found
})
const all = ref(false)
const shown = computed(() => (all.value ? offers.value : offers.value.slice(0, 1)))
</script>

<template>
  <div
    v-if="offers.length > 0"
    class="grid gap-1 text-sm"
  >
    <ul class="grid gap-1">
      <li
        v-for="line in shown"
        :key="line.id"
      >
        <NuxtLink
          :to="line.to"
          :aria-label="`${line.first} ${line.second}`"
          class="group/offer -my-1 flex gap-1.5 rounded-md py-1 focus-visible:outline-3 focus-visible:outline-primary/40"
        >
          <UIcon
            :name="line.isOffer ? 'i-lucide-tag' : 'i-lucide-store'"
            class="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1">
            <span class="block text-default tabular-nums decoration-1 underline-offset-2 group-hover/offer:underline">{{ line.first }}</span>
            <!-- An ingredient taken from a shop has said its name already. -->
            <span
              v-if="line.second !== name"
              class="block text-muted"
            >{{ line.second }}</span>
          </span>
          <UIcon
            name="i-lucide-chevron-right"
            class="size-5 shrink-0 self-center text-dimmed"
            aria-hidden="true"
          />
        </NuxtLink>
      </li>
    </ul>
    <UButton
      v-if="offers.length > 1"
      :label="all ? t('offers.less') : t('offers.more', { n: offers.length - 1 }, offers.length - 1)"
      :aria-expanded="all"
      color="neutral"
      variant="link"
      size="sm"
      class="justify-self-start px-0"
      @click="all = !all"
    />
  </div>
</template>
