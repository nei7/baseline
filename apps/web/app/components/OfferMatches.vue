<script setup lang="ts">
import { TAP_WATER, kitchenName } from '@baseline/shared'

/**
 * The offers that hold today for one thing to buy: the best one, and the rest on request. Names
 * are matched by a rule of thumb, so the name from the leaflet always stands next to the price.
 */
const props = defineProps<{ name: string }>()

const { t } = useI18n()
const store = useOffersStore()
const { priceText, datesText } = useOfferText()

const offers = computed(() => (props.name === TAP_WATER ? [] : store.offersFor(kitchenName(props.name))))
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
        v-for="offer in shown"
        :key="offer.id"
        class="flex gap-1.5"
      >
        <UIcon
          name="i-lucide-tag"
          class="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span class="min-w-0">
          <span class="block text-default tabular-nums">{{ t('offers.at', { chain: offer.chain }) }} {{ [priceText(offer) ?? offer.condition, datesText(offer)].join(', ') }}</span>
          <span class="block text-muted">{{ [offer.name, priceText(offer) && offer.condition, offer.leafletUrl && t('offers.uncheckedShort')].filter(Boolean).join(' · ') }}</span>
        </span>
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
