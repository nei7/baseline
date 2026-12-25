<script setup lang="ts">
import { type Offer, ShopProductIdSchema, type ShopProductsLike } from '@baseline/shared'
import { type PaidEntry, type ShelfCard, alikeCards, cardAt, delivererOf, elsewhere, isOfOpenFoodFacts, isPictureBorrowed, leftOf, likeQuestionOf, picturesOf, productPath, withOwn, wordsIn } from '~/utils/products'

/**
 * Everything the app knows of one product: what it looks like and costs, where it is sold, its
 * offers, what is in it, what is like it and what can be cooked of it. What the device knows is
 * there at once, without a signal too, and the server is asked for the rest by the address.
 */
definePageMeta({ wide: true })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const products = useProductsStore()
const offers = useOffersStore()
const prices = usePricesStore()
const shops = useShopsStore()
const shopping = useShoppingStore()
const meals = useMealsStore()
const { offerText, datesText } = useOfferText()
const { isProduct, priceOf, sizeOf, originText, isPaidToday } = useCardText()
const { isOnList, addToList, pick, remove, forget, pricedAs, entryOf } = useProductActions()

const id = computed(() => String(route.params.id))
/** Why the server did not say what is at this address, as the key of a text. */
const unanswered = ref<string | null>(null)
async function ask() {
  // An offer has an address too, but no product of a shop has its number.
  if (!ShopProductIdSchema.safeParse(id.value).success) return
  try {
    await products.open(id.value)
    unanswered.value = null
  } catch (error) {
    unanswered.value = problemMessageKey(error)
  }
}

/** Nothing is missing until everything that could have it has answered. */
const settled = ref(false)
async function load() {
  settled.value = false
  await Promise.all([ask(), products.load(), offers.ensure()])
  settled.value = true
}
const { problem, refresh } = useProductLists({ ask: () => Promise.all([ask(), askLike()]), problem: unanswered })
// Before the page is drawn, so that what is known already is there from its first moment.
void load()
onMounted(() => {
  void shops.load()
  void shopping.load()
  void meals.load()
  void prices.load()
})

/** The thing as it was when something of it began to be removed: shown until the server has answered and, when nothing is left at this address, until the page is left. */
const before = shallowRef<ShelfCard | null>(null)
const here = computed(() => cardAt(products.cards, id.value, offers.earlier))
const card = computed(() => here.value ?? before.value)
useHead({ title: () => `${card.value?.name ?? t('products.title')} · ${t('app.name')}` })

const price = computed(() => card.value && priceOf(card.value))
const size = computed(() => card.value && sizeOf(card.value))
const origin = computed(() => card.value && originText(card.value))
const asProduct = computed(() => card.value !== null && isProduct(card.value))

const pricing = ref(false)
/** The entry in the price book that is put right; null for a new price. */
const entry = ref<PaidEntry | null>(null)
function askPrice(paid: PaidEntry | null) {
  entry.value = paid
  pricing.value = true
}

/** What the shop or its maker says of it, or what is under its barcode, is as good as it gets: nobody has to say what the offer is about. */
const isLabelled = computed(() => card.value!.offer?.matched === null && card.value!.product !== null && ['label', 'maker', 'elsewhere', 'barcode'].includes(card.value!.factsFrom ?? ''))

/** What the server says is like it, of all the products there are. */
const like = shallowRef<ShopProductsLike | null>(null)
/** It did not say, so what the device knows has to do. */
const isAlone = ref(false)
const likeQuestion = computed(() => card.value && JSON.stringify(likeQuestionOf(card.value)))
async function askLike() {
  const asked = likeQuestion.value
  if (!asked) return
  const answer = await products.likeOf(card.value!).catch(() => null)
  if (asked !== likeQuestion.value) return
  like.value = answer ?? like.value
  isAlone.value = like.value === null
}
watch(likeQuestion, () => void askLike(), { immediate: true })

/** Those that may be like it, with what the person knows of them. */
const around = computed(() => (like.value ? withOwn(products.own, [...like.value.elsewhere, ...like.value.alike], offers.day) : isAlone.value ? products.cards : []))
const others = computed(() => (card.value ? elsewhere(card.value, around.value, new Set(like.value?.elsewhere.map(product => product.id))) : []))
const alike = computed(() => (card.value ? alikeCards(card.value, around.value, like.value?.words ?? wordsIn(around.value), others.value) : []))

