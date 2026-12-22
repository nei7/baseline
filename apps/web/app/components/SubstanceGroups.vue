<script setup lang="ts">
import type { AddedGroup } from '~/utils/substances'

/** Added vitamins, minerals and amino acids, side by side under the name of their kind: there may be thirty of them. */
defineProps<{ groups: readonly AddedGroup[] }>()

const { t } = useI18n()
const { nameOf } = useSubstanceText()
</script>

<template>
  <div class="grid gap-3">
    <div
      v-for="{ kind, items } in groups"
      :key="kind"
    >
      <p class="font-medium text-highlighted">
        {{ t(`productInside.groups.${kind}`) }}
      </p>
      <ul class="mt-1.5 flex flex-wrap gap-1.5">
        <li
          v-for="({ item, form }, index) in items"
          :key="index"
          class="rounded-md border border-default px-2 py-0.5 text-default"
        >
          {{ nameOf(item) }}<sup
            v-if="item.marks.length > 0"
            class="ml-0.5 text-muted"
          >{{ item.marks.join(' ') }}</sup><span
            v-if="form"
            class="text-muted"
          > ({{ form }})</span>
        </li>
      </ul>
    </div>
  </div>
</template>
