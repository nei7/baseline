<script setup lang="ts">
import { type Food, type FoodInput, type MealSlot, newId, portionOf } from '@baseline/shared'

/**
 * Adding something to a meal: find a food and say how much, type the numbers in directly, or
 * make a product of one's own from its label.
 */
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{ meal: MealSlot }>()

const { t } = useI18n()
const toast = useToast()
const store = useNutritionStore()
const phone = useMediaQuery('(max-width: 639px)')

type Step = 'search' | 'amount' | 'quick' | 'custom'
const step = ref<Step>('search')
const query = ref('')
const results = ref<Food[]>([])
const offline = ref(false)
const searching = ref(false)
const picked = ref<Food | null>(null)
const grams = ref<number | null>(100)
const saving = ref(false)

let asked = 0
async function runSearch() {
  const mine = ++asked
  searching.value = true
  const found = await store.search(query.value)
  // An answer to an earlier keystroke must not replace a later one.
  if (mine !== asked) return
  results.value = found.items
  offline.value = found.offline
  searching.value = false
}
const searchSoon = useDebounceFn(runSearch, 250)
watch(query, () => void searchSoon())

watch(open, (isOpen) => {
  if (!isOpen) return
  step.value = 'search'
  query.value = ''
  picked.value = null
  quick.name = ''
  quick.kcal = null
  quick.proteinG = null
  quick.fatG = null
  quick.carbsG = null
  quickProblem.value = null
  void runSearch()
})

function pick(food: Food) {
  picked.value = food
  grams.value = food.lastGrams ?? food.servingG ?? 100
  step.value = 'amount'
}

const portion = computed(() => (picked.value && grams.value ? portionOf(picked.value, grams.value) : null))
const nameOf = (food: Food) => food.namePl ?? food.name

async function addPicked() {
  if (!picked.value || !grams.value || grams.value <= 0) return
  await store.logFood(picked.value, grams.value, props.meal)
  open.value = false
}

const quick = reactive<{ name: string, kcal: number | null, proteinG: number | null, fatG: number | null, carbsG: number | null }>({ name: '', kcal: null, proteinG: null, fatG: null, carbsG: null })
const quickProblem = ref<string | null>(null)

async function addQuick() {
  if (quick.kcal === null) {
    quickProblem.value = t('nutrition.quick.kcalRequired')
    return
  }
  quickProblem.value = null
  await store.logQuick({ name: quick.name.trim() || t('nutrition.quick.defaultName'), kcal: quick.kcal, proteinG: quick.proteinG, fatG: quick.fatG, carbsG: quick.carbsG }, props.meal)
  open.value = false
}

