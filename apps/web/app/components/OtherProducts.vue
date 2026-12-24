<script setup lang="ts">
import { type ProductFacts, type SimilarProductList, listName, normaliseText } from '@baseline/shared'

/**
 * What else Open Food Facts knows under the words looked for. Nobody says which shop has it or what
 * it costs, so it stands apart from the products of the shops, under them. Asked of the person's own
 * server, which has a copy: no word typed here goes to Open Food Facts. Without a signal it is not
 * there, and nothing is said of it: the products above are what was looked for.
 */
const props = defineProps<{ query: string }>()

const { t } = useI18n()
const api = useApi()
const shopping = useShoppingStore()
const { perText, shortText } = useProductText()

/** Fewer letters are in the name of nearly everything, and the server asks for as many. */
const LEAST_LETTERS = 3

const items = ref<ProductFacts[]>([])
let asked = 0

watchDebounced(() => props.query.trim(), async (query) => {
  const mine = (asked += 1)
  let found: SimilarProductList['items'] = []
  if (query.length >= LEAST_LETTERS) {
    try {
      found = (await unwrap(api.GET('/api/v1/shop-products/others', { params: { query: { q: query.slice(0, 80) } } }))).items
    } catch {
      // Without an answer there is nothing to add to what the shops have.
    }
  }
  // An answer to words typed before does not replace that to the last ones.
  if (mine === asked) items.value = found
}, { debounce: 300, immediate: true })

const picturesFor = ({ barcode, hasPicture }: ProductFacts) => (barcode !== null && hasPicture ? [`/api/v1/products/${barcode}/picture`] : [])

const toBuy = computed(() => new Set(shopping.items.filter(item => !item.done).map(item => normaliseText(item.name))))
const rows = computed(() => items.value.map((product) => {
  const listed = listName(product)
  return { product, listed, isListed: toBuy.value.has(normaliseText(listed)) }
}))
/** The button stays where it is, with the focus on it: only pressing it again does nothing. */
async function add({ listed, isListed }: { listed: string, isListed: boolean }) {
  if (!isListed) await shopping.add(listed, null)
}
</script>

<template>
  <section
    v-if="rows.length > 0"
    :aria-label="t('products.others.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('products.others.title') }}
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ t('products.others.lead') }}
    </p>
    <ul class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <li
        v-for="row in rows"
        :key="row.product.barcode ?? row.listed"
        class="flex flex-col gap-3 rounded-lg border border-default p-3"
      >
        <div class="flex items-start gap-3">
          <ProductPicture
            :sources="picturesFor(row.product)"
            class="size-16"
          />
          <div class="min-w-0 flex-1">
            <p class="text-highlighted">
              {{ row.product.name }}
            </p>
            <p
              v-if="row.product.brand || row.product.quantity"
              class="text-sm text-muted"
            >
              {{ [row.product.brand, row.product.quantity].filter(Boolean).join(' · ') }}
            </p>
            <p class="mt-1 text-sm text-muted tabular-nums">
              {{ shortText(row.product) }}
            </p>
            <ScoreLine
              v-if="row.product.score"
              :score="row.product.score"
              class="mt-1"
            />
          </div>
        </div>
        <details class="text-sm">
          <summary class="cursor-pointer text-default">
            {{ t('productInside.values') }}
          </summary>
          <ValuesTable
            :columns="[{ label: perText(row.product), values: row.product.per100 }]"
            class="mt-1"
          />
        </details>
        <div class="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
          <UButton
            :label="row.isListed ? t('products.onList') : t('products.toList')"
            :aria-label="row.isListed ? t('products.onListNamed', { name: row.listed }) : t('products.toListNamed', { name: row.listed })"
            :icon="row.isListed ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
            :aria-disabled="row.isListed"
            color="neutral"
            variant="outline"
            size="sm"
            @click="add(row)"
          />
          <a
            v-if="row.product.barcode"
            :href="`https://pl.openfoodfacts.org/product/${row.product.barcode}`"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="t('products.others.openNamed', { name: row.listed })"
            class="inline-flex items-center gap-1 text-sm underline decoration-1 underline-offset-2"
          >{{ t('products.others.open') }}<UIcon
            name="i-lucide-external-link"
            class="size-4"
            aria-hidden="true"
          /></a>
        </div>
      </li>
    </ul>
  </section>
</template>
