<script setup lang="ts">
import { type FoodInput, type Offer, type ProductFacts, type SimilarProductList, newId } from '@baseline/shared'

/**
 * Which product an offer is about, and who said so. The person can say that it is not this one,
 * point to the right one among products of a similar name, of Open Food Facts and of the catalogue
 * of the app, and make one of Open Food Facts a product of their own after comparing its values
 * with the label. Few people need the similar ones, so they are looked up when they are unfolded.
 */
const props = defineProps<{
  offer: Offer
  /** The shop has it among its products: then it is known what it is, and only its label is not. */
  listed?: boolean
}>()

const { t, d } = useI18n()
const toast = useToast()
const store = useOffersStore()
const nutrition = useNutritionStore()
const { valuesText, claimsFor } = useProductText()

const keyOf = (product: ProductFacts) => product.barcode ?? product.foodId ?? product.name
const picturesOf = ({ barcode, hasPicture }: ProductFacts) => (barcode !== null && hasPicture ? [`/api/v1/products/${barcode}/picture`] : [])
const detailsOf = (product: ProductFacts) =>
  product.barcode === null && product.brand === null ? t('offers.preview.generic') : [product.brand, product.quantity].filter(Boolean).join(' · ')
/** A product of Open Food Facts the person has made their own. */
const isMine = (product: ProductFacts) => product.barcode !== null && product.foodId !== null

// ---- those of a similar name ------------------------------------------------------------------

const unfolded = ref(false)
const similar = ref<SimilarProductList | null>(null)
const problem = ref<string | null>(null)

async function find() {
  problem.value = null
  try {
    similar.value = await store.similarTo(props.offer.id)
  } catch (error) {
    problem.value = problemMessageKey(error)
  }
}

function unfold() {
  unfolded.value = true
  if (!similar.value) void find()
}

// ---- which product it is ----------------------------------------------------------------------

const choosing = ref(false)

const isChosen = (product: ProductFacts) => {
  const { matched } = props.offer
  if (!matched) return false
  return (product.foodId !== null && product.foodId === matched.foodId) || (product.barcode !== null && product.barcode === matched.barcode)
}

/** null: none of them. The person's own product goes by its id, so that their values count, not those of Open Food Facts. */
async function choose(product: ProductFacts | null) {
  choosing.value = true
  try {
    const body = product === null ? { barcode: null, foodId: null } : product.foodId !== null ? { barcode: null, foodId: product.foodId } : { barcode: product.barcode, foodId: null }
    await store.chooseProduct(props.offer.id, body)
    // Not this one: then most likely one of the others.
    if (product === null) unfold()
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    choosing.value = false
  }
}

// ---- a product of one's own -------------------------------------------------------------------

const comparing = ref(false)
const compared = ref<ProductFacts | null>(null)
const saving = ref(false)

const known = computed((): Partial<FoodInput> | undefined => {
  if (!compared.value) return undefined
  const { name, brand, barcode, per100 } = compared.value
  return { ...per100, name: name.slice(0, 120), brand: brand?.slice(0, 80) ?? null, barcode }
})

function compare(product: ProductFacts) {
  compared.value = product
  comparing.value = true
}

