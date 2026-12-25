<script setup lang="ts">
import { type ShelfCard, chainsOf, isNameAlone, isUnconfirmed, picturesOf, productPath } from '~/utils/products'

/**
 * One product of a shop, or an offer: what it looks like, where it is sold and on which aisle, what
 * it costs, for an offer until when and what has to be done to get it, other offers for the same
 * thing, and how good it is for health. A thing whose offer is over is a product, with a word on
 * its last offer. A row with a small picture on a phone, a card with a large one where there is room.
 * All of it leads to the page of the product; what can be done at once lies above that link.
 */
const props = defineProps<{
  card: ShelfCard
  onList: boolean
  /** Picked to cook from. */
  picked: boolean
  /** Says how much protein a złoty buys, when the cards are sorted by it. */
  showProtein: boolean
}>()
const emit = defineEmits<{ edit: [], remove: [], add: [], pick: [], price: [] }>()

const { t } = useI18n()
const { offerText, datesText, monthText } = useOfferText()
const { shortText } = useProductText()
const { isProduct, priceOf, sizeOf, originText, isPaidToday } = useCardText()

const pictures = computed(() => picturesOf(props.card))
const price = computed(() => priceOf(props.card))
const asProduct = computed(() => isProduct(props.card))
/** Offers that are over say nothing more than the last one does. */
const others = computed(() => props.card.more.filter(({ ended }) => !ended))
const size = computed(() => sizeOf(props.card))
const origin = computed(() => originText(props.card))
/** The day somebody took its photo: nobody has seen it in the shop since, as far as the app knows. */
const lastSeen = computed(() => (isUnconfirmed(props.card) ? props.card.product!.photographedOn : null))
/** In how many other chains the very same thing is. */
const alsoIn = computed(() => chainsOf(props.card) - 1)
const protein = computed(() => (props.showProtein ? proteinOfCard(props.card) : null))
</script>

<template>
  <li class="relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg border border-default p-3 transition-colors has-[a[data-page]:hover]:border-accented sm:flex sm:flex-col">
    <ProductPicture
      :sources="pictures"
      :icon="AISLE_ICONS[card.aisle]"
      icon-class="size-8 sm:size-12"
      class="size-20 sm:h-44 sm:w-full"
    />

    <div class="min-w-0 sm:mt-3">
      <!-- The badges flow around the buttons and under them: on a small screen the name of an aisle needs the whole row, or two. -->
      <div class="flow-root">
        <div
          v-if="card.offer"
          class="relative z-10 float-right ml-0.5 flex"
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
        <div class="-mr-1.5 -mb-1.5 pt-1">
          <UBadge
            v-if="!asProduct"
            :label="card.later ? t('products.soon') : t('products.onOffer')"
            icon="i-lucide-tag"
            :variant="card.later ? 'subtle' : 'solid'"
            class="mr-1.5 mb-1.5 align-top"
          />
          <UBadge
            :label="card.chain"
            icon="i-lucide-store"
            color="neutral"
            variant="subtle"
            class="mr-1.5 mb-1.5 align-top"
          />
          <span
            v-if="alsoIn > 0"
            class="mr-2 mb-1.5 inline-block text-sm text-muted"
          >{{ t('products.alsoIn', { n: alsoIn }, alsoIn) }}</span>
          <UBadge
            :label="t(`shopping.aisles.${card.aisle}`)"
            :icon="AISLE_ICONS[card.aisle]"
            color="neutral"
            variant="outline"
            :ui="{ label: 'whitespace-normal' }"
            class="mr-1.5 mb-1.5 max-w-[calc(100%-0.375rem)] align-top"
          />
        </div>
      </div>

      <p class="mt-1.5 text-highlighted">
        <NuxtLink
          :to="productPath(card)"
          data-page
          class="after:absolute after:inset-0 after:rounded-lg hover:underline hover:decoration-1 hover:underline-offset-2 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary"
        >{{ card.name }}</NuxtLink>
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
          class="relative z-10 cursor-pointer underline decoration-1 underline-offset-2"
          :aria-label="t('products.typePriceNamed', { name: card.name })"
          @click="emit('price')"
        >{{ t('products.typePrice') }}</button></span>
      </p>
      <p
        v-if="lastSeen"
        class="text-sm text-muted"
      >
        {{ t('products.unconfirmed', { month: monthText(lastSeen) }) }}
      </p>
      <p
        v-if="origin"
        class="text-sm text-muted tabular-nums"
      >
        {{ origin }}<template v-if="card.price?.source === 'paid'">
          · <button
            type="button"
            class="relative z-10 cursor-pointer underline decoration-1 underline-offset-2"
            :aria-label="isPaidToday(card) ? t('products.fixPriceNamed', { name: card.name }) : t('products.newPriceNamed', { name: card.name })"
            @click="emit('price')"
          >
            {{ isPaidToday(card) ? t('products.fixPrice') : t('products.newPrice') }}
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
        {{ !card.facts && isNameAlone(card) ? t('products.nameAlone') : t('foodScore.none') }}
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
          class="relative z-10 underline decoration-1 underline-offset-2"
        >{{ t('offers.seeLeaflet') }}</a>
      </p>
    </div>

    <!-- At the bottom of the card, so that the buttons of a row of cards stand in one line. -->
    <div class="col-span-2 mt-auto flex flex-wrap gap-2 pt-3">
      <UButton
        :label="onList ? t('products.onList') : t('products.toList')"
        :aria-label="onList ? t('products.onListNamed', { name: card.listed }) : t('products.toListNamed', { name: card.listed })"
        :icon="onList ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
        :aria-disabled="onList"
        color="neutral"
        variant="outline"
        size="sm"
        class="relative z-10"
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
        class="relative z-10"
        @click="emit('pick')"
      />
    </div>
  </li>
</template>
