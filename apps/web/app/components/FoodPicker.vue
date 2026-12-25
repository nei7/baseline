<script setup lang="ts">
import type { Food, FoodInput } from '@baseline/shared'

/**
 * Finding a food: among the foods and dishes of the app and of the person, and the things from the
 * shops and the leaflets. One that is not there yet is made from its label. How much of it and what
 * for is up to whoever asked.
 */
const emit = defineEmits<{ pick: [food: Food] }>()
/** What is being made from a label: a thing from a shop, or one of the person's own. */
const making = defineModel<ShelfCard | 'own' | null>('making', { required: true })

defineSlots<{
  /** Under the field while nothing is typed. */
  start?: () => unknown
  /** Other ways than searching. */
  actions?: () => unknown
}>()

const { t } = useI18n()
const toast = useToast()
const store = useNutritionStore()
const products = useProductsStore()
const offers = useOffersStore()
const { foodOf, saveFor } = useCardFood()

const query = ref('')
const results = ref<Food[]>([])
/** What the results are for: what is typed runs ahead of them. */
const answered = ref('')
const isShort = computed(() => answered.value.trim().length < 2)
const found = computed(() => foundBy(answered.value, results.value, isShort.value ? [] : products.cards))
const isEmpty = computed(() => found.value.foods.length === 0 && found.value.shops.length === 0)
const offline = ref(false)
const searching = ref(false)

let asked = 0
async function runSearch() {
  const mine = ++asked
  searching.value = true
  const asking = query.value
  const answer = await store.search(asking)
  // An answer to an earlier keystroke must not replace a later one.
  if (mine !== asked) return
  results.value = answer.items
  answered.value = asking
  offline.value = answer.offline
  searching.value = false
}
const searchSoon = useDebounceFn(runSearch, 250)
watch(query, () => void searchSoon())

onMounted(() => {
  void runSearch()
  void products.load()
  void offers.ensure()
})

/** The thing from a shop being looked up. */
const opening = ref<string | null>(null)

/** The food it is; one that is not there yet is made from its label. */
async function openCard(card: ShelfCard) {
  opening.value = card.id
  try {
    const food = await foodOf(card)
    if (food) emit('pick', food)
    else making.value = card
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    opening.value = null
  }
}

const saving = ref(false)
const source = computed(() => (making.value === 'own' ? null : making.value))

async function createFood(input: FoodInput) {
  saving.value = true
  try {
    const food = await saveFor(source.value, input)
    making.value = null
    emit('pick', food)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <!-- A product of one's own -->
  <FoodForm
    v-if="making"
    :key="source?.id"
    :initial="source ? startOf(source) : undefined"
    :suggested-name="query.trim()"
    :loading="saving"
    @submit="createFood"
    @cancel="making = null"
  />
  <div
    v-else
    class="grid gap-3"
  >
    <UInput
      v-model="query"
      icon="i-lucide-search"
      :placeholder="t('nutrition.add.search')"
      :aria-label="t('nutrition.add.search')"
      autocomplete="off"
      class="w-full"
    />
    <p
      v-if="offline"
      class="text-sm text-muted"
    >
      {{ t('nutrition.add.offline') }}
    </p>
    <slot
      v-if="query.trim() === ''"
      name="start"
    />
    <p
      v-if="!offline && isShort && results.length > 0"
      class="text-sm text-muted"
    >
      {{ t('nutrition.add.recent') }}
    </p>

    <FoodResults
      v-if="!isEmpty"
      :found="found"
      :opening="opening"
      @pick="emit('pick', $event)"
      @open="openCard"
    />
    <p
      v-else-if="!searching"
      class="py-3 text-sm text-muted"
    >
      {{ isShort ? t('nutrition.add.empty') : t('nutrition.add.none') }}
    </p>

    <div class="flex flex-wrap gap-2">
      <slot name="actions" />
      <UButton
        :label="t('nutrition.custom.title')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        @click="making = 'own'"
      />
    </div>
  </div>
</template>
