<script setup lang="ts">
import type { EvidenceGrade } from '@baseline/shared'

/** How strong the research behind a habit is, as a letter that explains itself on hover or focus. */
defineProps<{ grade: EvidenceGrade }>()

const { t } = useI18n()
</script>

<template>
  <UTooltip :text="t(`evidence.${grade}.description`)">
    <UBadge
      :label="t(`evidence.${grade}.label`)"
      color="neutral"
      variant="subtle"
      tabindex="0"
    />
  </UTooltip>
</template>
