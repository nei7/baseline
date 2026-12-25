<script setup lang="ts">
import type { MealPlanDay, MealPlanIngredients } from '@baseline/shared'

/** What has to be bought for a plan: for which of its days and for how many people. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ days: MealPlanDay[] }>()

const { t } = useI18n()
const plans = useMealPlansStore()

const ingredients = ref<MealPlanIngredients['days'] | null>(null)
const errorKey = ref<string | null>(null)
/** The days that are left out. */
const without = ref<string[]>([])
const people = ref(1)

async function load() {
  errorKey.value = null
  ingredients.value = null
  try {
    ingredients.value = (await plans.ingredients(props.days)).days
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return
  without.value = []
  people.value = 1
  void load()
})

/** An empty day needs nothing, so there is nothing to choose about it. */
const filled = computed(() => props.days.flatMap(({ id, items }, at) => (items.length > 0 ? [{ id, n: at + 1 }] : [])))
const toggle = (id: string) => (without.value = without.value.includes(id) ? without.value.filter(other => other !== id) : [...without.value, id])

const rows = computed(() =>
  toBuy((ingredients.value ?? []).filter(({ id }) => !without.value.includes(id)).flatMap(({ lines }) => lines.map(line => ({ ...line, factor: line.factor * people.value }))))
)
</script>

<template>
  <BuyModal
    v-model:open="open"
    :rows="rows"
  >
    <div class="mb-3 grid gap-4">
      <div
        v-if="filled.length > 1"
        role="group"
        :aria-label="t('mealPlans.buy.days')"
        class="flex flex-wrap gap-2"
      >
        <UButton
          v-for="{ id, n } in filled"
          :key="id"
          :label="t('mealPlans.day', { n })"
          :color="without.includes(id) ? 'neutral' : 'primary'"
          :variant="without.includes(id) ? 'outline' : 'solid'"
          :aria-pressed="!without.includes(id)"
          size="sm"
          @click="toggle(id)"
        />
      </div>
      <UFormField
        :label="t('mealPlans.buy.people')"
        class="w-36"
      >
        <UInputNumber
          v-model="people"
          :min="1"
          :max="20"
          :aria-label="t('mealPlans.buy.people')"
        />
      </UFormField>
      <UAlert
        v-if="errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
      />
      <USkeleton
        v-else-if="!ingredients"
        class="h-40 rounded-lg"
      />
    </div>
  </BuyModal>
</template>
