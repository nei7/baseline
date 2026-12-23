<script setup lang="ts">
import { BAND_FROM, type DishScore, MEAL_SLOTS, type Recipe, TAP_WATER, kitchenName, normaliseText } from '@baseline/shared'

/** Recipes: the person's own, and the ready-made ones to choose from by meal, time and what is in the fridge. */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useRecipesStore()
const offers = useOffersStore()
const { timeText } = useKitchenText()
const filters = store.filters

useHead({ title: () => `${t('recipes.title')} · ${t('app.name')}` })

/** What "quick" means, in minutes. */
const QUICK_MINUTES = 30

onMounted(() => {
  void store.load()
  void offers.load()
})

type Tab = 'own' | 'ready'
const tab = computed<Tab>({
  // Without recipes of one's own there is more to see among the ready-made ones.
  get: () => (route.query.tab === 'own' || route.query.tab === 'ready' ? route.query.tab : store.own?.length === 0 ? 'ready' : 'own'),
  set: value => void router.replace({ query: { tab: value } })
})
const tabs = computed(() => [
  { label: t('recipes.tabs.own'), value: 'own' as const },
  { label: t('recipes.tabs.ready'), value: 'ready' as const }
])

/** Every word typed has to be somewhere in the name or among the ingredients. */
function matches(name: string, ingredients: string[]): boolean {
  const text = normaliseText(`${name} ${ingredients.join(' ')}`)
  return normaliseText(filters.query).split(/\s+/).filter(Boolean).every(word => text.includes(word))
}

/** How many of the ingredients some shop has on offer today. */
const onOffer = (ingredients: string[]) => [...new Set(ingredients)].filter(name => name !== TAP_WATER && offers.offersFor(kitchenName(name)).length > 0).length
const offerText = (count: number) => (count === 0 ? [] : [t('recipes.onOffer', { n: count }, count)])

const own = computed(() => (store.own ?? []).filter(recipe => matches(recipe.name, recipe.ingredients.map(ingredient => ingredient.name))))
const ready = computed(() =>
  (store.ready ?? []).filter(recipe =>
    matches(recipe.name, recipe.ingredients)
    && (filters.meal === null || recipe.meals.includes(filters.meal))
    && (!filters.quick || recipe.minutes <= QUICK_MINUTES)
    && (!filters.meatless || recipe.meatless)
  )
)

const perPortion = (recipe: Recipe) => {
  const share = (recipe.food.servingG ?? 100) / 100
  return t('recipes.line', { kcal: formatDecimal(recipe.food.kcal * share, 0), protein: formatDecimal(recipe.food.proteinG * share, 0), grams: formatDecimal(recipe.food.servingG, 0) })
}

/** A copy kept on the device before dishes had a score has none. */
function rowOf({ id, name, pictureId = null, score = null }: { id: string, name: string, pictureId?: string | null, score?: DishScore | null }, ingredients: string[], line: string) {
  const count = onOffer(ingredients)
  return { id, name, pictureId, score, offers: count, line: [line, ...offerText(count)].join(' · ') }
}

/** Both lists as the same rows. */
const rows = computed(() =>
  (tab.value === 'own'
    ? own.value.map(recipe => rowOf(recipe, recipe.ingredients.map(ingredient => ingredient.name), perPortion(recipe)))
    : ready.value.map(recipe => rowOf(recipe, recipe.ingredients, t('recipes.readyLine', { time: timeText(recipe.minutes), kcal: formatDecimal(recipe.kcal, 0), protein: formatDecimal(recipe.proteinG, 0) }))))
    .filter(row => (!filters.onOffer || row.offers > 0) && (!filters.rated || (row.score !== null && row.score.value >= BAND_FROM.often)))
    // With the filter on, those with the most on offer come first; without it the order stays.
    .sort((a, b) => (filters.onOffer ? b.offers - a.offers : 0))
)

const chips = computed(() => [
  // Recipes of one's own have no meals of their own, and their time is often not given.
  ...(tab.value === 'ready'
    ? [
        ...MEAL_SLOTS.map(meal => ({ key: meal, label: t(`meals.${meal}`), on: filters.meal === meal, toggle: () => (filters.meal = filters.meal === meal ? null : meal) })),
        { key: 'quick', label: t('recipes.filter.quick'), on: filters.quick, toggle: () => (filters.quick = !filters.quick) },
        { key: 'meatless', label: t('recipes.filter.meatless'), on: filters.meatless, toggle: () => (filters.meatless = !filters.meatless) }
      ]
    : []),
  { key: 'rated', label: t('foodScore.filter', { n: BAND_FROM.often }), on: filters.rated, toggle: () => (filters.rated = !filters.rated) },
  // Without any offers it would only empty the list.
  ...(offers.current.length > 0 || filters.onOffer ? [{ key: 'onOffer', label: t('recipes.filter.onOffer'), on: filters.onOffer, toggle: () => (filters.onOffer = !filters.onOffer) }] : [])
])
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('recipes.title')"
      :description="t('recipes.lead')"
    >
      <UButton
        to="/nutrition/recipes/new"
        :label="t('recipes.new')"
        icon="i-lucide-plus"
      />
    </PageHeader>

    <UAlert
      v-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
    />
    <USkeleton
      v-else-if="!store.own && !store.ready"
      class="h-40 rounded-lg"
    />
    <div
      v-else
      class="grid gap-4"
    >
      <UTabs
        v-model="tab"
        :items="tabs"
        :content="false"
        class="w-full"
      />

      <template v-if="tab === 'ready' || (store.own?.length ?? 0) > 0">
        <UInput
          v-model="filters.query"
          icon="i-lucide-search"
          :placeholder="t('recipes.search')"
          :aria-label="t('recipes.search')"
          autocomplete="off"
          class="w-full"
        />
        <div
          v-if="chips.length > 0"
          role="group"
          :aria-label="t('recipes.filters')"
          class="flex flex-wrap gap-2"
        >
          <UButton
            v-for="chip in chips"
            :key="chip.key"
            :label="chip.label"
            :color="chip.on ? 'primary' : 'neutral'"
            :variant="chip.on ? 'solid' : 'outline'"
            :aria-pressed="chip.on"
            size="sm"
            @click="chip.toggle"
          />
        </div>
      </template>

      <ul
        v-if="rows.length > 0"
        class="divide-y divide-default"
      >
        <li
          v-for="row in rows"
          :key="row.id"
        >
          <NuxtLink
            :to="`/nutrition/recipes/${row.id}`"
            class="flex items-center gap-3 py-3 focus-visible:outline-3 focus-visible:outline-primary/40"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-highlighted">{{ row.name }}</span>
              <span class="block text-sm text-muted tabular-nums">{{ row.line }}</span>
              <ScoreLine
                v-if="row.score"
                :score="row.score"
                class="mt-0.5"
              />
            </span>
            <PhotoFrame
              v-if="row.pictureId"
              :id="row.pictureId"
              alt=""
              loading="lazy"
              class="size-14 shrink-0 object-cover"
            />
            <UIcon
              name="i-lucide-chevron-right"
              class="size-5 shrink-0 text-dimmed"
            />
          </NuxtLink>
        </li>
      </ul>
      <div
        v-else-if="tab === 'own' && store.own?.length === 0"
        class="grid justify-items-start gap-3"
      >
        <p class="text-sm text-muted">
          {{ t('recipes.empty') }}
        </p>
        <UButton
          :label="t('recipes.browseReady')"
          color="neutral"
          variant="outline"
          @click="tab = 'ready'"
        />
      </div>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('recipes.none') }}
      </p>
    </div>
  </div>
</template>
