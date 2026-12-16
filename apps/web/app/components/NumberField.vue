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
    /** Pass the number on while it is typed too: for a field whose result is shown next to it. */
    live?: boolean
  }>(),
  { placeholder: undefined, integer: false, min: 0, max: 100_000, disabled: false, live: false }
)

/** The number a text stands for: null for nothing, undefined for text that is not a number. */
function read(value: string): number | null | undefined {
  const parsed = parseDecimal(value)
  if (parsed === null) return null
  if (Number.isNaN(parsed)) return undefined
  return Math.min(props.max, Math.max(props.min, props.integer ? Math.round(parsed) : Math.round(parsed * 100) / 100))
}

const text = ref(formatDecimal(model.value))
watch(model, (value) => {
  // What is being typed already says this number, in the person's own way ("12," or "12.0").
  if (props.live && read(text.value) === value) return
  text.value = formatDecimal(value)
})

watch(text, (value) => {
  if (!props.live) return
  const next = read(value)
  if (next !== undefined && next !== model.value) model.value = next
})

function take() {
  const typed = read(text.value)
  // Text that is not a number goes back to what was there.
  const next = typed === undefined ? model.value : typed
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
