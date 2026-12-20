<script setup lang="ts">
import { type FoodInput, type Offer, type SimilarProduct, type SimilarProductList, newId } from '@baseline/shared'

/**
 * What an offer looks like in its leaflet, and products of a similar name in Open Food Facts. One
 * of them can become a product of one's own, after its values were compared with the label.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ offer: Offer }>()

const { t, d } = useI18n()
const toast = useToast()
const store = useOffersStore()
const nutrition = useNutritionStore()
const { offerText, datesText } = useOfferText()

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

// ---- a product of one's own -------------------------------------------------------------------

const chosen = ref<SimilarProduct | null>(null)
const saving = ref(false)

const known = computed((): Partial<FoodInput> | undefined => {
  if (!chosen.value) return undefined
  const { foodId: _, quantity: __, ...food } = chosen.value
  return { ...food, name: food.name.slice(0, 120) }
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

const valuesOf = ({ kcal, proteinG, fatG, carbsG }: SimilarProduct) =>
  t('offers.preview.per100', { kcal: formatDecimal(kcal, 0), protein: formatDecimal(proteinG, 1), fat: formatDecimal(fatG, 1), carbs: formatDecimal(carbsG, 1) })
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
            v-if="offer.hasPicture && !missing.includes(offer.id)"
            :src="`/api/v1/offers/${offer.id}/picture`"
            :alt="t('offers.preview.inLeaflet')"
            class="max-h-96 w-full rounded-lg border border-default bg-white object-contain"
            @error="missing.push(offer.id)"
          >
          <p class="text-sm text-muted tabular-nums">
            {{ datesText(offer, isLater) }}<template v-if="offer.regularPriceGr !== null">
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
                :key="product.barcode"
                class="flex gap-3 py-3"
              >
                <img
                  v-if="!missing.includes(product.barcode)"
                  :src="`/api/v1/products/${product.barcode}/picture`"
                  alt=""
                  loading="lazy"
                  class="size-16 shrink-0 rounded-md border border-default bg-white object-contain"
                  @error="missing.push(product.barcode)"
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
                    v-if="product.brand || product.quantity"
                    class="text-sm text-muted"
                  >
                    {{ [product.brand, product.quantity].filter(Boolean).join(' · ') }}
                  </p>
                  <p class="text-sm text-default tabular-nums">
                    {{ valuesOf(product) }}
                  </p>
                  <p
                    v-if="product.foodId"
                    class="mt-1 flex items-center gap-1.5 text-sm text-muted"
                  >
                    <UIcon
                      name="i-lucide-check"
                      class="size-4"
                      aria-hidden="true"
                    />
                    {{ t('offers.preview.mine') }}
                  </p>
                  <UButton
                    v-else
                    :label="t('offers.preview.add')"
                    :aria-label="t('offers.preview.addNamed', { name: product.name })"
                    icon="i-lucide-plus"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    class="mt-2"
                    @click="chosen = product"
                  />
                </div>
              </li>
            </ul>
            <p class="text-xs text-muted">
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
