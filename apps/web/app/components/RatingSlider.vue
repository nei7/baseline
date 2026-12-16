<script setup lang="ts">
/** A zero-to-ten scale as a slider, with the number shown next to its name and a word at each end. */
const model = defineModel<number>({ required: true })

defineProps<{
  label: string
  low: string
  high: string
}>()

const id = useId()
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between gap-3">
      <label
        :for="id"
        class="text-sm font-medium text-highlighted"
      >{{ label }}</label>
      <span class="text-sm text-default tabular-nums">{{ model }} / 10</span>
    </div>
    <!-- The filled part of the track follows the value; the browser's own slider does the rest. -->
    <input
      :id="id"
      v-model.number="model"
      type="range"
      min="0"
      max="10"
      step="1"
      class="mt-1 h-11 w-full"
      :style="{ '--fill': `${model * 10}%` }"
    >
    <div class="flex justify-between text-xs text-muted">
      <span>{{ low }}</span>
      <span>{{ high }}</span>
    </div>
  </div>
</template>

<style scoped>
input[type='range'] {
  appearance: none;
  background: transparent;
  cursor: pointer;
}

input[type='range']::-webkit-slider-runnable-track {
  height: 0.375rem;
  border-radius: 9999px;
  background: linear-gradient(to right, var(--ui-primary) var(--fill), var(--ui-bg-accented) var(--fill));
}

input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 1.5rem;
  height: 1.5rem;
  margin-top: -0.5625rem;
  border: 2px solid var(--ui-bg);
  border-radius: 9999px;
  background: var(--ui-primary);
}

input[type='range']::-moz-range-track {
  height: 0.375rem;
  border-radius: 9999px;
  background: var(--ui-bg-accented);
}

input[type='range']::-moz-range-progress {
  height: 0.375rem;
  border-radius: 9999px;
  background: var(--ui-primary);
}

input[type='range']::-moz-range-thumb {
  width: 1.5rem;
  height: 1.5rem;
  border: 2px solid var(--ui-bg);
  border-radius: 9999px;
  background: var(--ui-primary);
}

input[type='range']:focus-visible {
  outline: 3px solid color-mix(in oklab, var(--ui-primary) 40%, transparent);
  outline-offset: 2px;
  border-radius: 0.375rem;
}
</style>
