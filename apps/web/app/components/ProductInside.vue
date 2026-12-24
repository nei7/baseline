<script setup lang="ts">
import { portionOf } from '@baseline/shared'
import type { ShelfCard } from '~/utils/products'

/**
 * What is in a product: how good it is for health and why, what 100 g of it has, its vitamins and
 * minerals, and what it is made of. Each of them says where it is from, and an estimate that it is one.
 */
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()
const { perText } = useProductText()
const { amountText } = useOfferText()

/** A whole pack, where its size is known and the values are for the same: millilitres of ice cream say nothing about its grams. */
const pack = computed(() => {
  const { facts, product, matched } = props.card
  if (!facts || !product || product.loose || product.amount === null || product.amount === 100 || matched?.by === 'person') return null
  return product.unit === (facts.liquid ? 'ml' : 'g') ? { amount: product.amount, unit: product.unit } : null
})
const columns = computed(() => {
  const { facts } = props.card
  if (!facts) return []
  return [
    { label: perText(facts), values: facts.per100 },
    ...(pack.value ? [{ label: t('productInside.pack', { size: amountText(pack.value) }), values: portionOf(facts.per100, pack.value.amount) }] : [])
  ]
})

/** What an offer is about somebody has said, or its name says; a product of the shop is itself. */
const nutrientsOf = computed(() => {
  const { offer, product, matched } = props.card
  return product && !matched ? { product: product.id } : { offer: offer!.id }
})
/** The answer is another one when the offer turns out to be about something else. */
const whose = computed(() => [...Object.entries(nutrientsOf.value), props.card.matched?.name].join())

/** Of which product it is and where it is from. The name is said where the card has another one. */
const said = (name: string | null | undefined, from: string | null) => [name ? t('productInside.of', { name }) : null, from].filter(Boolean).join(' ')
const otherName = computed(() => otherNameOf(props.card))
const valuesSource = computed(() => {
  const { matched, factsFrom, product } = props.card
  return matched ? said(matched.name, null) : said(product?.per100 && otherName.value, t(`productInside.valuesFrom.${factsFrom ?? 'label'}`))
})
const listSource = computed(() => {
  const { matched, ingredientsFrom, product } = props.card
  return ingredientsFrom ? said(product?.ingredients && otherName.value, t(`productInside.ingredientsFrom.${ingredientsFrom}`)) : said(matched?.name, null)
})
</script>

<template>
  <div class="grid grid-cols-1 gap-8">
    <section :aria-label="t('foodScore.title')">
      <h2 class="text-lg font-semibold text-highlighted">
        {{ t('foodScore.title') }}
      </h2>
      <template v-if="card.score">
        <ScoreLine
          :score="card.score"
          class="mt-2"
        />
        <ScoreReasons
          :score="card.score"
          class="mt-2"
        />
        <p
          v-if="card.score.basis !== 'counted'"
          class="mt-2 text-sm text-muted"
        >
          {{ t(`foodScore.basis.${card.score.basis}`) }}
        </p>
      </template>
      <p
        v-else
        class="mt-1 text-sm text-muted"
      >
        {{ t('foodScore.noneWhy') }}
      </p>
      <ScoreHow class="mt-2" />
    </section>

    <section :aria-label="t('productInside.values')">
      <h2 class="text-lg font-semibold text-highlighted">
        {{ t('productInside.values') }}
      </h2>
      <p
        v-if="!card.facts"
        class="mt-1 text-sm text-muted"
      >
        {{ t('productInside.noValues') }}
      </p>
      <ValuesTable
        v-else
        :columns="columns"
        class="mt-2"
      />
      <SourceLine
        v-if="card.facts"
        :text="valuesSource"
        :page="card.factsPage"
      />
    </section>

    <NutrientsInside
      :key="whose"
      :of="nutrientsOf"
      :size="card.facts ? perText(card.facts) : t('claims.per100g')"
    />

    <ProductIngredients
      v-if="card.ingredients"
      :text="card.ingredients"
      :source="listSource"
      :page="card.ingredientsPage"
    />
    <section
      v-else
      :aria-label="t('productInside.ingredients')"
    >
      <h2 class="text-lg font-semibold text-highlighted">
        {{ t('productInside.ingredients') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t(card.factsFrom === 'table' ? 'productInside.plainFood' : 'productInside.noIngredients') }}
      </p>
    </section>
  </div>
</template>
