<script setup lang="ts">
import { type Food, type MealSlot, portionOf } from '@baseline/shared'

/**
 * Adding something to a meal: find a food, or a thing from the shops and the leaflets, and say how
 * much, type the numbers in directly, or make a product of one's own from its label.
 */
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{ meal: MealSlot }>()

const { t } = useI18n()
const store = useNutritionStore()
const { checkText } = useCardFood()
const phone = useMediaQuery('(max-width: 639px)')

type Step = 'search' | 'amount' | 'quick'
const step = ref<Step>('search')
/** The thing from a shop, or one of the person's own, being made from its label. */
const making = ref<ShelfCard | 'own' | null>(null)
const picked = ref<Food | null>(null)
const grams = ref<number | null>(100)

watch(open, (isOpen) => {
  if (!isOpen) return
  step.value = 'search'
  making.value = null
  picked.value = null
  quick.name = ''
  quick.kcal = null
  quick.proteinG = null
  quick.fatG = null
  quick.carbsG = null
  quickProblem.value = null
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

/** What the window is called and what it asks for, step by step. */
const heading = computed(() => {
  if (step.value === 'amount') return { title: t('nutrition.add.amountTitle'), lead: t('nutrition.add.amountLead') }
  if (step.value === 'quick') return { title: t('nutrition.quick.title'), lead: t('nutrition.quick.lead') }
  if (making.value) return { title: t('nutrition.custom.title'), lead: making.value === 'own' ? t('nutrition.custom.lead') : checkText(making.value) }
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
      <!-- Kept while the amount is asked for: going back finds what was typed. -->
      <FoodPicker
        v-show="step === 'search'"
        v-model:making="making"
        @pick="pick"
      >
        <template #actions>
          <UButton
            :label="t('nutrition.quick.title')"
            icon="i-lucide-zap"
            color="neutral"
            variant="outline"
            @click="step = 'quick'"
          />
        </template>
      </FoodPicker>

      <!-- How much of it -->
      <form
        v-if="step === 'amount' && picked"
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
        <FoodInside
          :key="picked.id"
          :food="picked"
          :grams="grams"
          class="border-t border-default pt-4"
        />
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
    </template>
  </UModal>
</template>
