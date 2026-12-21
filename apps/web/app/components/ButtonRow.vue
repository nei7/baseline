<script setup lang="ts">
/** Buttons in one line that moves sideways under a finger. Where there is room, they take as many lines as they need. */
defineProps<{
  /** What they choose, when they belong together. */
  label?: string
}>()
</script>

<template>
  <!-- Up to the edges of a phone, so that a button cut in half shows there is more. The padding keeps the focus ring whole. -->
  <div
    :role="label ? 'group' : undefined"
    :aria-label="label"
    class="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] *:shrink-0 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
  >
    <slot />
  </div>
</template>
