<script setup lang="ts">
import { type ShelfCard, alikeCards } from '~/utils/products'

/** Things of the same kind in any chain, to look at instead. Nothing at all when there are none. */
const props = defineProps<{ card: ShelfCard, cards: readonly ShelfCard[] }>()

const { t } = useI18n()

const alike = computed(() => alikeCards(props.card, props.cards))
const STEP = 6
const count = ref(STEP)
</script>

<template>
  <section
    v-if="alike.length > 0"
    :aria-label="t('productPage.alike.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.alike.title') }}
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ t('productPage.alike.lead') }}
    </p>
    <ul class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <ProductRow
        v-for="other in alike.slice(0, count)"
        :key="other.id"
        :card="other"
      >
        <!-- At the bottom, so that the scores of a row of cards stand in one line. -->
        <template
          v-if="other.score"
          #below
        >
          <ScoreLine
            :score="other.score"
            class="mt-auto"
          />
        </template>
      </ProductRow>
    </ul>
    <UButton
      v-if="alike.length > count"
      :label="t('products.more')"
      icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
      class="mt-3"
      @click="count += STEP"
    />
  </section>
</template>
