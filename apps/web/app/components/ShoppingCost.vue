<script setup lang="ts">
import type { ListItem, Split } from '@baseline/shared'

/**
 * What the list costs in each shop the person goes to, and the cheapest way to split it between
 * them. Prices are often missing or old: the screen says how many items have one, and from where.
 */
const props = defineProps<{ items: ListItem[], split: Split }>()

const { t, d } = useI18n()
const prices = usePricesStore()
const shops = useShopsStore()

const totals = computed(() => prices.costs(props.items))
const all = computed(() => props.items.length)
const about = (gr: number) => t('costs.about', { price: formatPrice(gr) })
const usesOpenPrices = computed(() => props.split.items.size > 0 && [...props.split.items.values()].some(({ found }) => found.kind === 'regular' && found.price.source === 'open_prices'))
const asOf = computed(() => (prices.openPricesAsOf ? d(new Date(`${prices.openPricesAsOf}T12:00:00Z`), { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null))
</script>

<template>
  <section
    :aria-label="t('costs.title')"
    class="grid gap-3 rounded-lg border border-default p-4"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('costs.title') }}
    </h2>

    <template v-if="shops.chains.length === 0">
      <p class="text-sm text-muted">
        {{ t('costs.noShops') }}
      </p>
      <UButton
        to="/nutrition/shops"
        :label="t('costs.toShops')"
        icon="i-lucide-store"
        color="neutral"
        variant="outline"
        size="sm"
        class="justify-self-start"
      />
    </template>

    <template v-else>
      <div
        role="group"
        :aria-label="t('costs.chains')"
        class="flex flex-wrap gap-2"
      >
        <UButton
          v-for="chain in shops.chains"
          :key="chain"
          :label="chain"
          :color="prices.chains.includes(chain) ? 'primary' : 'neutral'"
          :variant="prices.chains.includes(chain) ? 'solid' : 'outline'"
          :aria-pressed="prices.chains.includes(chain)"
          size="sm"
          @click="prices.toggle(chain)"
        />
      </div>

      <div
        v-if="totals.length > 0"
        class="grid gap-1 text-sm tabular-nums"
      >
        <p
          v-for="total in totals"
          :key="total.chain"
        >
          <template v-if="total.priced.length > 0">
            {{ t('costs.inChain', { chain: total.chain, price: about(total.gr), n: total.priced.length, all }) }}
          </template>
          <span
            v-else
            class="text-muted"
          >{{ t('costs.noneIn', { chain: total.chain }) }}</span>
        </p>
      </div>

      <div
        v-if="prices.chains.length > 1 && split.chains.length > 0"
        class="grid gap-1 text-sm tabular-nums"
      >
        <p class="font-medium text-highlighted">
          {{ t('costs.cheapest', { price: about(split.gr), n: split.chains.length }, split.chains.length) }}
        </p>
        <p class="text-muted">
          {{ split.chains.map(part => t('costs.part', { chain: part.chain, price: formatPrice(part.gr), n: part.priced.length }, part.priced.length)).join(', ') }}
        </p>
      </div>

      <p
        v-if="split.missing.length > 0 && prices.chains.length > 0"
        class="text-sm text-muted"
      >
        {{ t('costs.missing', { n: split.missing.length }, split.missing.length) }}
      </p>

      <p class="text-xs text-muted">
        {{ t('costs.sources') }}
        <template v-if="usesOpenPrices && asOf">
          {{ t('costs.openPrices', { date: asOf }) }}
        </template>
      </p>
    </template>
  </section>
</template>
