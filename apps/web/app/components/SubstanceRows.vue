<script setup lang="ts">
import type { Substance, SubstanceKind } from '@baseline/shared'

/**
 * Things out of a list of ingredients, one under another as the label has them, with what each of
 * them is made of under it. An additive says what it is there for and which number it has: words
 * to look it up by, not a verdict.
 */
const props = defineProps<{
  items: readonly Substance[]
  /** What kind of thing they are a part of, which is not said again next to each. */
  under?: SubstanceKind | null
}>()

const { nameOf, tagOf, alsoOf } = useSubstanceText()

const things = computed(() => props.items.map(item => ({ item, inside: laidOut(item.parts), tag: tagOf(item, props.under), also: alsoOf(item) })))
</script>

<template>
  <ol class="grid gap-1.5">
    <li
      v-for="({ item, inside, tag, also }, index) in things"
      :key="index"
    >
      <p class="wrap-break-word *:mr-1.5">
        <span class="text-default">{{ nameOf(item) }}<sup
          v-if="item.marks.length > 0"
          class="ml-0.5 text-muted"
        >{{ item.marks.join(' ') }}</sup></span>
        <span
          v-if="item.percent !== null"
          class="font-medium text-highlighted tabular-nums"
        >{{ formatDecimal(item.percent, 2) }}%</span>
        <span
          v-if="item.remark"
          class="text-muted"
        >{{ item.remark }}</span>
        <span
          v-if="also"
          class="text-muted"
        >{{ also }}</span>
        <UBadge
          v-if="tag"
          :label="tag"
          color="neutral"
          variant="subtle"
          size="sm"
          class="align-middle"
        />
      </p>
      <div
        v-if="item.parts.length > 0"
        class="mt-1.5 grid gap-1.5 border-l border-default pl-3"
      >
        <SubstanceRows
          v-if="inside.rows.length > 0"
          :items="inside.rows"
          :under="item.kind"
        />
        <SubstanceGroups
          v-if="inside.groups.length > 0"
          :groups="inside.groups"
        />
      </div>
    </li>
  </ol>
</template>
