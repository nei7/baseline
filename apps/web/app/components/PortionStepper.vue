<script setup lang="ts">
/** For how many the dish is being made. */
const portions = defineModel<number>({ required: true })
const { max = 50 } = defineProps<{ max?: number }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex items-center gap-1">
    <UButton
      icon="i-lucide-minus"
      color="neutral"
      variant="outline"
      :disabled="portions <= 1"
      :aria-label="t('recipes.fewer')"
      @click="portions--"
    />
    <span
      class="min-w-24 text-center text-sm font-medium text-highlighted tabular-nums"
      aria-live="polite"
    >{{ t('recipes.portions', { n: portions }, portions) }}</span>
    <UButton
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      :disabled="portions >= max"
      :aria-label="t('recipes.more')"
      @click="portions++"
    />
  </div>
</template>
