<script setup lang="ts">
import { normaliseText } from '@baseline/shared'

/**
 * Whose products to show. There are some twenty-five chains, too many for a row of buttons, so in the row are those of the
 * person's own shops, and all of them are in a window, to be found by name. What is chosen is always in the
 * row: it is seen, and taken off, without opening anything.
 */
const props = defineProps<{
  /** The largest first. */
  chains: readonly { chain: string, count: number }[]
}>()
/** None: all of them. */
const chosen = defineModel<string[]>({ required: true })

const { t } = useI18n()
const shops = useShopsStore()
const phone = useMediaQuery('(max-width: 639px)')

/** How many of the largest stand in the row of somebody who has not said yet where they shop. */
const LARGEST = 3

const mine = computed(() => {
  const names = new Set(shops.chains.map(chainOf))
  return props.chains.filter(({ chain }) => names.has(chain))
})
const inRow = computed(() => {
  const near = (mine.value.length > 0 ? mine.value : props.chains.slice(0, LARGEST)).map(({ chain }) => chain)
  return [...near, ...props.chains.map(({ chain }) => chain).filter(chain => chosen.value.includes(chain) && !near.includes(chain))]
})

const toggle = (chain: string) => {
  chosen.value = chosen.value.includes(chain) ? chosen.value.filter(known => known !== chain) : [...chosen.value, chain]
}

// ---- all of them ------------------------------------------------------------------------------

const open = ref(false)
const query = ref('')
watch(open, () => (query.value = ''))

/** "e leclerc" is E.Leclerc, and "polo market" is POLOmarket. */
const lettersOf = (text: string) => normaliseText(text).replace(/[^\p{L}\d]/gu, '')
const groups = computed(() => {
  const own = new Set(mine.value.map(({ chain }) => chain))
  const found = props.chains.filter(({ chain }) => lettersOf(chain).includes(lettersOf(query.value)))
  return [
    { key: 'mine', title: t('shops.mine'), chains: found.filter(({ chain }) => own.has(chain)) },
    { key: 'others', title: own.size > 0 ? t('products.chainPicker.others') : null, chains: found.filter(({ chain }) => !own.has(chain)) }
  ].filter(({ chains }) => chains.length > 0)
})
</script>

<template>
  <div
    role="group"
    :aria-label="t('products.chains')"
  >
    <ul class="flex flex-wrap gap-2">
      <li
        v-for="chain in inRow"
        :key="chain"
      >
        <UButton
          :label="chain"
          :color="chosen.includes(chain) ? 'primary' : 'neutral'"
          :variant="chosen.includes(chain) ? 'solid' : 'outline'"
          :aria-pressed="chosen.includes(chain)"
          icon="i-lucide-store"
          size="sm"
          @click="toggle(chain)"
        />
      </li>
      <li v-if="chains.length > inRow.length || chosen.length > 0">
        <UButton
          :label="t('products.chainPicker.open')"
          trailing-icon="i-lucide-chevron-down"
          color="neutral"
          variant="outline"
          size="sm"
          aria-haspopup="dialog"
          @click="open = true"
        />
      </li>
    </ul>

    <UModal
      v-model:open="open"
      :title="t('products.chains')"
      :description="t('products.chainPicker.lead')"
      :fullscreen="phone"
    >
      <template #body>
        <div class="grid gap-4">
          <UInput
            v-model="query"
            icon="i-lucide-search"
            :placeholder="t('products.chainPicker.search')"
            :aria-label="t('products.chainPicker.search')"
            autocomplete="off"
            class="w-full"
          />
          <section
            v-for="group in groups"
            :key="group.key"
          >
            <h3
              v-if="group.title"
              class="text-sm font-medium text-highlighted"
            >
              {{ group.title }}
            </h3>
            <ul class="divide-y divide-default">
              <li
                v-for="{ chain, count } in group.chains"
                :key="chain"
              >
                <!-- The whole row can be pressed, and it is as high as a thumb is wide. -->
                <UCheckbox
                  :model-value="chosen.includes(chain)"
                  size="xl"
                  :ui="{ root: 'items-center', label: 'flex min-h-11 cursor-pointer items-center justify-between gap-3' }"
                  @update:model-value="toggle(chain)"
                >
                  <template #label>
                    <span class="min-w-0 text-default">{{ chain }}</span>
                    <span class="shrink-0 text-sm font-normal text-muted tabular-nums">{{ t('products.found', { n: formatCount(count) }, count) }}</span>
                  </template>
                </UCheckbox>
              </li>
            </ul>
          </section>
          <p
            v-if="groups.length === 0"
            role="status"
            class="text-sm text-muted"
          >
            {{ t('products.chainPicker.none') }}
          </p>
        </div>
      </template>
      <template #footer>
        <UButton
          v-if="chosen.length > 0"
          :label="t('products.chainPicker.clear')"
          color="neutral"
          variant="ghost"
          @click="chosen = []"
        />
        <UButton
          :label="t('products.chainPicker.done')"
          class="ml-auto"
          @click="open = false"
        />
      </template>
    </UModal>
  </div>
</template>
