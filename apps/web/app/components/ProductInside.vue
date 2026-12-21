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

const reasons = computed(() =>
  (['raises', 'lowers'] as const)
    .map(sign => ({ sign, words: (props.card.score?.[sign] ?? []).map(reason => t(`foodScore.reasons.${reason}`)).join(', ') }))
    .filter(({ words }) => words !== '')
)

const ROWS = ['kcal', 'fatG', 'satFatG', 'carbsG', 'sugarsG', 'fiberG', 'proteinG', 'saltG'] as const
const isPart = (row: typeof ROWS[number]) => row === 'satFatG' || row === 'sugarsG'
const rows = computed(() => {
  const per100 = props.card.facts?.per100
  if (!per100) return []
  return ROWS.map((row) => {
    const value = per100[row]
    const shown = value === null ? t('productInside.unknown') : t(row === 'kcal' ? 'productInside.kcal' : 'productInside.grams', { n: formatDecimal(value, row === 'kcal' ? 0 : row === 'saltG' ? 2 : 1) })
    return { row, label: t(`productInside.rows.${row}`), shown, part: isPart(row) }
  })
})

/** A list is that of the product of the shop. When the person said the offer is about another one, it is not of that. */
const ingredients = computed(() => (props.card.matched?.by === 'person' ? null : (props.card.product?.ingredients ?? null)))
const ingredientsFrom = computed(() => props.card.product?.ingredientsFrom ?? 'label')

const sources = [BARRETT_2024, MONTEIRO_2019]
</script>

<template>
  <div class="grid gap-5">
    <section :aria-label="t('foodScore.title')">
      <h3 class="font-medium text-highlighted">
        {{ t('foodScore.title') }}
      </h3>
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
            {{ card.score.industrial.join(', ') }}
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

    <section
      v-if="card.facts"
      :aria-label="t('productInside.values', { per: perText(card.facts) })"
    >
      <h3 class="font-medium text-highlighted">
        {{ t('productInside.values', { per: perText(card.facts) }) }}
      </h3>
      <dl class="mt-1 divide-y divide-default text-sm">
        <div
          v-for="{ row, label, shown, part } in rows"
          :key="row"
          class="flex justify-between gap-3 py-1.5"
        >
          <dt :class="part ? 'pl-4 text-muted' : 'text-default'">
            {{ label }}
          </dt>
          <dd class="text-default tabular-nums">
            {{ shown }}
          </dd>
        </div>
      </dl>
      <ProductClaims
        :claims="card.claims"
        class="mt-2"
      />
      <p class="mt-2 text-sm text-muted">
        {{ card.matched ? t('productInside.of', { name: card.matched.name }) : t(`productInside.valuesFrom.${card.factsFrom ?? 'label'}`) }}
      </p>
    </section>

    <section
      v-if="ingredients"
      :aria-label="t('productInside.ingredients')"
    >
      <h3 class="font-medium text-highlighted">
        {{ t('productInside.ingredients') }}
      </h3>
      <p class="mt-1 text-sm wrap-break-word text-default">
        {{ ingredients }}
      </p>
      <p class="mt-2 text-sm text-muted">
        {{ t(`productInside.ingredientsFrom.${ingredientsFrom}`) }}
      </p>
    </section>
  </div>
</template>
