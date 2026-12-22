<script setup lang="ts">
import { BARRETT_2024, FOOD_SCORE_EVIDENCE, MONTEIRO_2019 } from '@baseline/shared'
import type { ShelfCard } from '~/utils/products'

/**
 * What is in a product: how good it is for health and why, what 100 g of it has, and what it is made
 * of. Each of them says where it is from, and an estimate that it is one.
 */
const props = defineProps<{ card: ShelfCard }>()

const { t } = useI18n()
const { perText } = useProductText()
const { amountText } = useOfferText()

const reasons = computed(() =>
  (['raises', 'lowers'] as const)
    .map(sign => ({ sign, words: (props.card.score?.[sign] ?? []).map(reason => t(`foodScore.reasons.${reason}`)).join(', ') }))
    .filter(({ words }) => words !== '')
)

/** The names come in small letters: an E number has a large one. */
const industrial = computed(() => (props.card.score?.industrial ?? []).join(', ').replace(/\be(?= ?\d{3})/g, 'E'))

const ROWS = ['kcal', 'fatG', 'satFatG', 'carbsG', 'sugarsG', 'fiberG', 'proteinG', 'saltG'] as const
type Row = (typeof ROWS)[number]
const isPart = (row: Row) => row === 'satFatG' || row === 'sugarsG'
const shown = (row: Row, value: number) => t(row === 'kcal' ? 'productInside.kcal' : 'productInside.grams', { n: formatDecimal(value, row === 'kcal' ? 0 : row === 'saltG' ? 2 : 1) })

/** A whole pack, where its size is known and the values are for the same: millilitres of ice cream say nothing about its grams. */
const pack = computed(() => {
  const { facts, product, matched } = props.card
  if (!facts || !product || product.loose || product.amount === null || product.amount === 100 || matched?.by === 'person') return null
  return product.unit === (facts.liquid ? 'ml' : 'g') ? { amount: product.amount, unit: product.unit } : null
})
const rows = computed(() => {
  const per100 = props.card.facts?.per100
  if (!per100) return []
  return ROWS.map((row) => {
    const value = per100[row]
    return {
      row,
      label: t(`productInside.rows.${row}`),
      part: isPart(row),
      of100: value === null ? null : shown(row, value),
      ofPack: value === null || !pack.value ? null : shown(row, value * pack.value.amount / 100)
    }
  })
})

const sources = [BARRETT_2024, MONTEIRO_2019]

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
        <div
          v-if="reasons.length > 0 || card.score.industrial.length > 0"
          class="mt-2 grid gap-1 text-sm"
        >
          <p
            v-for="{ sign, words } in reasons"
            :key="sign"
          >
            <span class="text-muted">{{ t(`foodScore.${sign}`) }}</span>
            {{ words }}
          </p>
          <p v-if="card.score.industrial.length > 0">
            <span class="text-muted">{{ t('foodScore.industrial') }}</span>
            {{ industrial }}
          </p>
        </div>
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
      <details class="mt-2 text-sm text-muted">
        <summary class="cursor-pointer">
          {{ t('foodScore.how') }}
        </summary>
        <div class="mt-2 grid gap-2">
          <p>{{ t('foodScore.howBody') }}</p>
          <p>{{ t('foodScore.howBands') }}</p>
          <p>{{ t('foodScore.howOurs') }}</p>
          <p>
            <EvidenceBadge :grade="FOOD_SCORE_EVIDENCE" />
            {{ t('foodScore.howSure') }}
          </p>
          <p>{{ t('foodScore.howWhole') }}</p>
          <ul class="grid gap-1">
            <li
              v-for="source in sources"
              :key="source.url"
            >
              <a
                :href="source.url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline decoration-1 underline-offset-2"
              >{{ source.citation }}</a>
            </li>
          </ul>
        </div>
      </details>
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
      <table
        v-else
        class="mt-2 w-full text-sm"
      >
        <thead>
          <tr class="border-b border-default text-muted">
            <td />
            <th
              scope="col"
              class="py-1.5 pl-3 text-right font-normal"
            >
              {{ perText(card.facts) }}
            </th>
            <th
              v-if="pack"
              scope="col"
              class="py-1.5 pl-3 text-right font-normal"
            >
              {{ t('productInside.pack', { size: amountText(pack) }) }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="{ row, label, part, of100, ofPack } in rows"
            :key="row"
          >
            <th
              scope="row"
              class="py-1.5 text-left font-normal"
              :class="part ? 'pl-4 text-muted' : 'text-default'"
            >
              {{ label }}
            </th>
            <td
              v-if="of100 === null"
              :colspan="pack ? 2 : 1"
              class="py-1.5 pl-3 text-right text-muted"
            >
              {{ t('productInside.unknown') }}
            </td>
            <template v-else>
              <td class="py-1.5 pl-3 text-right text-default tabular-nums">
                {{ of100 }}
              </td>
              <td
                v-if="pack"
                class="py-1.5 pl-3 text-right text-default tabular-nums"
              >
                {{ ofPack }}
              </td>
            </template>
          </tr>
        </tbody>
      </table>
      <p
        v-if="card.facts"
        class="mt-2 text-sm text-muted"
      >
        {{ valuesSource }}
      </p>
    </section>

    <ProductIngredients
      v-if="card.ingredients"
      :text="card.ingredients"
      :source="listSource"
    />
    <!-- An apple or an egg has no list to look for. -->
    <section
      v-else-if="card.factsFrom !== 'table'"
      :aria-label="t('productInside.ingredients')"
    >
      <h2 class="text-lg font-semibold text-highlighted">
        {{ t('productInside.ingredients') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('productInside.noIngredients') }}
      </p>
    </section>
  </div>
</template>
