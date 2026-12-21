<script setup lang="ts">
import { type FoodInput, type Offer, type ProductFacts, type SimilarProductList, newId } from '@baseline/shared'
import { type ShelfCard, picturesOf } from '~/utils/products'

/**
 * What an offer looks like in its leaflet, the other offers for the same thing, which the person
 * can change or remove, what is in it, which product it is about, and products of a similar name:
 * of Open Food Facts and of the catalogue of the app. The person can say which of them it is, or
 * that it is none, and make one of Open Food Facts a product of their own after comparing its
 * values with the label. Of an offer that is over it says when it was.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ card: ShelfCard, offer: Offer }>()
const emit = defineEmits<{ edit: [offer: Offer], remove: [offer: Offer] }>()

const { t, d } = useI18n()
const toast = useToast()
const store = useOffersStore()
const nutrition = useNutritionStore()
const { offerText, datesText } = useOfferText()
const { valuesText, claimsFor } = useProductText()

/** The offer as the store has it now: choosing a product changes it there. */
const offer = computed(() => store.all.find(({ id }) => id === props.offer.id) ?? props.offer)

const similar = ref<SimilarProductList | null>(null)
const problem = ref<string | null>(null)
/** Pictures that did not come: an empty frame says less than none. */
const missing = ref<string[]>([])

async function find() {
  problem.value = null
  try {
    similar.value = await store.similarTo(props.offer.id)
  } catch (error) {
    problem.value = problemMessageKey(error)
  }
}
onMounted(find)

const isLater = computed(() => store.upcoming.some(({ id }) => id === props.offer.id))
/** Offers that are over say nothing more than the last one does. */
const others = computed(() => props.card.more.filter(({ ended }) => !ended))

/** The same as on the card: the next one when a picture does not come. */
const picture = computed(() => picturesOf(props.card).find(url => !missing.value.includes(url)) ?? null)
/** That of a product of Open Food Facts is shown again below, under its name. */
const pictureAlt = (url: string) => (url.startsWith('/api/v1/shop-products/') ? t('products.photo') : url.startsWith('/api/v1/offers/') ? t('offers.preview.inLeaflet') : '')

const keyOf = (product: ProductFacts) => product.barcode ?? product.foodId ?? product.name
const pictureOf = (product: ProductFacts) =>
  product.barcode !== null && product.hasPicture && !missing.value.includes(product.barcode) ? `/api/v1/products/${product.barcode}/picture` : null
const detailsOf = (product: ProductFacts) =>
  product.barcode === null && product.brand === null ? t('offers.preview.generic') : [product.brand, product.quantity].filter(Boolean).join(' · ')
/** A product of Open Food Facts the person has made their own. */
const isMine = (product: ProductFacts) => product.barcode !== null && product.foodId !== null

// ---- which product it is ----------------------------------------------------------------------

const choosing = ref(false)

const isChosen = (product: ProductFacts) => {
  const matched = offer.value.matched
  if (!matched) return false
  return (product.foodId !== null && product.foodId === matched.foodId) || (product.barcode !== null && product.barcode === matched.barcode)
}

/** null: none of them. The person's own product goes by its id, so that their values count, not those of Open Food Facts. */
async function choose(product: ProductFacts | null) {
  choosing.value = true
  try {
    const body = product === null ? { barcode: null, foodId: null } : product.foodId !== null ? { barcode: null, foodId: product.foodId } : { barcode: product.barcode, foodId: null }
    await store.chooseProduct(props.offer.id, body)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    choosing.value = false
  }
}

// ---- a product of one's own -------------------------------------------------------------------

const chosen = ref<ProductFacts | null>(null)
const saving = ref(false)

const known = computed((): Partial<FoodInput> | undefined => {
  if (!chosen.value) return undefined
  const { name, brand, barcode, per100 } = chosen.value
  return { ...per100, name: name.slice(0, 120), brand: brand?.slice(0, 80) ?? null, barcode }
})

