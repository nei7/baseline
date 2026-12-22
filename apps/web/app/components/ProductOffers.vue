<script setup lang="ts">
import type { Offer } from '@baseline/shared'
import { type ShelfCard, isSameOffer } from '~/utils/products'

/**
 * Every offer for one thing: what holds today, what begins later and what is over, each with the
 * days it is for, where it was read and whether anybody has checked it. The card shows only the one
 * in front, so this is where the others are put right or removed. Nothing for a product without any.
 */
const props = defineProps<{
  card: ShelfCard
  /** One of them is just being removed: what is left of the thing is known only when the server has answered. */
  busy?: boolean
}>()
const emit = defineEmits<{ edit: [offer: Offer], remove: [offer: Offer] }>()

const { t } = useI18n()
const { offerText, amountText, datesText } = useOfferText()

/** The one in front first; the rest of them come in the same order. */
const all = computed(() => (props.card.offer ? [{ offer: props.card.offer, later: props.card.later, ended: props.card.ended }, ...props.card.more] : []))
/** What says nothing new is folded: the same offer out of another leaflet, and those that are over, for the history of prices has them too. */
const telling = computed(() => all.value.filter(({ offer, ended }, at) => at === 0 || (!ended && !all.value.slice(0, at).some(before => isSameOffer(before.offer, offer)))))
const unfolded = ref(false)
const shown = computed(() => (unfolded.value ? all.value : telling.value))

/** What it costs, without what has to be done for it: that stands on its own. An offer may be a condition alone. */
const priceLine = (offer: Offer) => (offer.priceGr === null ? [offer.condition, amountText(offer)].filter(Boolean).join(' · ') : offerText({ ...offer, condition: null }))

function daysLine({ offer, later, ended }: (typeof all.value)[number]): string {
  const days = ended ? t('productPage.offers.over', { days: datesText(offer, true) }) : t(later ? 'productPage.offers.later' : 'productPage.offers.now', { days: datesText(offer, later) })
  return offer.regularPriceGr === null ? days : `${days} · ${t('offers.before', { price: formatPrice(offer.regularPriceGr) })}`
}

/** Offers for one thing often have the same name: the days tell them apart. */
const named = (offer: Offer) => ({ name: `${offer.name}, ${datesText(offer, true)}` })
</script>

<template>
  <section
    v-if="all.length > 0"
    :aria-label="t('productPage.offers.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.offers.title') }}
    </h2>
    <ul class="mt-1 divide-y divide-default">
      <li
        v-for="one in shown"
        :key="one.offer.id"
        class="flex items-start justify-between gap-3 py-3"
      >
        <div class="min-w-0 text-sm">
          <p
            v-if="one.offer.name !== card.name"
            :class="one.ended ? 'text-muted' : 'text-default'"
          >
            {{ one.offer.name }}
          </p>
          <p
            class="tabular-nums"
            :class="one.ended ? 'text-muted' : 'text-base font-medium text-highlighted'"
          >
            {{ priceLine(one.offer) }}
          </p>
          <p
            v-if="one.offer.condition && one.offer.priceGr !== null"
            :class="one.ended ? 'text-muted' : 'text-default'"
          >
            <span class="text-muted">{{ t('products.todo') }}</span> {{ one.offer.condition }}
          </p>
          <p class="text-muted tabular-nums">
            {{ daysLine(one) }}
          </p>
          <p
            v-if="one.offer.leafletUrl"
            class="text-muted"
          >
            {{ t('offers.unchecked') }}
            <a
              :href="one.offer.leafletUrl"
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
            size="sm"
            :aria-label="t('offers.editNamed', named(one.offer))"
            :disabled="busy"
            @click="emit('edit', one.offer)"
          />
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('offers.removeNamed', named(one.offer))"
            :disabled="busy"
            @click="emit('remove', one.offer)"
          />
        </div>
      </li>
    </ul>
    <UButton
      v-if="telling.length < all.length"
      :label="unfolded ? t('common.showLess') : t('common.showAll', { n: all.length })"
      :aria-expanded="unfolded"
      :icon="unfolded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      color="neutral"
      variant="outline"
      size="sm"
      class="mt-1"
      @click="unfolded = !unfolded"
    />
  </section>
</template>
