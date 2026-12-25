<script setup lang="ts">
import { type MealPlanItem, kitchenName } from '@baseline/shared'

/** Something in a plan: how much of it, its recipe, and taking it out. */
const item = defineModel<MealPlanItem | null>('item', { required: true })
const emit = defineEmits<{ change: [item: MealPlanItem], remove: [id: string] }>()

const { t } = useI18n()

const open = computed({
  get: () => item.value !== null,
  set: (isOpen) => {
    if (!isOpen) item.value = null
  }
})
const isDish = computed(() => item.value?.portions != null)
const amount = ref<number | null>(null)
watch(item, value => (amount.value = value ? (value.portions ?? value.grams) : null))

const changed = computed(() => {
  if (!item.value || !amount.value || amount.value < (isDish.value ? 0.25 : 0.1)) return null
  return withAmount(item.value, isDish.value ? { portions: amount.value, grams: null } : { portions: null, grams: amount.value })
})

function save() {
  if (!changed.value) return
  emit('change', changed.value)
  item.value = null
}

function remove() {
  if (item.value) emit('remove', item.value.id)
  item.value = null
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="kitchenName(item?.name ?? '')"
    :description="t('mealPlans.item.lead')"
  >
    <template #body>
      <form
        v-if="item"
        class="grid gap-4"
        novalidate
        @submit.prevent="save"
      >
        <PlanAmountField
          v-model="amount"
          :dish="isDish"
        />
        <p
          v-if="changed"
          class="text-default tabular-nums"
        >
          {{ t('nutrition.add.portion', { kcal: formatDecimal(changed.macros.kcal, 0), protein: formatDecimal(changed.macros.proteinG, 0), fat: formatDecimal(changed.macros.fatG, 0), carbs: formatDecimal(changed.macros.carbsG, 0) }) }}
        </p>
        <UButton
          v-if="isDish"
          :to="`/nutrition/recipes/${item.foodId}`"
          :label="t('mealPlans.item.recipe')"
          icon="i-lucide-cooking-pot"
          color="neutral"
          variant="outline"
          class="justify-self-start"
        />
        <div class="flex flex-wrap justify-between gap-2">
          <UButton
            :label="t('mealPlans.item.remove')"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            @click="remove"
          />
          <UButton
            type="submit"
            :label="t('common.save')"
            :disabled="!changed"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
