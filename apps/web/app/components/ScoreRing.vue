<script setup lang="ts">
/**
 * One score as a ring: how far the number is on the way to its most, the number itself in the
 * middle, and under the ring its name and the word for its band. Colour fills the arc only, in the
 * step of its band, and the track is a lighter step of the same hue. The number and the words are in
 * the colours of text. A score that is not there has an empty ring and says why in a few words.
 */
const props = withDefaults(
  defineProps<{
    name: string
    /** null: there is none. */
    value: number | null
    most: number
    /** How many decimal places the number has, always: 7,0 and not 7. */
    digits?: number
    /** The word for its band, and the colour of that band. */
    band?: string | null
    color?: string | null
    /** Why there is none, in a few words. */
    reason?: string
    /** Larger where it stands alone, smaller where three stand side by side on a phone. */
    size?: 'sm' | 'lg'
  }>(),
  { digits: 0, band: null, color: null, reason: '', size: 'sm' }
)

const { t } = useI18n()

/** In the units of the picture, which is 100 wide. */
const LINE = 9
const R = 50 - LINE / 2 - 1
const AROUND = 2 * Math.PI * R

const there = computed(() => props.value !== null && props.color !== null)
const share = computed(() => (there.value ? ringShare(props.value, props.most) : 0))
const text = computed(() => (props.value === null ? '–' : formatDecimal(props.value, props.digits, props.digits)))
const track = computed(() => (there.value ? `color-mix(in oklab, ${props.color} 22%, transparent)` : 'var(--ui-bg-accented)'))
const label = computed(() =>
  props.value === null
    ? t('scores.ringEmpty', { name: props.name, reason: props.reason })
    : t('scores.ring', { name: props.name, value: text.value, most: props.most, band: props.band ?? '' })
)
</script>

<template>
  <div
    role="img"
    :aria-label="label"
    class="flex flex-col items-center text-center"
  >
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      class="block w-full"
      :class="size === 'lg' ? 'max-w-32' : 'max-w-24'"
    >
      <circle
        cx="50"
        cy="50"
        :r="R"
        fill="none"
        :stroke-width="LINE"
        :style="{ stroke: track }"
      />
      <!-- From the top, clockwise. Nothing is drawn for a zero: a round end alone would pass for a little. -->
      <circle
        v-if="share > 0 && color"
        cx="50"
        cy="50"
        :r="R"
        fill="none"
        :stroke="color"
        :stroke-width="LINE"
        stroke-linecap="round"
        :stroke-dasharray="`${share * AROUND} ${AROUND}`"
        transform="rotate(-90 50 50)"
      />
      <text
        x="50"
        y="50"
        text-anchor="middle"
        dominant-baseline="central"
        :fill="value === null ? 'var(--ui-text-dimmed)' : 'var(--ui-text-highlighted)'"
        :font-size="text.length > 3 ? 23 : 27"
        font-weight="600"
      >{{ text }}</text>
    </svg>
    <span class="mt-1.5 text-sm font-medium text-default">{{ name }}</span>
    <span class="text-xs text-muted">{{ value === null ? reason : band }}</span>
  </div>
</template>