async function save(food: FoodInput) {
  saving.value = true
  try {
    await nutrition.saveFood(newId(), food)
    toast.add({ title: t('offers.preview.saved'), color: 'success' })
    chosen.value = null
    await find()
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="chosen ? t('offers.preview.check') : offer.name"
    :description="chosen ? t('offers.preview.checkLead') : `${offer.chain}: ${offerText(offer)}`"
  >
    <template #body>
      <FoodForm
        v-if="chosen"
        :initial="known"
        :loading="saving"
        @submit="save"
        @cancel="chosen = null"
      />
      <div
        v-else
        class="grid gap-5"
      >
        <div class="grid gap-2">
          <img
            v-if="picture"
            :key="picture"
            :src="picture"
            :alt="pictureAlt(picture)"
            class="max-h-96 w-full rounded-lg border border-default bg-white object-contain"
            @error="missing.push(picture)"
          >
          <p class="text-sm text-muted tabular-nums">
            {{ card.ended ? t('products.lastOffer', { offer: datesText(offer, true) }) : datesText(offer, isLater) }}<template v-if="offer.regularPriceGr !== null">
              · {{ t('offers.before', { price: formatPrice(offer.regularPriceGr) }) }}
            </template>
          </p>
          <p
            v-if="offer.leafletUrl"
            class="text-sm text-muted"
          >
            {{ t('offers.unchecked') }}
            <a
              :href="offer.leafletUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-1 underline-offset-2"
            >{{ t('offers.seeLeaflet') }}</a>
          </p>
        </div>

        <section
          v-if="others.length > 0"
          :aria-label="t('offers.preview.more')"
        >
          <h3 class="font-medium text-highlighted">
            {{ t('offers.preview.more') }}
          </h3>
          <ul class="mt-1 divide-y divide-default">
            <li
              v-for="{ offer: other, later } in others"
              :key="other.id"
              class="flex items-start justify-between gap-3 py-2"
            >
              <div class="min-w-0 text-sm">
                <p class="text-default">
                  {{ other.name }}
                </p>
                <p class="text-muted tabular-nums">
                  {{ [offerText(other), datesText(other, later)].filter(Boolean).join(' · ') }}
                </p>
                <p
                  v-if="other.leafletUrl"
                  class="text-muted"
                >
                  {{ t('offers.unchecked') }}
                  <a
                    :href="other.leafletUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline decoration-1 underline-offset-2"
                  >{{ t('offers.seeLeaflet') }}</a>
                </p>
              </div>
              <div class="flex shrink-0">
                <UButton
                  icon="i-lucide-pencil"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('offers.editNamed', { name: other.name })"
                  @click="emit('edit', other)"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('offers.removeNamed', { name: other.name })"
                  @click="emit('remove', other)"
                />
              </div>
            </li>
          </ul>
        </section>

        <ProductInside
          v-if="card.product || card.facts"
          :card="card"
        />

        <section :aria-label="t('offers.preview.product')">
          <h3 class="font-medium text-highlighted">
            {{ t('offers.preview.product') }}
          </h3>
          <p
            v-if="!offer.matched"
            class="mt-1 text-sm text-muted"
          >
            {{ t('offers.preview.unknown') }}
          </p>
          <div
            v-else
            class="mt-2 flex gap-3"
          >
            <img
              v-if="pictureOf(offer.matched)"
              :src="pictureOf(offer.matched)!"
              alt=""
              class="size-16 shrink-0 rounded-md border border-default bg-white object-contain"
              @error="missing.push(offer.matched.barcode!)"
            >
            <span
              v-else
              class="flex size-16 shrink-0 items-center justify-center rounded-md border border-default text-muted"
            >
              <UIcon
                name="i-lucide-package"
                class="size-6"
                aria-hidden="true"
              />
            </span>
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
              <UButton
                :label="t('offers.preview.notThis')"
                icon="i-lucide-x"
                color="neutral"
                variant="outline"
                size="sm"
                class="mt-2"
                :loading="choosing"
                @click="choose(null)"
              />
            </div>
          </div>
        </section>

        <section :aria-label="t('offers.preview.similar')">
          <h3 class="font-medium text-highlighted">
            {{ t('offers.preview.similar') }}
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
              {{ t('offers.preview.similarLead') }}
            </p>
            <ul class="mt-1 divide-y divide-default">
              <li
                v-for="product in similar.items"
                :key="keyOf(product)"
                class="flex gap-3 py-3"
              >
                <img
                  v-if="pictureOf(product)"
                  :src="pictureOf(product)!"
                  alt=""
                  loading="lazy"
                  class="size-16 shrink-0 rounded-md border border-default bg-white object-contain"
                  @error="missing.push(product.barcode!)"
                >
                <span
                  v-else
                  class="flex size-16 shrink-0 items-center justify-center rounded-md border border-default text-muted"
                >
                  <UIcon
                    name="i-lucide-package"
                    class="size-6"
                    aria-hidden="true"
                  />
                </span>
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
                      @click="chosen = product"
                    />
                  </div>
                </div>
              </li>
            </ul>
            <p class="text-xs text-muted">
              {{ t('claims.lead') }}
            </p>
            <p class="mt-1 text-xs text-muted">
              {{ t('offers.preview.source', { date: d(new Date(`${similar.asOf}T12:00:00Z`), { dateStyle: 'long', timeZone: 'UTC' }) }) }}
              <a
                href="https://pl.openfoodfacts.org/"
                target="_blank"
                rel="noopener noreferrer"
                class="underline decoration-1 underline-offset-2"
              >{{ t('offers.preview.sourceLink') }}</a>
            </p>
          </template>
        </section>
      </div>
    </template>
  </UModal>
</template>
