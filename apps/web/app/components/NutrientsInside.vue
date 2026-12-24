<script setup lang="ts">
import { NUTRIENT_UNITS, type NutrientsInside, type ReferenceKey, kitchenName, nutrientGroups } from '@baseline/shared'

/**
 * The vitamins and minerals in a product or in a portion of a dish, next to what is enough for a
 * day. No label has them: the server works them out from the ingredients, and the section says so.
 * It says how much there is, never whether that is good or bad.
 */
const props = defineProps<{
  /** Whose they are. */
  of: { product: string } | { offer: string } | { recipe: string } | { food: string, isRecipe: boolean }
  /** How much of it they are in, in words. */
  size: string
  /** The same in grams, where it is not what the server speaks of: 100 g of a food. */
  grams?: number
  /** The title stands above it already. */
  untitled?: boolean
}>()

const { t } = useI18n()
const api = useApi()
const today = useTodayStore()

const isDish = computed(() => 'recipe' in props.of)
const kind = computed(() => (isDish.value ? 'dish' : 'product'))
/** A dish logged like any other food is told by weight, but it is made of ingredients all the same. */
const isMade = computed(() => isDish.value || ('isRecipe' in props.of && props.of.isRecipe))

async function ask(): Promise<NutrientsInside | null> {
  const { of } = props
  const query = { date: today.currentDate() }
  if ('recipe' in of) return unwrap(api.GET('/api/v1/recipes/{id}/nutrients', { params: { path: { id: of.recipe }, query } }))
  if ('food' in of) return (await unwrap(api.GET('/api/v1/foods/{id}/nutrients', { params: { path: { id: of.food }, query } }))).nutrients
  if ('offer' in of) return (await unwrap(api.GET('/api/v1/offers/{id}/nutrients', { params: { path: { id: of.offer }, query } }))).nutrients
  return (await unwrap(api.GET('/api/v1/shop-products/{id}/nutrients', { params: { path: { id: of.product }, query } }))).nutrients
}

/** undefined until the server has answered. */
const inside = shallowRef<NutrientsInside | null>()
const errorKey = ref<string | null>(null)
let asked = 0
async function load() {
  const mine = ++asked
  inside.value = undefined
  errorKey.value = null
  try {
    const answer = await ask()
    if (mine === asked) inside.value = answer
  } catch (error) {
    if (mine === asked) errorKey.value = problemMessageKey(error)
  }
}
watch(() => Object.entries(props.of).join(), load, { immediate: true })

const groups = computed(() => {
  if (!inside.value) return []
  const by = (props.grams ?? inside.value.grams) / inside.value.grams
  return nutrientGroups({ ...inside.value, nutrients: inside.value.nutrients.map(one => ({ ...one, amount: one.amount * by })) })
})
const isKnown = computed(() => groups.value.some(({ rows, traces, added }) => rows.length + traces.length + added.length > 0))
const total = computed(() => groups.value.reduce((sum, { rows }) => sum + rows.length, 0))
const isLong = computed(() => groups.value.some(({ rows, first }) => first < rows.length))
const all = ref(false)

const names = (keys: readonly ReferenceKey[]) => keys.map(key => t(`nutrientsInside.brief.${key}`)).join(', ')
const leftOut = computed(() => [...new Set((inside.value?.leftOut ?? []).map(kitchenName))].join('; '))
const percent = (share: number) => Math.round(share * 100)
const color = areaColor('nutrition')
const track = `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <section :aria-label="t('nutrientsInside.title')">
    <h2
      v-if="!untitled"
      class="text-highlighted"
      :class="isDish ? 'font-medium' : 'text-lg font-semibold'"
    >
      {{ t('nutrientsInside.title') }}
    </h2>
    <div
      v-if="errorKey"
      class="mt-1 text-sm text-muted"
    >
      <p role="alert">
        {{ t(errorKey) }}
      </p>
      <UButton
        :label="t('common.retry')"
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="outline"
        size="sm"
        class="mt-2"
        @click="load"
      />
    </div>
    <USkeleton
      v-else-if="inside === undefined"
      class="mt-2 h-64 rounded-lg"
    />
    <template v-else>
      <template v-if="inside && isKnown">
        <p class="mt-1 text-sm text-muted">
          {{ t(`nutrientsInside.lead.${kind}`, { size }) }}
        </p>
        <div class="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
          <div
            v-for="{ key, rows, first, added, traces, unknown } in groups"
            :key="key"
          >
            <h3 class="text-sm font-medium text-default">
              {{ t(`nutrientsInside.groups.${key}`) }}
            </h3>
            <ul
              v-if="rows.length > 0"
              class="mt-2 grid gap-2.5 text-sm"
            >
              <li
                v-for="row in all ? rows : rows.slice(0, first)"
                :key="row.key"
              >
                <div class="flex items-baseline justify-between gap-3">
                  <span class="text-default">{{ t(`nutrients.names.${row.key}`) }}</span>
                  <span class="shrink-0 text-muted tabular-nums">{{ t('nutrientsInside.amount', { value: formatNutrient(row.amount), unit: NUTRIENT_UNITS[row.key] }) }} <span class="ml-1 inline-block min-w-10 text-right text-default">{{ t('nutrientsInside.percent', { n: percent(row.share) }) }}</span></span>
                </div>
                <!-- What it shows is said above it. -->
                <div
                  class="mt-1 h-1 rounded-full"
                  aria-hidden="true"
                  :style="{ background: track }"
                >
                  <div
                    class="h-full rounded-full"
                    :style="{ width: `${Math.min(100, percent(row.share))}%`, background: color }"
                  />
                </div>
              </li>
            </ul>
            <div class="mt-2 grid gap-1 text-sm text-muted">
              <p v-if="added.length > 0">
                {{ t('nutrientsInside.added', { names: names(added) }) }}
              </p>
              <p v-if="traces.length > 0">
                {{ t('nutrientsInside.traces', { names: names(traces) }) }}
              </p>
              <p v-if="unknown.length > 0">
                {{ t('nutrientsInside.unknown', { names: names(unknown) }) }}
              </p>
            </div>
          </div>
        </div>
        <UButton
          v-if="isLong"
          :label="all ? t('common.showLess') : t('common.showAll', { n: total })"
          :aria-expanded="all"
          color="neutral"
          variant="link"
          size="sm"
          class="mt-2 -ml-2.5"
          @click="all = !all"
        />
        <p class="mt-3 text-sm text-muted">
          {{ t(`nutrientsInside.from.${isMade ? 'dish' : inside.from}`) }}
        </p>
      </template>
      <p
        v-else
        class="mt-1 text-sm text-muted"
      >
        {{ t(`nutrientsInside.none.${kind}`) }}
      </p>
      <p
        v-if="leftOut"
        class="mt-2 text-sm text-muted"
      >
        {{ t('nutrientsInside.leftOut', { names: leftOut }) }}
      </p>
      <NutrientsHow
        :dish="isMade"
        class="mt-2"
      />
    </template>
  </section>
</template>
