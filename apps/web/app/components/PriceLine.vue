<script setup lang="ts">
import type { ItemCost } from '@baseline/shared'

/** Where a thing on the list is cheapest, what it comes to there, and where that price comes from. */
const props = defineProps<{ cost: ItemCost }>()

const { t, d } = useI18n()

const day = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'numeric', timeZone: 'UTC' })

const text = computed(() => {
  const { found, gr, approx } = props.cost
  const price = approx ? t('costs.about', { price: formatPrice(gr) }) : formatPrice(gr)
  if (found.kind === 'offer') return [found.chain, price, t('costs.line.offer', { date: day(found.offer.validTo) })].join(' · ')
  const where = t(`costs.line.${found.price.source}`, { date: day(found.price.seenOn) })
  const other = found.price.source === 'open_prices' && !found.inMyShop ? t('costs.line.otherShop') : null
  return [found.chain, price, [where, other].filter(Boolean).join(', ')].join(' · ')
})
</script>

<template>
  <p class="flex gap-1.5 text-sm">
    <UIcon
      :name="cost.found.kind === 'offer' ? 'i-lucide-tag' : 'i-lucide-store'"
      class="mt-0.5 size-4 shrink-0"
      :class="cost.found.kind === 'offer' ? 'text-primary' : 'text-muted'"
      aria-hidden="true"
    />
    <span class="min-w-0 text-muted tabular-nums">{{ text }}</span>
  </p>
</template>
