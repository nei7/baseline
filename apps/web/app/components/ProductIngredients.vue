<script setup lang="ts">
import { type SourcePage, substancesOf } from '@baseline/shared'

/**
 * What a product is made of, taken apart: every substance by itself, in the order of the label,
 * with the added vitamins and minerals by their kind, for there may be thirty of them. The words
 * of the label stay a tap away: they are what counts.
 */
const props = defineProps<{
  text: string
  /** Where the list is from, in words. */
  source: string
  /** The page of its maker or of another shop, where it is from one. */
  page: SourcePage | null
}>()

const { t } = useI18n()

const list = computed(() => substancesOf(props.text))
const laid = computed(() => laidOut(list.value.items))
const rows = computed(() => laid.value.rows)

/** Rows shown before the rest is asked for. */
const ENOUGH = 14
/** How many of the rows are shown at first: all of them, unless a good deal would be left. */
const first = computed(() => {
  let lines = 0
  const cut = rows.value.findIndex(item => (lines += linesOf(item)) >= ENOUGH) + 1
  const left = rows.value.slice(cut).reduce((sum, item) => sum + linesOf(item), 0)
  return cut === 0 || left < 6 ? rows.value.length : cut
})
const whole = ref(false)
watch(() => props.text, () => (whole.value = false))
</script>

<template>
  <section :aria-label="t('productInside.ingredients')">
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('productInside.ingredients') }}
    </h2>
    <p
      v-if="rows.length > 1"
      class="mt-1 text-sm text-muted"
    >
      {{ t('productInside.ingredientOrder') }}
    </p>
    <SubstanceRows
      v-if="rows.length > 0"
      :items="whole ? rows : rows.slice(0, first)"
      class="mt-2 text-sm"
    />
    <UButton
      v-if="!whole && first < rows.length"
      :label="t('productInside.allIngredients')"
      icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
      size="sm"
      class="mt-3"
      @click="whole = true"
    />

    <SubstanceGroups
      v-if="laid.groups.length > 0"
      :groups="laid.groups"
      class="mt-3 text-sm"
    />

    <p
      v-for="{ mark, text: said } in list.notes"
      :key="mark"
      class="mt-2 text-sm text-muted"
    >
      <sup>{{ mark }}</sup> {{ said }}
    </p>
    <p
      v-if="list.rest"
      class="mt-2 text-sm text-default"
    >
      {{ list.rest }}
    </p>
    <details class="mt-3 text-sm text-muted">
      <summary class="cursor-pointer">
        {{ t('productInside.asPrinted') }}
      </summary>
      <p class="mt-2 wrap-break-word text-default">
        {{ text }}
      </p>
    </details>
    <SourceLine
      :text="source"
      :page="page"
    />
    <p class="mt-1 text-sm text-muted">
      {{ t('productInside.mayDiffer') }}
    </p>
  </section>
</template>
