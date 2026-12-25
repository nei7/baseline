<script setup lang="ts">
import { MAX_PLAN_PORTIONS } from '@baseline/shared'

/** How much of something a plan has: a dish in portions, anything else in grams. */
const amount = defineModel<number | null>({ required: true })
defineProps<{ dish: boolean }>()

const { t } = useI18n()
</script>

<template>
  <UFormField
    :label="dish ? t('recipes.log.portions') : t('nutrition.add.grams')"
    class="w-36"
  >
    <NumberField
      v-model="amount"
      live
      :max="dish ? MAX_PLAN_PORTIONS : 5000"
      :label="dish ? t('recipes.log.portions') : t('nutrition.add.grams')"
    />
  </UFormField>
</template>
