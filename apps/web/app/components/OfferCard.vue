<script setup lang="ts">
import { type Aisle, type Offer, aisleOf, proteinPerZloty } from '@baseline/shared'

/**
 * One offer: what it looks like, on which aisle it stands, its price and days, and what is known
 * of the product. A row with a small picture on a phone, a card with a large one where there is room.
 */
const props = defineProps<{
  offer: Offer
  /** It has not begun yet: both its days are said. */
  later: boolean
  onList: boolean
  /** Says how much protein a złoty buys, when the offers are sorted by it. */
  showProtein: boolean
}>()
const emit = defineEmits<{ look: [], edit: [], remove: [], add: [] }>()

const { t } = useI18n()
const { offerText, datesText } = useOfferText()
const { shortText, claimsFor } = useProductText()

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
const aisle = computed(() => aisleOf({ name: props.offer.product, category: props.offer.category }))

/** The place on the page where the offer stood, else a photo of its product; the next one when a picture does not come. */
const pictures = computed(() => {
  const { id, hasPicture, matched } = props.offer
  return [
    ...(hasPicture ? [`/api/v1/offers/${id}/picture`] : []),
    ...(matched?.hasPicture && matched.barcode ? [`/api/v1/products/${matched.barcode}/picture`] : [])
  ]
})
const missing = ref<string[]>([])
const picture = computed(() => pictures.value.find(url => !missing.value.includes(url)) ?? null)

const protein = computed(() => (props.showProtein && props.offer.matched ? proteinPerZloty(props.offer, props.offer.matched.per100.proteinG) : null))
</script>

<template>
  <li class="flex gap-3 rounded-lg border border-default p-3 sm:flex-col">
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
        :name="AISLE_ICONS[aisle]"
        class="size-8 sm:size-12"
      />
    </button>

    <div class="flex min-w-0 flex-1 flex-col">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 pt-1">
          <UBadge
            :label="t(`shopping.aisles.${aisle}`)"
            :icon="AISLE_ICONS[aisle]"
            color="neutral"
            variant="outline"
          />
        </div>
        <div class="flex shrink-0">
          <UButton
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('offers.editNamed', { name: offer.name })"
            @click="emit('edit')"
          />
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('offers.removeNamed', { name: offer.name })"
            @click="emit('remove')"
          />
        </div>
      </div>

      <p class="mt-1 text-highlighted">
        {{ offer.name }}
      </p>
      <p class="text-sm text-default tabular-nums">
        {{ offerText(offer) }}
      </p>
      <p class="text-sm text-muted tabular-nums">
        {{ datesText(offer, later) }}<template v-if="offer.regularPriceGr !== null">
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
          v-if="protein !== null"
          class="text-sm text-default tabular-nums"
        >
          {{ t('offers.proteinPerZloty', { n: formatDecimal(protein, 1) }) }}
        </p>
        <ProductClaims
          :claims="claimsFor(offer.matched)"
          class="mt-1"
        />
      </template>
      <p
        v-if="offer.leafletUrl"
        class="mt-1 text-sm text-muted"
      >
        {{ t('offers.unchecked') }}
        <a
          :href="offer.leafletUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ t('offers.seeLeaflet') }}</a>
      </p>

      <!-- At the bottom of the card, so that the buttons of a row of cards stand in one line. -->
      <div class="mt-auto flex flex-wrap gap-2 pt-2">
        <UButton
          :label="onList ? t('offers.onList') : t('offers.toList')"
          :aria-label="onList ? t('offers.onListNamed', { name: offer.product }) : t('offers.toListNamed', { name: offer.product })"
          :icon="onList ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
          :disabled="onList"
          color="neutral"
          variant="outline"
          size="sm"
          @click="emit('add')"
        />
        <UButton
          :label="t('offers.preview.open')"
          :aria-label="t('offers.preview.openNamed', { name: offer.name })"
          icon="i-lucide-eye"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="emit('look')"
        />
      </div>
    </div>
  </li>
</template>
