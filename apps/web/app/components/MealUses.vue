<script setup lang="ts">
/** What of the picked things goes into a dish, and what else it needs. */
defineProps<{
  uses: string[]
  /** Names of ingredients, as at the stove. */
  needs: string[]
}>()

const { t } = useI18n()
</script>

<template>
  <div class="grid gap-0.5 text-sm">
    <p
      v-if="uses.length > 0"
      class="text-default"
    >
      <span class="text-muted">{{ t('mealCreator.uses') }}</span> {{ uses.join(', ') }}
    </p>
    <p
      v-if="needs.length > 0"
      class="text-default"
    >
      <span class="text-muted">{{ t('mealCreator.needs') }}</span> {{ needs.map(uncapitalised).join(', ') }}
    </p>
    <p
      v-else
      class="text-muted"
    >
      {{ t('mealCreator.needsNothing') }}
    </p>
  </div>
</template>
