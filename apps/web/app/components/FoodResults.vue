<script setup lang="ts">
import type { Food } from '@baseline/shared'
import { type FoodAnswer, type Found, isShopFood } from '~/utils/foods'
import { type ShelfCard, chainsOf } from '~/utils/products'

/**
 * What a search for food found: foods of the app and of the person, and things from the sites of
 * the shops and the leaflets, each with its picture and a way to its page. Nothing is there twice.
 */
const props = defineProps<{
  found: Found
  /** What it was made of. */
  answer: Pick<FoodAnswer, 'words' | 'isMore'>
  /** The card whose food is being looked up. */
  opening?: string | null
  /** Under a food, what is on offer for it: for somebody who is going to buy it. */
  withOffers?: boolean
}>()

const emit = defineEmits<{ pick: [food: Food], open: [card: ShelfCard] }>()

const { t } = useI18n()
const { priceText, datesText } = useOfferText()
const { shortText } = useProductText()

/** How many of each are shown at first. */
const STEP = 8
const most = reactive({ foods: STEP, shops: STEP })
watch(() => props.answer.words, () => Object.assign(most, { foods: STEP, shops: STEP }))

const nameOf = (food: Food) => food.namePl ?? food.name

function foodText(food: Food): string {
  return [
    food.brand,
    t('nutrition.add.per100', { kcal: formatDecimal(food.kcal, 0), protein: formatDecimal(food.proteinG, 1) }),
    food.lastGrams && t('nutrition.add.lastTime', { grams: formatDecimal(food.lastGrams, 0) })
  ].filter(Boolean).join(' · ')
}

/** `Lidl i 3 inne sieci · PILOS · 4,99 zł do 24.12`. */
function cardText(card: ShelfCard): string {
  const { chain, brand, offer, ended } = card
  const others = chainsOf(card) - 1
  const price = offer && !ended ? [priceText(offer) ?? offer.condition, datesText(offer)].filter(Boolean).join(', ') : null
  return [others > 0 ? t('nutrition.add.chains', { chain, n: others }, others) : chain, brand, price].filter(Boolean).join(' · ')
}

/** Whichever of the two answers better comes first, also for whoever goes through them with a keyboard. */
const [DefineShops, Shops] = createReusableTemplate()
</script>

<template>
  <div class="flex flex-col gap-4">
    <DefineShops>
      <section
        v-if="found.shops.length > 0"
        :aria-label="t('nutrition.add.shops')"
      >
        <h3 class="text-sm font-medium text-highlighted">
          {{ t('nutrition.add.shops') }}
        </h3>
        <ul class="divide-y divide-default">
          <li
            v-for="card in found.shops.slice(0, most.shops)"
            :key="card.id"
            class="flex items-center gap-1"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
              :class="{ 'opacity-60': opening === card.id }"
              :disabled="!!opening"
              @click="emit('open', card)"
            >
              <ProductPicture
                :sources="picturesOf(card)"
                class="size-12"
              />
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-highlighted">{{ card.name }}</span>
                <span class="block text-sm text-default tabular-nums">{{ cardText(card) }}</span>
                <span class="block text-sm text-muted tabular-nums">{{ card.facts ? shortText(card.facts, card.factsFrom) : t('nutrition.add.noValues') }}</span>
              </span>
            </button>
            <UButton
              :to="productPath(card)"
              icon="i-lucide-info"
              color="neutral"
              variant="ghost"
              :aria-label="t('nutrition.add.page', { name: card.name })"
            />
          </li>
        </ul>
        <UButton
          v-if="found.shops.length > most.shops"
          :label="t('nutrition.add.moreShops')"
          color="neutral"
          variant="link"
          size="sm"
          class="px-0"
          @click="most.shops += 2 * STEP"
        />
        <p
          v-else-if="answer.isMore"
          class="py-2.5 text-sm text-muted"
        >
          {{ t('nutrition.add.narrow') }}
        </p>
      </section>
    </DefineShops>
    <Shops v-if="found.shopsFirst" />
    <div v-if="found.foods.length > 0">
      <ul class="divide-y divide-default">
        <li
          v-for="{ food, card } in found.foods.slice(0, most.foods)"
          :key="food.id"
        >
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
              @click="emit('pick', food)"
            >
              <!-- What a shop sells has its place for a picture before anybody has said which product it is. -->
              <ProductPicture
                v-if="card || isShopFood(food)"
                :sources="card ? picturesOf(card) : []"
                class="size-12"
              />
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-highlighted">{{ nameOf(food) }}</span>
                <span class="block text-sm text-muted tabular-nums">{{ foodText(food) }}</span>
              </span>
              <UBadge
                v-if="food.custom"
                :label="t('nutrition.custom.badge')"
                color="neutral"
                variant="subtle"
              />
              <UBadge
                v-else-if="food.source === 'recipe'"
                :label="t('recipes.badge')"
                color="neutral"
                variant="subtle"
              />
            </button>
            <UButton
              v-if="card || isShopFood(food)"
              :to="card ? productPath(card) : undefined"
              icon="i-lucide-info"
              color="neutral"
              variant="ghost"
              :aria-label="t('nutrition.add.page', { name: card?.name ?? nameOf(food) })"
              :class="{ invisible: !card }"
            />
          </div>
          <OfferMatches
            v-if="withOffers"
            :name="nameOf(food)"
            class="pb-2.5"
          />
        </li>
      </ul>
      <UButton
        v-if="found.foods.length > most.foods"
        :label="t('nutrition.add.moreFoods')"
        color="neutral"
        variant="link"
        size="sm"
        class="px-0"
        @click="most.foods += 2 * STEP"
      />
    </div>

    <Shops v-if="!found.shopsFirst" />
  </div>
</template>
