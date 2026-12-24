<script setup lang="ts">
import { type Food, portionOf } from '@baseline/shared'

/** What is in a food about to be logged: the values of a label in the amount chosen and in 100 g, and its vitamins and minerals for whoever asks. */
const props = defineProps<{ food: Food, grams: number | null }>()

const { t } = useI18n()
const { gramsText } = useKitchenText()

const amount = computed(() => (props.grams && props.grams > 0 ? props.grams : 100))
const columns = computed(() => [
  ...(amount.value === 100 ? [] : [{ label: gramsText(amount.value), values: portionOf(props.food, amount.value) }]),
  { label: t('claims.per100g'), values: props.food }
])
const wasOpened = ref(false)
</script>

<template>
  <section
    :aria-label="t('productInside.values')"
    class="grid gap-3"
  >
    <h3 class="font-medium text-highlighted">
      {{ t('productInside.values') }}
    </h3>
    <ValuesTable :columns="columns" />
    <!-- Asked for only when somebody looks: a meal is logged more often than read about. -->
    <details @toggle="wasOpened = true">
      <summary class="cursor-pointer text-sm text-default">
        {{ t('nutrientsInside.title') }}
      </summary>
      <NutrientsInside
        v-if="wasOpened"
        :of="{ food: food.id, isRecipe: food.source === 'recipe' }"
        :size="gramsText(amount)"
        :grams="amount"
        untitled
        class="mt-1"
      />
    </details>
  </section>
</template>