async function createFood(input: FoodInput) {
  saving.value = true
  try {
    pick(await store.saveFood(newId(), input))
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

/** What the window is called and what it asks for, step by step. */
const heading = computed(() => {
  if (step.value === 'amount') return { title: t('nutrition.add.amountTitle'), lead: t('nutrition.add.amountLead') }
  if (step.value === 'quick') return { title: t('nutrition.quick.title'), lead: t('nutrition.quick.lead') }
  if (step.value === 'custom') return { title: t('nutrition.custom.title'), lead: t('nutrition.custom.lead') }
  return { title: t(`nutrition.addTo.${props.meal}`), lead: t('nutrition.add.lead') }
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="heading.title"
    :description="heading.lead"
    :fullscreen="phone"
  >
    <template #body>
      <!-- Find a food -->
      <div
        v-if="step === 'search'"
        class="grid gap-3"
      >
        <UInput
          v-model="query"
          icon="i-lucide-search"
          :placeholder="t('nutrition.add.search')"
          :aria-label="t('nutrition.add.search')"
          autocomplete="off"
          class="w-full"
        />
        <p
          v-if="offline"
          class="text-sm text-muted"
        >
          {{ t('nutrition.add.offline') }}
        </p>
        <p
          v-else-if="query.trim().length < 2 && results.length > 0"
          class="text-sm text-muted"
        >
          {{ t('nutrition.add.recent') }}
        </p>

        <ul
          v-if="results.length > 0"
          class="divide-y divide-default"
        >
          <li
            v-for="food in results"
            :key="food.id"
          >
            <button
              type="button"
              class="flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
              @click="pick(food)"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-highlighted">{{ nameOf(food) }}</span>
                <span class="block text-sm text-muted tabular-nums">
                  <template v-if="food.brand">{{ food.brand }} · </template>{{ t('nutrition.add.per100', { kcal: formatDecimal(food.kcal, 0), protein: formatDecimal(food.proteinG, 1) }) }}<template v-if="food.lastGrams"> · {{ t('nutrition.add.lastTime', { grams: formatDecimal(food.lastGrams, 0) }) }}</template>
                </span>
              </span>
              <UBadge
                v-if="food.custom"
                :label="t('nutrition.custom.badge')"
                color="neutral"
                variant="subtle"
              />
              <UBadge
                v-else-if="food.source === 'recipe'"
                :label="t('recipes.badge')"
                color="neutral"
                variant="subtle"
              />
            </button>
          </li>
        </ul>
        <p
          v-else-if="!searching"
          class="py-3 text-sm text-muted"
        >
          {{ query.trim().length < 2 ? t('nutrition.add.empty') : t('nutrition.add.none') }}
        </p>

        <div class="flex flex-wrap gap-2">
          <UButton
            :label="t('nutrition.quick.title')"
            icon="i-lucide-zap"
            color="neutral"
            variant="outline"
            @click="step = 'quick'"
          />
          <UButton
            :label="t('nutrition.custom.title')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="step = 'custom'"
          />
        </div>
      </div>

      <!-- How much of it -->
      <form
        v-else-if="step === 'amount' && picked"
        class="grid gap-4"
        novalidate
        @submit.prevent="addPicked"
      >
        <div>
          <p class="font-medium text-highlighted">
            {{ nameOf(picked) }}
          </p>
          <p class="text-sm text-muted tabular-nums">
            {{ t('nutrition.add.per100', { kcal: formatDecimal(picked.kcal, 0), protein: formatDecimal(picked.proteinG, 1) }) }}
          </p>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <UFormField
            :label="t('nutrition.add.grams')"
            class="w-32"
          >
            <NumberField
              v-model="grams"
              live
              :min="0"
              :max="5000"
              :label="t('nutrition.add.grams')"
            />
          </UFormField>
          <UButton
            v-if="picked.servingG && picked.servingLabel"
            :label="t('nutrition.add.serving', { label: picked.servingLabel, grams: formatDecimal(picked.servingG, 0) })"
            color="neutral"
            variant="outline"
            @click="grams = picked.servingG"
          />
        </div>
        <p
          v-if="portion"
          class="text-default tabular-nums"
        >
          {{ t('nutrition.add.portion', { kcal: formatDecimal(portion.kcal, 0), protein: formatDecimal(portion.proteinG, 1), fat: formatDecimal(portion.fatG, 1), carbs: formatDecimal(portion.carbsG, 1) }) }}
        </p>
        <div class="flex justify-end gap-2">
          <UButton
            :label="t('nutrition.add.back')"
            color="neutral"
            variant="ghost"
            @click="step = 'search'"
          />
          <UButton
            type="submit"
            :label="t('nutrition.add.confirm')"
            :disabled="!grams || grams <= 0"
          />
        </div>
      </form>

      <!-- Numbers typed in directly -->
      <form
        v-else-if="step === 'quick'"
        class="grid gap-4"
        novalidate
        @submit.prevent="addQuick"
      >
        <UFormField
          :label="t('nutrition.quick.name')"
          :hint="t('common.optional')"
        >
          <UInput
            v-model="quick.name"
            :placeholder="t('nutrition.quick.defaultName')"
            maxlength="120"
            class="w-full"
          />
        </UFormField>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <UFormField
            :label="t('nutrition.quick.kcal')"
            required
          >
            <NumberField
              v-model="quick.kcal"
              :max="10000"
              :label="t('nutrition.quick.kcal')"
            />
          </UFormField>
          <UFormField :label="t('nutrition.macros.protein')">
            <NumberField
              v-model="quick.proteinG"
              :max="1000"
              :label="t('nutrition.macros.protein')"
            />
          </UFormField>
          <UFormField :label="t('nutrition.macros.fat')">
            <NumberField
              v-model="quick.fatG"
              :max="1000"
              :label="t('nutrition.macros.fat')"
            />
          </UFormField>
          <UFormField :label="t('nutrition.macros.carbs')">
            <NumberField
              v-model="quick.carbsG"
              :max="1000"
              :label="t('nutrition.macros.carbs')"
            />
          </UFormField>
        </div>
        <UAlert
          v-if="quickProblem"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="quickProblem"
        />
        <div class="flex justify-end gap-2">
          <UButton
            :label="t('nutrition.add.back')"
            color="neutral"
            variant="ghost"
            @click="step = 'search'"
          />
          <UButton
            type="submit"
            :label="t('nutrition.add.confirm')"
          />
        </div>
      </form>

      <!-- A product of one's own -->
      <FoodForm
        v-else-if="step === 'custom'"
        :suggested-name="query.trim()"
        :loading="saving"
        @submit="createFood"
        @cancel="step = 'search'"
      />
    </template>
  </UModal>
</template>