async function save(food: FoodInput) {
  saving.value = true
  try {
    await nutrition.saveFood(newId(), food)
    toast.add({ title: t('offers.preview.saved'), color: 'success' })
    comparing.value = false
    await find()
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section :aria-label="t('offers.preview.product')">
    <h2 class="text-lg font-semibold text-highlighted">
      {{ t('offers.preview.product') }}
    </h2>
    <p
      v-if="!offer.matched"
      class="mt-1 text-sm text-muted"
    >
      {{ t(listed ? 'offers.preview.noLabel' : 'offers.preview.unknown') }}
    </p>
    <div
      v-else
      class="mt-3 flex gap-3"
    >
      <ProductPicture
        :sources="picturesOf(offer.matched)"
        class="size-16"
      />
      <div class="min-w-0">
        <p class="text-highlighted">
          {{ offer.matched.name }}
        </p>
        <p
          v-if="detailsOf(offer.matched)"
          class="text-sm text-muted"
        >
          {{ detailsOf(offer.matched) }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ t(`offers.preview.by.${offer.matched.by}`) }}
        </p>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap gap-2">
      <UButton
        v-if="offer.matched"
        :label="t('offers.preview.notThis')"
        icon="i-lucide-x"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="choosing"
        @click="choose(null)"
      />
      <UButton
        :label="unfolded ? t('productPage.offers.hideSimilar') : t('productPage.offers.showSimilar')"
        :aria-expanded="unfolded"
        :icon="unfolded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        color="neutral"
        variant="outline"
        size="sm"
        @click="unfolded ? (unfolded = false) : unfold()"
      />
    </div>

    <section
      v-if="unfolded"
      :aria-label="t('productPage.offers.similar')"
      class="mt-5"
    >
      <h3 class="font-medium text-highlighted">
        {{ t('productPage.offers.similar') }}
      </h3>
      <UAlert
        v-if="problem"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        class="mt-2"
        :title="t(problem)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void find() }]"
      />
      <USkeleton
        v-else-if="!similar"
        class="mt-2 h-20 rounded-lg"
      />
      <p
        v-else-if="similar.items.length === 0"
        class="mt-1 text-sm text-muted"
      >
        {{ t('offers.preview.none') }}
      </p>
      <template v-else>
        <p class="mt-1 text-sm text-muted">
          {{ t('productPage.offers.similarLead') }}
        </p>
        <ul class="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <li
            v-for="product in similar.items"
            :key="keyOf(product)"
            class="flex gap-3 rounded-lg border border-default p-3"
          >
            <ProductPicture
              :sources="picturesOf(product)"
              class="size-16"
            />
            <div class="min-w-0">
              <p class="text-highlighted">
                {{ product.name }}
              </p>
              <p
                v-if="detailsOf(product)"
                class="text-sm text-muted"
              >
                {{ detailsOf(product) }}
              </p>
              <p class="text-sm text-default tabular-nums">
                {{ valuesText(product) }}
              </p>
              <ProductClaims
                :claims="claimsFor(product)"
                class="mt-1"
              />
              <p
                v-if="isMine(product)"
                class="mt-1 flex items-center gap-1.5 text-sm text-muted"
              >
                <UIcon
                  name="i-lucide-check"
                  class="size-4"
                  aria-hidden="true"
                />
                {{ t('offers.preview.mine') }}
              </p>
              <div class="mt-2 flex flex-wrap gap-2">
                <p
                  v-if="isChosen(product)"
                  class="flex items-center gap-1.5 text-sm text-highlighted"
                >
                  <UIcon
                    name="i-lucide-circle-check"
                    class="size-4"
                    aria-hidden="true"
                  />
                  {{ t('offers.preview.chosen') }}
                </p>
                <UButton
                  v-else
                  :label="t('offers.preview.isThis')"
                  :aria-label="t('offers.preview.isThisNamed', { name: product.name })"
                  icon="i-lucide-check"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :disabled="choosing"
                  @click="choose(product)"
                />
                <UButton
                  v-if="product.barcode !== null && !isMine(product)"
                  :label="t('offers.preview.add')"
                  :aria-label="t('offers.preview.addNamed', { name: product.name })"
                  icon="i-lucide-plus"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  @click="compare(product)"
                />
              </div>
            </div>
          </li>
        </ul>
        <div class="mt-3 grid gap-1 text-xs text-muted">
          <p>{{ t('claims.lead') }}</p>
          <p>
            {{ t('offers.preview.source', { date: d(new Date(`${similar.asOf}T12:00:00Z`), { dateStyle: 'long', timeZone: 'UTC' }) }) }}
            <a
              href="https://pl.openfoodfacts.org/"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-1 underline-offset-2"
            >{{ t('offers.preview.sourceLink') }}</a>
          </p>
        </div>
      </template>
    </section>

    <UModal
      v-model:open="comparing"
      :title="t('offers.preview.check')"
      :description="t('offers.preview.checkLead')"
    >
      <template #body>
        <FoodForm
          :initial="known"
          :loading="saving"
          @submit="save"
          @cancel="comparing = false"
        />
      </template>
    </UModal>
  </section>
</template>
