<script setup lang="ts">
import { type MealPlanDay, type MealSlot, isLocalDate } from '@baseline/shared'

/** A planned day, or some of its meals, put into the diary of a day as ordinary entries. */
const day = defineModel<MealPlanDay | null>('day', { required: true })

const { t } = useI18n()
const toast = useToast()
const nutrition = useNutritionStore()
const today = useTodayStore()

const open = computed({
  get: () => day.value !== null,
  set: (isOpen) => {
    if (!isOpen) day.value = null
  }
})
const date = ref('')
const without = ref<MealSlot[]>([])
const saving = ref(false)
watch(day, (value) => {
  if (!value) return
  date.value = today.currentDate()
  without.value = []
})

const meals = computed(() => (day.value ? mealsOfDay(day.value).filter(({ items }) => items.length > 0) : []))
const chosen = computed(() => meals.value.filter(({ meal }) => !without.value.includes(meal)).flatMap(({ items }) => items))
/** The diary is of what was eaten: it has no days to come. */
const isDate = computed(() => isLocalDate(date.value) && date.value <= today.currentDate())

async function save() {
  if (!isDate.value || chosen.value.length === 0) return
  saving.value = true
  try {
    await nutrition.logPlanned(date.value, chosen.value)
    toast.add({ title: t('recipes.log.saved'), icon: 'i-lucide-check' })
    day.value = null
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('mealPlans.diary.title')"
    :description="t('mealPlans.diary.lead')"
  >
    <template #body>
      <form
        class="grid gap-4"
        novalidate
        @submit.prevent="save"
      >
        <UFormField
          :label="t('mealPlans.diary.date')"
          class="w-44"
        >
          <UInput
            v-model="date"
            type="date"
            :max="today.currentDate()"
            class="w-full"
          />
        </UFormField>
        <ul class="divide-y divide-default">
          <li
            v-for="{ meal, items } in meals"
            :key="meal"
            class="py-2.5"
          >
            <UCheckbox
              :model-value="!without.includes(meal)"
              :label="t(`meals.${meal}`)"
              :description="items.map(item => item.name).join('; ')"
              @update:model-value="without = $event === true ? without.filter(other => other !== meal) : [...without, meal]"
            />
          </li>
        </ul>
        <UButton
          type="submit"
          :label="t('mealPlans.diary.confirm')"
          :loading="saving"
          :disabled="!isDate || chosen.length === 0"
          class="justify-self-end"
        />
      </form>
    </template>
  </UModal>
</template>
