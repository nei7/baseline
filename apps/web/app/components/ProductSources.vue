<script setup lang="ts">
/** Where the products are from, and of which days: each chain is looked through on its own. */
const { t, d } = useI18n()
const products = useProductsStore()

const days = computed(() => products.chains.flatMap(({ asOf }) => asOf ?? []).sort())
const dayText = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const asOf = computed(() => {
  const [first, last] = [days.value[0], days.value.at(-1)]
  if (!first || !last) return null
  return first === last ? t('products.asOf', { date: dayText(last) }) : t('products.asOfBetween', { first: dayText(first), last: dayText(last) })
})
</script>

<template>
  <p>{{ [t('products.source'), asOf].filter(Boolean).join(' ') }}</p>
</template>
