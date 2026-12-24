<script setup lang="ts">
import { NUTRIENTS_INSIDE_SOURCES } from '@baseline/shared'

/** How the vitamins of a product or a dish are counted, how sure they are, what cooking takes and where it is all from: folded until somebody asks. */
defineProps<{ dish: boolean }>()

const { t } = useI18n()
</script>

<template>
  <details class="text-sm text-muted">
    <summary class="cursor-pointer">
      {{ t('nutrientsInside.how') }}
    </summary>
    <div class="mt-2 grid gap-2">
      <p>{{ dish ? t('nutrientsInside.howDish') : t('nutrientsInside.howProduct') }}</p>
      <p>{{ dish ? t('nutrientsInside.howSureDish') : t('nutrientsInside.howSure') }}</p>
      <p>{{ t('nutrientsInside.howCooking') }}</p>
      <p>{{ t('nutrientsInside.howDay') }}</p>
      <p>{{ t('nutrientsInside.howMissing') }}</p>
      <ul class="grid gap-1">
        <li
          v-for="source in NUTRIENTS_INSIDE_SOURCES"
          :key="source.url"
        >
          <a
            :href="source.url"
            target="_blank"
            rel="noopener noreferrer"
            class="underline decoration-1 underline-offset-2"
          >{{ source.citation }}</a>
        </li>
      </ul>
    </div>
  </details>
</template>
