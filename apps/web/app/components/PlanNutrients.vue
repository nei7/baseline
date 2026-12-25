<script setup lang="ts">
import type { MealPlanRating } from '@baseline/shared'

/** The vitamins and minerals a plan has little of, on an average day, with where to find more. */
defineProps<{ nutrients: NonNullable<MealPlanRating['nutrients']> }>()

const { t } = useI18n()
</script>

<template>
  <div class="grid gap-3">
    <p class="text-sm text-muted">
      {{ nutrients.low.length > 0 ? t('mealPlans.nutrients.lead') : t('mealPlans.nutrients.enough') }}
    </p>
    <ul
      v-if="nutrients.low.length > 0"
      class="grid gap-4"
    >
      <li
        v-for="row in nutrients.low"
        :key="row.key"
      >
        <NutrientMeter
          :of="row.key"
          :amount="row.amount"
          :reference="row.reference"
        >
          <p
            v-if="row.richIn.length > 0"
            class="mt-1.5 text-sm text-muted"
          >
            {{ t('nutrients.richIn', { foods: row.richIn.map(food => food.name).join('; ') }) }}
          </p>
        </NutrientMeter>
      </li>
    </ul>
    <p
      v-if="nutrients.unknown.length > 0"
      class="text-sm text-muted"
    >
      {{ t('nutrientsInside.unknown', { names: nutrients.unknown.map(key => t(`nutrients.names.${key}`)).join(', ') }) }}
    </p>
    <p
      v-if="nutrients.leftOut.length > 0"
      class="text-sm text-muted"
    >
      {{ t('nutrientsInside.leftOut', { names: nutrients.leftOut.join('; ') }) }}
    </p>
    <p class="text-sm text-muted">
      {{ t('mealPlans.nutrients.honest') }}
    </p>
  </div>
</template>