/**
 * Where to buy it stands next to what is in it or, when that is short, below, so that no column
 * is left empty. On a phone everything is in the same order either way.
 */
const [DefineSelling, Selling] = createReusableTemplate()

const form = useTemplateRef('form')
useKeptFocus(useTemplateRef('page'))

/**
 * Without its last offer a thing seen only in leaflets is no longer among the products: then there
 * is nothing to stay for. When only the offer that gave the page its address went, the thing is at
 * the address of another one. Either way the old address leads nowhere, so nothing goes back to it.
 */
async function leaveWithout(removed: Promise<void>) {
  const was = card.value!
  before.value = was
  await removed
  if (here.value) before.value = null
  // Nobody is brought back who went elsewhere while the server was answering.
  else if (router.currentRoute.value.path === route.path) {
    const left = leftOf(was, products.cards)
    await navigateTo(left ? productPath(left) : '/nutrition/products', { replace: true })
    await focusTitle()
  }
}
const removeOffer = (offer: Offer) => leaveWithout(remove(offer))
const forgetCard = () => leaveWithout(forget(card.value!))
</script>

<template>
  <div ref="page">
    <UButton
      to="/nutrition/products"
      :label="t('products.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />

    <USkeleton
      v-if="!card && !settled"
      class="h-80 rounded-lg"
    />
    <!-- While one of the lists has not come, nobody knows that it is not there. -->
    <UAlert
      v-else-if="!card && problem"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    >
      <template #title>
        <h1>{{ t(problem) }}</h1>
      </template>
    </UAlert>
    <UAlert
      v-else-if="!card"
      color="neutral"
      variant="subtle"
      icon="i-lucide-search-x"
      :description="t('productPage.notFoundWhy')"
    >
      <template #title>
        <h1>{{ t('productPage.notFound') }}</h1>
      </template>
    </UAlert>

    <div
      v-else
      class="grid grid-cols-1 gap-8"
    >
      <OldProducts
        :problem="problem"
        :refresh="refresh"
      />
      <header class="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-8">
        <div>
          <ProductPicture
            :sources="picturesOf(card)"
            :icon="AISLE_ICONS[card.aisle]"
            :alt="t('productPage.photo', { name: card.name })"
            icon-class="size-16"
            eager
            class="h-64 w-full sm:h-72 lg:h-88"
          />
          <p
            v-if="isPictureBorrowed(card)"
            class="mt-1.5 text-xs text-muted"
          >
            {{ t('productPage.photoBorrowed') }}
          </p>
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap gap-1.5">
            <UBadge
              v-if="!asProduct"
              :label="card.later ? t('products.soon') : t('products.onOffer')"
              icon="i-lucide-tag"
              :variant="card.later ? 'subtle' : 'solid'"
            />
            <UBadge
              :label="card.chain"
              icon="i-lucide-store"
              color="neutral"
              variant="subtle"
            />
            <UBadge
              :label="t(`shopping.aisles.${card.aisle}`)"
              :icon="AISLE_ICONS[card.aisle]"
              color="neutral"
              variant="outline"
            />
          </div>
          <h1 class="mt-3 text-2xl font-semibold tracking-tight text-highlighted">
            {{ card.name }}
          </h1>
          <p
            v-if="card.brand"
            class="text-muted"
          >
            {{ card.brand }}
          </p>

          <p class="mt-3 tabular-nums">
            <span
              v-if="price"
              class="text-3xl font-semibold text-highlighted"
            >{{ price.price }}</span>
            <span
              v-else-if="asProduct"
              class="text-muted"
            >{{ t('products.noPrice') }}</span>
            <span
              v-if="price?.perUnit || size"
              class="text-muted"
            >{{ price || asProduct ? ' · ' : '' }}{{ [price?.perUnit, size].filter(Boolean).join(' · ') }}</span>
          </p>
          <p
            v-if="origin"
            class="text-sm text-muted tabular-nums"
          >
            {{ origin }}
            <template v-if="delivererOf(card)">
              {{ t('productPage.deliveredPrice') }}
            </template>
            <template v-else-if="card.price?.shop">
              {{ t('productPage.priceOfShop') }}
            </template>
          </p>
          <p
            v-if="card.offer"
            class="text-sm text-muted tabular-nums"
          >
            <template v-if="card.ended">
              {{ t('products.lastOffer', { offer: [offerText(card.offer), datesText(card.offer, true)].filter(Boolean).join(' · ') }) }}
            </template>
            <template v-else>
              {{ datesText(card.offer, card.later) }}<template v-if="card.offer.regularPriceGr !== null && card.price?.source === 'offer'">
                · {{ t('offers.before', { price: formatPrice(card.offer.regularPriceGr) }) }}
              </template>
            </template>
          </p>
          <p
            v-if="card.offer?.condition && !card.ended"
            class="mt-1 text-default"
          >
            <span class="text-muted">{{ t('products.todo') }}</span> {{ card.offer.condition }}
          </p>

          <ScoreLine
            v-if="card.score"
            :score="card.score"
            class="mt-3"
          />
          <ProductClaims
            :claims="card.claims"
            class="mt-2"
          />

          <div class="mt-5 flex flex-wrap gap-2">
            <UButton
              :label="isOnList(card) ? t('products.onList') : t('products.toList')"
              :icon="isOnList(card) ? 'i-lucide-check' : 'i-lucide-shopping-basket'"
              :aria-disabled="isOnList(card)"
              @click="addToList(card)"
            />
            <UButton
              :label="t('products.toMeal')"
              :aria-pressed="meals.pickedIds.has(card.id)"
              :icon="meals.pickedIds.has(card.id) ? 'i-lucide-check' : 'i-lucide-chef-hat'"
              :color="meals.pickedIds.has(card.id) ? 'primary' : 'neutral'"
              :variant="meals.pickedIds.has(card.id) ? 'subtle' : 'outline'"
              @click="pick(card)"
            />
            <UButton
              :label="isPaidToday(card) ? t('products.fixPrice') : card.paid ? t('products.newPrice') : t('products.typePrice')"
              icon="i-lucide-tag"
              color="neutral"
              variant="outline"
              @click="askPrice(entryOf(card))"
            />
            <!-- A product of the shop stays anyway. -->
            <UButton
              v-if="card.offer && card.ended && !card.product"
              :label="t('productPage.forget')"
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              :disabled="before !== null"
              @click="forgetCard"
            />
          </div>
        </div>
      </header>

      <DefineSelling>
        <ProductShops
          :card="card"
          :others="others"
        />
        <ProductOffers
          :card="card"
          :busy="before !== null"
          @edit="form?.edit($event)"
          @remove="removeOffer"
        />
      </DefineSelling>
      <!-- What is in it comes first on a phone: it is what the page is opened for. -->
      <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <div class="grid grid-cols-1 gap-8">
          <ProductInside :card="card" />
          <Selling v-if="!card.ingredients" />
        </div>
        <div class="grid grid-cols-1 gap-8">
          <Selling v-if="card.ingredients" />
          <PriceHistory
            :card="card"
            @type="askPrice(null)"
            @fix="askPrice"
          />
          <ProductDetails :card="card" />
        </div>
      </div>
      <OfferProduct
        v-if="card.offer && !isLabelled"
        :key="card.offer.id"
        :offer="card.offer"
        :listed="card.product !== null"
      />
      <ProductAlike :alike="alike" />
      <ProductMeals :card="card" />
      <p
        v-if="isOfOpenFoodFacts(card)"
        class="text-xs text-muted"
      >
        {{ t('products.openFoodFacts') }}
        <a
          href="https://pl.openfoodfacts.org/"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ t('offers.preview.sourceLink') }}</a>
      </p>
    </div>

    <template v-if="card">
      <PriceModal
        v-model:open="pricing"
        v-bind="pricedAs(card)"
        :entry="entry"
      />
      <OfferModal ref="form" />
    </template>
    <BasketBar :creating="false" />
  </div>
</template>
