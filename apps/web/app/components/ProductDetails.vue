<script setup lang="ts">
import { type ShelfCard, otherNameOf, proteinOfCard } from '~/utils/products'

/** The small print of a product: how much there is, its barcode, what its protein costs, and where all this was read. */
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()
const { amountText, dayText, monthText } = useOfferText()

/** Who has the page of the product. A copy kept on the device by an earlier version had only those of the chains. */
const listedBy = computed(() => props.card.product?.listedBy ?? 'site')

/** An offer may be about several, and its page is that of one of them. */
const otherName = computed(() => otherNameOf(props.card))

const rows = computed(() => {
  const { product, matched, factsFrom } = props.card
  const protein = proteinOfCard(props.card)
  return [
    { name: 'size', value: product && (product.loose ? t('products.loose') : amountText(product)) },
    // The word of the person counts: the model may have taken a product like it.
    { name: 'barcode', value: product?.barcode ?? (matched?.by === 'person' ? matched.barcode : null) },
    // Of juice it would only say that there is none.
    { name: 'protein', value: protein === null || protein < 1 ? null : t(factsFrom === 'alike' ? 'productPage.details.gramsAbout' : 'productPage.details.grams', { n: formatDecimal(protein, 1) }) },
    listedBy.value === 'brand'
      ? { name: 'photographedOn', value: product?.photographedOn && monthText(product.photographedOn) }
      : { name: `readOn.${listedBy.value}`, value: product && dayText(product.readOn) }
  ].filter(({ value }) => value)
})
</script>

<template>
  <section
    v-if="rows.length > 0"
    :aria-label="t('productPage.details.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productPage.details.title') }}
    </h2>
    <p
      v-if="otherName"
      class="mt-1 text-sm text-muted"
    >
      {{ t('productInside.of', { name: otherName }) }}
    </p>
    <dl class="mt-2 divide-y divide-default text-sm">
      <div
        v-for="{ name, value } in rows"
        :key="name"
        class="flex justify-between gap-3 py-1.5"
      >
        <dt class="text-muted">
          {{ t(`productPage.details.${name}`) }}
        </dt>
        <dd class="min-w-0 text-right text-default tabular-nums">
          {{ value }}
        </dd>
      </div>
    </dl>
    <a
      v-if="card.product"
      :href="card.product.url"
      target="_blank"
      rel="noopener noreferrer"
      class="mt-2 inline-flex items-center gap-1 text-sm underline decoration-1 underline-offset-2"
    >{{ t(`products.openAt.${listedBy}`) }}<UIcon
      name="i-lucide-external-link"
      class="size-4"
      aria-hidden="true"
    /></a>
  </section>
</template>
