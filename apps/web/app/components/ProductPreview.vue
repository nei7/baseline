<script setup lang="ts">
import type { ShelfCard } from '~/utils/products'

/** A closer look at a product that is not on offer: its photograph and what is in it. An offer has a look of its own (OfferPreview). */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()

const picture = computed(() => (props.card.product?.hasPicture ? `/api/v1/shop-products/${props.card.product.id}/picture` : null))
/** A picture that did not come: an empty frame says less than none. */
const missing = ref(false)
</script>

<template>
  <UModal
    v-model:open="open"
    :title="card.name"
    :description="[card.chain, card.brand].filter(Boolean).join(' · ')"
  >
    <template #body>
      <div class="grid gap-5">
        <img
          v-if="picture && !missing"
          :src="picture"
          :alt="t('products.photo')"
          class="max-h-72 w-full rounded-lg border border-default bg-white object-contain"
          @error="missing = true"
        >
        <ProductInside :card="card" />
      </div>
    </template>
  </UModal>
</template>
