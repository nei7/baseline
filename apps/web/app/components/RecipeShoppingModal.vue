<script setup lang="ts">
import type { RecipeIngredient } from '@baseline/shared'

/** What has to be bought for a recipe. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ ingredients: RecipeIngredient[], factor: number }>()

const rows = computed(() => toBuy(props.ingredients.map(ingredient => ({ ...ingredient, factor: props.factor }))))
</script>

<template>
  <BuyModal
    v-model:open="open"
    :rows="rows"
  />
</template>
