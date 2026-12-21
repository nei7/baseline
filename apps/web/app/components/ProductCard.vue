<script setup lang="ts">
import type { Aisle } from '@baseline/shared'
import { type ShelfCard, picturesOf } from '~/utils/products'

/**
 * One product of a shop, or an offer: what it looks like, where it is sold and on which aisle, what
 * it costs, for an offer until when and what has to be done to get it, other offers for the same
 * thing, and how good it is for health. A thing whose offer is over is a product, with a word on
 * its last offer. A row with a small picture on a phone, a card with a large one where there is room.
 */
const props = defineProps<{
  card: ShelfCard
  onList: boolean
  /** Picked to cook from. */
  picked: boolean
  /** Says how much protein a złoty buys, when the cards are sorted by it. */
  showProtein: boolean
}>()
const emit = defineEmits<{ look: [], edit: [], remove: [], add: [], pick: [], price: [] }>()

const { t } = useI18n()
const { amountText, priceParts, offerText, datesText, dayText } = useOfferText()
const { shortText } = useProductText()

const AISLE_ICONS: Record<Aisle, string> = {
  produce: 'i-lucide-carrot',
  bakery: 'i-lucide-croissant',
  dairy: 'i-lucide-milk',
  meat: 'i-lucide-beef',
  fish: 'i-lucide-fish',
  dry: 'i-lucide-wheat',
  canned: 'i-lucide-soup',
  seasoning: 'i-lucide-leaf',
  sweets: 'i-lucide-candy',
  drinks: 'i-lucide-cup-soda',
  frozen: 'i-lucide-snowflake',
  other: 'i-lucide-package'
}

/** The next one when a picture does not come. */
const pictures = computed(() => picturesOf(props.card))
const missing = ref<string[]>([])
const picture = computed(() => pictures.value.find(url => !missing.value.includes(url)) ?? null)

const price = computed(() => (props.card.price ? priceParts(props.card.price) : null))

/** Without an offer that holds or begins later, the card stands for the product. */
const asProduct = computed(() => props.card.offer === null || props.card.ended)
/** Offers that are over say nothing more than the last one does. */
const others = computed(() => props.card.more.filter(({ ended }) => !ended))

/** How much there is, unless the name or the price ("3,99 zł/kg") has said it. */
const size = computed(() => {
  const { price: known, product, name } = props.card
  if (product?.loose && !known) return t('products.loose')
  const isPriced = known !== null && known.amount !== null
  if (isPriced && price.value?.perUnit === null) return null
  const { amount, unit } = isPriced ? known : (product ?? { amount: null, unit: null })
  return amount === null || unit === null || nameSaysSize(name, amount, unit) ? null : amountText({ amount, unit })
})

/** Where a price outside an offer comes from. */
const origin = computed(() => {
  const { price: known } = props.card
  if (!known || known.source === 'offer') return null
  if (known.source === 'before') return known.seenOn ? t('costs.line.leaflet', { date: dayText(known.seenOn) }) : t('products.outsideOffer')
  return t(`costs.line.${known.source}`, { date: dayText(known.seenOn!) })
})

const protein = computed(() => (props.showProtein ? proteinOfCard(props.card) : null))
</script>

