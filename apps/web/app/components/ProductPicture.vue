<script setup lang="ts">
/** The picture of a product in its frame, on white as packshots are meant to be seen; an icon where there is none, and until it is here. */
const props = withDefaults(defineProps<{
  /** Where it may come from, the best first. */
  sources: readonly string[]
  /** What stands in its place. */
  icon?: string
  /** Empty where the words next to it say it all. */
  alt?: string
  /** In sight at once: not to be put off until somebody scrolls to it. */
  eager?: boolean
  iconClass?: string
}>(), { icon: 'i-lucide-package', alt: '', eager: false, iconClass: 'size-6' })

const { src, onError } = usePicture(() => props.sources)
/** The first time the server has to get it from the shop, which takes seconds. */
const loaded = ref<string | null>(null)
const isHere = computed(() => src.value !== null && loaded.value === src.value)

const image = useTemplateRef('image')
// One the server is still getting from a shop would hold up what the next page asks for: a browser has only so many questions open at once.
onBeforeUnmount(() => {
  if (image.value?.complete === false) image.value.removeAttribute('src')
})
</script>

<template>
  <span
    class="relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-default"
    :class="isHere ? 'bg-white' : 'bg-elevated/50 text-muted'"
  >
    <img
      v-if="src"
      ref="image"
      :key="src"
      :src="src"
      :alt="alt"
      :loading="eager ? 'eager' : 'lazy'"
      class="size-full object-contain"
      :class="{ 'opacity-0': !isHere }"
      @load="loaded = src"
      @error="onError"
    >
    <UIcon
      v-if="!isHere"
      :name="icon"
      class="absolute"
      :class="iconClass"
      aria-hidden="true"
    />
  </span>
</template>
