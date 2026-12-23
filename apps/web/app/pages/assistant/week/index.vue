<script setup lang="ts">
import { startOfIsoWeek } from '@baseline/shared'

/** A week without a day in its address is the one that is going on. */
definePageMeta({
  middleware: () => navigateTo(`/assistant/week/${startOfIsoWeek(useTodayStore().currentDate())}`, { replace: true })
})
</script>

<template>
  <div />
</template>
