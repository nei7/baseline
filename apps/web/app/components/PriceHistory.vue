<script setup lang="ts">
import { DELIVERERS, type PastPrice, type PriceRow, priceHistory } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'
import { type PaidEntry, type ShelfCard, knownPrices } from '~/utils/products'

/**
 * What a thing has cost, as far back as the app knows: drawn once there was a change, and told
 * price by price, with the days and where each is from. What the person typed in can be put right.
 */
const props = defineProps<{ card: ShelfCard }>()
const emit = defineEmits<{ type: [], fix: [entry: PaidEntry] }>()

const { t, d } = useI18n()
const { offerText, amountText, daysText } = useOfferText()
const store = usePricesStore()
const offers = useOffersStore()

const id = computed(() => props.card.product?.id ?? props.card.id)
/** The server knows the most. Until it answers, and without a signal, what the device has does as well. */
const told = shallowRef<{ id: string, items: PastPrice[] } | null>(null)
const fresh = answersOf<NonNullable<typeof told.value>>()
watchDebounced([id, () => store.items, () => offers.all], async () => {
  const asked = id.value
  try {
    told.value = await fresh.ask(async () => ({ id: asked, items: await store.historyOf(asked) }))
  } catch {
    // What is there stays.
  }
}, { debounce: 200, immediate: true })
const history = computed(() => priceHistory(told.value?.id === id.value ? told.value.items : knownPrices(props.card, store.items, offers.day)))

const isOffer = ({ sources }: PriceRow) => sources[0] === 'offer'
const COLORS = { offers: areaColor('nutrition'), regular: 'var(--ui-text-muted)' }
const series = computed<ChartSeries[]>(() => {
  const { regular = [], offers: onOffer = [] } = history.value.chart ?? {}
  return [
    { key: 'regular', label: t('priceHistory.regular'), color: COLORS.regular, mark: 'line' as const, points: regular },
    { key: 'offers', label: t('priceHistory.offers'), color: COLORS.offers, mark: 'spans' as const, points: onOffer }
  ].filter(({ points }) => points.length > 0)
})

/** The size stands at the top of the page. Here it matters only where the sizes differ. */
const priceText = (row: PriceRow) => (history.value.measure === 'pack' ? formatPrice(row.priceGr) : offerText({ ...row, condition: null }))
const sourceText = ({ sources }: PriceRow) => sources.map((source) => {
  const deliverer = DELIVERERS.find(one => one === source)
  return deliverer ? t(`products.deliverers.${deliverer}`) : t(`priceHistory.from.${source}`)
}).join(', ')
/** Whose they are has to stand next to them. */
const openPrices = computed(() => {
  if (!store.openPricesAsOf || !history.value.rows.some(({ sources }) => sources.includes('open_prices'))) return null
  return t('costs.openPrices', { date: d(new Date(`${store.openPricesAsOf}T12:00:00Z`), { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }) })
})
/** What the chart has the prices of. */
const measured = computed(() => {
  const { measure, rows } = history.value
  if (measure !== 'pack') return t(`priceHistory.per.${measure}`)
  const size = rows.map(row => amountText(row)).find(text => text !== null)
  return size ? t('priceHistory.per.size', { size }) : t('priceHistory.per.pack')
})

const FEW = 6
const showAll = ref(false)
watch(id, () => (showAll.value = false))
const shown = computed(() => (showAll.value ? history.value.rows : history.value.rows.slice(0, FEW)))
</script>

<template>
  <section :aria-label="t('priceHistory.title')">
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('priceHistory.title') }}
    </h2>
    <div
      v-if="history.rows.length === 0"
      class="mt-1 text-sm text-muted"
    >
      <!-- The price of an offer that begins later stands at the top of the page: it is known, but it is no history yet. -->
      <p>{{ card.later ? t('priceHistory.noneYet') : t('priceHistory.none') }}</p>
      <UButton
        :label="t('products.typePrice')"
        icon="i-lucide-tag"
        color="neutral"
        variant="outline"
        size="sm"
        class="mt-2"
        @click="emit('type')"
      />
    </div>
    <template v-else>
      <p
        v-if="history.lowest"
        class="mt-1 text-sm text-default tabular-nums"
      >
        {{ t('priceHistory.lowest', { price: priceText(history.lowest), when: [daysText(history.lowest.from, history.lowest.to), history.lowest.condition].filter(Boolean).join(', ') }) }}
      </p>
      <template v-if="history.chart">
        <p class="mt-3 text-xs text-muted">
          {{ measured }}
        </p>
        <LineChart
          :series="series"
          :label="t('price.title', { name: card.name })"
          :unit="t('priceHistory.unit')"
          :digits="2"
          :places="2"
          :height="180"
          no-table
        />
      </template>
      <ul class="mt-2 divide-y divide-default">
        <li
          v-for="row in shown"
          :key="row.id"
          class="flex items-start gap-3 py-2"
        >
          <span
            class="mt-2 flex w-4 shrink-0 justify-center"
            aria-hidden="true"
          ><span
            class="rounded-full"
            :class="isOffer(row) ? 'h-1.5 w-4' : 'size-2'"
            :style="{ background: isOffer(row) ? COLORS.offers : COLORS.regular }"
          /></span>
          <p class="min-w-0 grow">
            <span class="text-default tabular-nums">{{ priceText(row) }}</span>
            <span class="block text-sm text-muted">{{ [daysText(row.from, row.to), sourceText(row), row.condition].filter(Boolean).join(' · ') }}</span>
          </p>
          <UButton
            v-if="row.sources[0] === 'paid'"
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('priceHistory.fix', { price: priceText(row), day: daysText(row.from, row.to) })"
            @click="emit('fix', { ...row, seenOn: row.from })"
          />
        </li>
      </ul>
      <UButton
        v-if="history.rows.length > FEW"
        :label="showAll ? t('common.showLess') : t('common.showAll', { n: history.rows.length })"
        :aria-expanded="showAll"
        color="neutral"
        variant="link"
        size="sm"
        class="-ml-2.5"
        @click="showAll = !showAll"
      />
      <p class="mt-1 text-xs text-muted">
        {{ t('priceHistory.note') }} {{ openPrices }}
      </p>
    </template>
  </section>
</template>
