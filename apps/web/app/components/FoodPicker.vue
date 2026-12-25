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
const products = useProductsStore()
const offers = useOffersStore()
const { foodOf, saveFor } = useCardFood()

const { query, answer, found, isForNothing, searching, search } = useFoodSearch({ withRecent: true })
const isEmpty = computed(() => found.value.foods.length === 0 && found.value.shops.length === 0)
/** With a good signal the answer is there before anybody could read that it is on its way. */
const isSlow = refDebounced(searching, 400)

onMounted(() => {
  void search()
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
      :loading="searching && isSlow"
      :placeholder="t('nutrition.add.search')"
      :aria-label="t('nutrition.add.search')"
      autocomplete="off"
      class="w-full"
    />
    <p
      v-if="answer.offline"
      class="text-sm text-muted"
    >
      {{ t('nutrition.add.offline') }}
    </p>
    <slot
      v-if="query.trim() === ''"
      name="start"
    />
    <p
      v-if="!answer.offline && isForNothing && answer.foods.length > 0"
      class="text-sm text-muted"
    >
      {{ t('nutrition.add.recent') }}
    </p>

    <FoodResults
      v-if="!isEmpty"
      :found="found"
      :answer="answer"
      :opening="opening"
      @pick="emit('pick', $event)"
      @open="openCard"
    />
    <p
      v-else-if="!searching"
      class="py-3 text-sm text-muted"
    >
      {{ isForNothing ? t('nutrition.add.empty') : t('nutrition.add.none') }}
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
