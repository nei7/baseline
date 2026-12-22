<script setup lang="ts">
import type { SourcePage } from '@baseline/shared'

/** Where something is from, in words, with the page of the maker or of the other shop to look at where it is from one. */
defineProps<{ text: string, page: SourcePage | null }>()
</script>

<template>
  <p class="mt-2 text-sm text-muted">
    {{ text }}
    <a
      v-if="page"
      :href="page.url"
      target="_blank"
      rel="noopener noreferrer"
      class="underline decoration-1 underline-offset-2"
    >{{ page.name }}</a>
  </p>
</template>
