<script setup lang="ts">
/**
 * A number typed by a person. A comma and a dot both work as the decimal separator, and the
 * value is taken when the field is left, not on every key: a half-typed "82," is not a number yet.
 */
const model = defineModel<number | null>({ required: true })

const props = withDefaults(
  defineProps<{
    /** What the number is, for screen readers: the field has no visible label of its own. */
    label: string
    placeholder?: string
    /** Whole numbers only (reps, seconds). */
    integer?: boolean
    min?: number
    max?: number
    disabled?: boolean
  }>(),
  { placeholder: undefined, integer: false, min: 0, max: 100_000, disabled: false }
)

const text = ref(formatDecimal(model.value))
watch(model, (value) => {
  text.value = formatDecimal(value)
})

function take() {
  const parsed = parseDecimal(text.value)
  let next = model.value
  if (parsed === null) next = null
  else if (!Number.isNaN(parsed)) next = Math.min(props.max, Math.max(props.min, props.integer ? Math.round(parsed) : Math.round(parsed * 100) / 100))
  // Text that is not a number goes back to what was there.
  text.value = formatDecimal(next)
  if (next !== model.value) model.value = next
}
</script>

<template>
  <UInput
    v-model="text"
    :inputmode="integer ? 'numeric' : 'decimal'"
    :placeholder="placeholder"
    :aria-label="label"
    :disabled="disabled"
    autocomplete="off"
    enterkeyhint="done"
    :ui="{ base: 'text-center tabular-nums' }"
    @blur="take"
    @keydown.enter.prevent="take"
  />
</template>
