<script setup lang="ts">
/** A one-to-five scale: five buttons in a row, with a word at each end. */
const model = defineModel<number | null>({ required: true })

defineProps<{
  label: string
  low: string
  high: string
}>()

const id = useId()
</script>

<template>
  <div
    role="radiogroup"
    :aria-labelledby="id"
  >
    <p
      :id="id"
      class="text-sm font-medium text-highlighted"
    >
      {{ label }}
    </p>
    <div class="mt-2 flex gap-2">
      <button
        v-for="n in 5"
        :key="n"
        type="button"
        role="radio"
        :aria-checked="model === n"
        :aria-label="`${label}: ${n}`"
        class="flex h-11 flex-1 items-center justify-center rounded-md border text-sm font-medium tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
        :class="model === n ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
        @click="model = model === n ? null : n"
      >
        {{ n }}
      </button>
    </div>
    <div class="mt-1 flex justify-between text-xs text-muted">
      <span>{{ low }}</span>
      <span>{{ high }}</span>
    </div>
  </div>
</template>
