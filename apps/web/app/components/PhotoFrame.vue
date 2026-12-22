<script setup lang="ts">
/** One of the person's own photographs. Where it does not come there is nothing: the words do without it. */
const props = defineProps<{ id: string, alt: string }>()

const { src, onError } = usePicture(() => [photoPath(props.id)])
</script>

<template>
  <img
    v-if="src"
    :key="src"
    :src="src"
    :alt="alt"
    class="rounded-lg border border-default bg-elevated"
    @error="onError"
  >
</template>