<template>
  <li class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg border border-default p-3 sm:flex sm:flex-col">
    <!-- The same as "Podgląd" below, for a finger or a mouse: the keyboard and a screen reader have that one. -->
    <button
      type="button"
      class="flex size-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-default sm:h-44 sm:w-full"
      :class="picture ? 'bg-white' : 'bg-elevated/50 text-muted'"
      tabindex="-1"
      aria-hidden="true"
      @click="emit('look')"
    >
      <img
        v-if="picture"
        :key="picture"
        :src="picture"
        alt=""
        loading="lazy"
        class="size-full object-contain"
        @error="missing.push(picture)"
      >
      <UIcon
        v-else
        :name="AISLE_ICONS[card.aisle]"
        class="size-8 sm:size-12"
      />
    </button>

    <div class="min-w-0 sm:mt-3">
      <div class="flex items-start justify-between gap-2">
        <div class="flex min-w-0 flex-wrap gap-1.5 pt-1">
          <UBadge
            v-if="!asProduct"
            :label="card.later ? t('products.soon') : t('products.onOffer')"
            icon="i-lucide-tag"
            :variant="card.later ? 'subtle' : 'solid'"
          />
          <UBadge
            :label="card.chain"
            icon="i-lucide-store"
            color="neutral"
            variant="subtle"
          />
          <UBadge
            :label="t(`shopping.aisles.${card.aisle}`)"
            :icon="AISLE_ICONS[card.aisle]"
            color="neutral"
            variant="outline"
          />
        </div>
        <div
          v-if="card.offer"
          class="flex shrink-0"
        >
          <UButton
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('offers.editNamed', { name: card.name })"
            @click="emit('edit')"
          />
          <!-- A product of the shop stays anyway. -->
          <UButton
            v-if="!card.ended || !card.product"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="card.ended ? t('products.forgetNamed', { name: card.name }) : t('offers.removeNamed', { name: card.name })"
            @click="emit('remove')"
          />
        </div>
      </div>

      <p class="mt-1.5 text-highlighted">
        {{ card.name }}
      </p>
      <p
        v-if="card.brand"
        class="text-sm text-muted"
      >
        {{ card.brand }}
      </p>

      <p class="mt-1 tabular-nums">
        <span
          v-if="price"
          class="text-lg font-semibold text-highlighted"
        >{{ price.price }}</span>
        <span
          v-else-if="asProduct"
          class="text-sm text-muted"
        >{{ t('products.noPrice') }}</span>
        <span
          v-if="price?.perUnit || size"
          class="text-sm text-muted"
        >{{ price || asProduct ? ' · ' : '' }}{{ [price?.perUnit, size].filter(Boolean).join(' · ') }}</span>
        <span
          v-if="!price && asProduct"
          class="text-sm text-muted"
        > · <button
          type="button"
          class="cursor-pointer underline decoration-1 underline-offset-2"
          :aria-label="t('products.typePriceNamed', { name: card.name })"
          @click="emit('price')"
        >{{ t('products.typePrice') }}</button></span>
      </p>
      <p
        v-if="origin"
        class="text-sm text-muted tabular-nums"
      >
        {{ origin }}<template v-if="card.price?.paidId">
          · <button
            type="button"
            class="cursor-pointer underline decoration-1 underline-offset-2"
            :aria-label="t('products.fixPriceNamed', { name: card.name })"
            @click="emit('price')"
          >
            {{ t('products.fixPrice') }}
          </button>
        </template>
      </p>
      <p
        v-if="card.offer && card.ended"
        class="text-sm text-muted tabular-nums"
      >
        {{ t('products.lastOffer', { offer: [offerText(card.offer), datesText(card.offer, true)].filter(Boolean).join(' · ') }) }}
      </p>
      <p
        v-else-if="card.offer"
        class="text-sm text-muted tabular-nums"
      >
        {{ datesText(card.offer, card.later) }}<template v-if="card.offer.regularPriceGr !== null && card.price?.source === 'offer'">
          · {{ t('offers.before', { price: formatPrice(card.offer.regularPriceGr) }) }}
        </template>
      </p>
      <p
        v-if="card.offer?.condition && !card.ended"
        class="mt-1 text-sm text-default"
      >
        <span class="text-muted">{{ t('products.todo') }}</span> {{ card.offer.condition }}
      </p>
      <p
        v-for="{ offer: other, later } in others"
        :key="other.id"
        class="mt-1 text-sm text-muted tabular-nums"
      >
        {{ t('products.otherOffer', { offer: [offerText(other), datesText(other, later)].filter(Boolean).join(' · ') }) }}
      </p>

      <ScoreLine
        v-if="card.score"
        :score="card.score"
        class="mt-2"
      />
      <!-- Of an offer nobody has said anything about there is nothing to say either. -->
      <p
        v-else-if="card.product || card.facts"
        class="mt-2 text-sm text-muted"
      >
        {{ t('foodScore.none') }}
      </p>
      <template v-if="card.facts">
        <p class="mt-1 text-sm text-muted tabular-nums">
          <template v-if="card.matched">
            {{ card.matched.name }} ·
          </template>{{ shortText(card.facts, card.factsFrom) }}<template v-if="card.matched?.by === 'model'">
            · {{ t('offers.matchedByModel') }}
          </template>
        </p>
        <p
          v-if="protein !== null"
          class="text-sm text-default tabular-nums"
        >
          {{ t(card.factsFrom === 'alike' ? 'products.proteinPerZlotyAbout' : 'products.proteinPerZloty', { n: formatDecimal(protein, 1) }) }}
        </p>
        <ProductClaims
          :claims="card.claims"
          class="mt-1"
        />
      </template>
      <p
        v-if="card.offer?.leafletUrl"
        class="mt-1 text-sm text-muted"
      >
        {{ t('offers.unchecked') }}
        <a
          :href="card.offer.leafletUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ t('offers.seeLeaflet') }}</a>
      </p>
      <p
        v-else-if="card.product"
        class="mt-1 text-sm text-muted"
      >
        <a
          :href="card.product.url"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
          :aria-label="t('products.onSiteNamed', { name: card.name })"
        >{{ t('products.onSite') }}</a>
      </p>
    </div>

    <!-- At the bottom of the card, so that the buttons of a row of cards stand in one line. -->
    <div class="col-span-2 mt-auto flex flex-wrap gap-2 pt-3">
      <UButton
        :label="onList ? t('products.onList') : t('products.toList')"
        :aria-label="onList ? t('products.onListNamed', { name: card.listed }) : t('products.toListNamed', { name: card.listed })"
        :icon="onList ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
        :disabled="onList"
        color="neutral"
        variant="outline"
        size="sm"
        @click="emit('add')"
      />
      <UButton
        :label="t('products.toMeal')"
        :aria-label="t('products.toMealNamed', { name: card.listed })"
        :aria-pressed="picked"
        :icon="picked ? 'i-lucide-check' : 'i-lucide-chef-hat'"
        :color="picked ? 'primary' : 'neutral'"
        :variant="picked ? 'subtle' : 'outline'"
        size="sm"
        @click="emit('pick')"
      />
      <UButton
        :label="t('offers.preview.open')"
        :aria-label="t('offers.preview.openNamed', { name: card.name })"
        icon="i-lucide-eye"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="emit('look')"
      />
    </div>
  </li>
</template>
