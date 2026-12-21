<script setup lang="ts">
import type { Claim } from '@baseline/shared'

/** What the label of a product could say of it in the EU: "dużo białka", "mało cukru". Nothing when none. */
defineProps<{ claims: Claim[] }>()

const { t } = useI18n()
</script>

<template>
  <p
    v-if="claims.length > 0"
    class="flex flex-wrap gap-1.5"
  >
    <span class="sr-only">{{ t('claims.group') }}:</span>
    <UBadge
      v-for="claim in claims"
      :key="claim"
      :label="t(`claims.${claim}`)"
      color="neutral"
      variant="subtle"
    />
  </p>
</template>
