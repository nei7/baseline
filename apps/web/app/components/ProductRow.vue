<script setup lang="ts">
import { type ShelfCard, picturesOf, productPath } from '~/utils/products'

/**
 * Another product, small: what it looks like, who sells it, and what it costs, with where that
 * price is from and what an offer asks for in return. All of it leads to its page.
 */
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()
const { priceOf, sizeOf, originText } = useCardText()
const { datesText, dayText } = useOfferText()

const price = computed(() => priceOf(props.card))
const amounts = computed(() => [price.value?.perUnit, sizeOf(props.card)].filter(Boolean).join(' · '))
const terms = computed(() => {
  const { price, offer, later, ended } = props.card
  const running = offer && !ended ? [later ? `${t('products.soon')} ${datesText(offer, true)}` : t('costs.line.offer', { date: dayText(offer.validTo) }), offer.condition] : []
  return [originText(price), ...running].filter(Boolean).join(' · ')
})
</script>

<template>
  <li class="relative flex flex-col gap-2 rounded-lg border border-default p-3 transition-colors has-[a:hover]:border-accented">
    <div class="flex items-start gap-3">
      <ProductPicture
        :sources="picturesOf(card)"
        :icon="AISLE_ICONS[card.aisle]"
        class="size-16"
      />
      <div class="min-w-0 flex-1">
        <p>
          <NuxtLink
            :to="productPath(card)"
            class="text-highlighted after:absolute after:inset-0 after:rounded-lg hover:underline hover:decoration-1 hover:underline-offset-2 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary"
          >{{ card.name }}</NuxtLink>
        </p>
        <p class="text-sm text-muted">
          {{ [card.chain, card.brand].filter(Boolean).join(' · ') }}
        </p>
        <p class="mt-1 text-sm text-muted tabular-nums">
          <span
            v-if="price"
            class="font-semibold text-highlighted"
          >{{ price.price }}</span>
          <template v-else>
            {{ t('products.noPrice') }}
          </template>
          <template v-if="amounts">
            · {{ amounts }}
          </template>
        </p>
        <p
          v-if="terms"
          class="text-sm text-muted tabular-nums"
        >
          {{ terms }}
        </p>
        <slot />
      </div>
    </div>
    <!-- As wide as the whole, for what does not fit next to the picture. -->
    <slot name="below" />
  </li>
</template>
