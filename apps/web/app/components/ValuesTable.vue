<script setup lang="ts">
import type { Macros, OptionalMacro } from '@baseline/shared'

/** Energy, fat, carbohydrate, fibre, protein and salt, in the order of a label, in one or two amounts of a thing. */
const props = defineProps<{
  /** What each column is of, and the values. What is unknown is unknown in all of them. */
  columns: { label: string, values: Macros }[]
  /** Values that were summed up without some of the ingredients. */
  atLeast?: readonly OptionalMacro[]
}>()

const { t } = useI18n()

const ROWS = ['kcal', 'fatG', 'satFatG', 'carbsG', 'sugarsG', 'fiberG', 'proteinG', 'saltG'] as const
type Row = (typeof ROWS)[number]
const isPart = (row: Row) => row === 'satFatG' || row === 'sugarsG'
const amountText = (row: Row, value: number) => t(row === 'kcal' ? 'productInside.kcal' : 'productInside.grams', { n: formatDecimal(value, row === 'kcal' ? 0 : row === 'saltG' ? 2 : 1) })
const isAtLeast = (row: Row) => props.atLeast?.some(key => key === row) ?? false
const shown = (row: Row, value: number) => {
  const text = amountText(row, value)
  return isAtLeast(row) ? t('productInside.atLeast', { value: text }) : text
}

const rows = computed(() =>
  ROWS.map((row) => {
    const values = props.columns.map(({ values }) => values[row])
    return { row, label: t(`productInside.rows.${row}`), part: isPart(row), cells: values.includes(null) ? null : values.map(value => shown(row, value!)) }
  })
)
</script>

<template>
  <table class="w-full text-sm">
    <thead>
      <tr class="border-b border-default text-muted">
        <td />
        <th
          v-for="{ label } in columns"
          :key="label"
          scope="col"
          class="py-1.5 pl-3 text-right font-normal"
        >
          {{ label }}
        </th>
      </tr>
    </thead>
    <tbody class="divide-y divide-default">
      <tr
        v-for="{ row, label, part, cells } in rows"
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
          v-if="cells === null"
          :colspan="columns.length"
          class="py-1.5 pl-3 text-right text-muted"
        >
          {{ t('productInside.unknown') }}
        </td>
        <template v-else>
          <td
            v-for="(cell, at) in cells"
            :key="at"
            class="py-1.5 pl-3 text-right text-default tabular-nums"
            :class="{ 'whitespace-nowrap': !isAtLeast(row) }"
          >
            {{ cell }}
          </td>
        </template>
      </tr>
    </tbody>
  </table>
</template>
