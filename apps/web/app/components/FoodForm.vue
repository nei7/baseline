<script setup lang="ts">
import type { FoodInput } from '@baseline/shared'

/** A product of one's own, typed in from its label: the values per 100 g, and optionally a serving. */
const props = defineProps<{
  /** What the name starts with, for example what was typed into the search. */
  suggestedName?: string
  /** What is known already, to be compared with the label. Its barcode is passed on. */
  initial?: Partial<FoodInput>
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [food: FoodInput], cancel: [] }>()

const { t } = useI18n()

const { initial } = props
const state = reactive({
  name: initial?.name ?? props.suggestedName ?? '',
  brand: initial?.brand ?? '',
  kcal: initial?.kcal ?? null,
  proteinG: initial?.proteinG ?? null,
  fatG: initial?.fatG ?? null,
  carbsG: initial?.carbsG ?? null,
  sugarsG: initial?.sugarsG ?? null,
  satFatG: initial?.satFatG ?? null,
  fiberG: initial?.fiberG ?? null,
  saltG: initial?.saltG ?? null,
  servingLabel: initial?.servingLabel ?? '',
  servingG: initial?.servingG ?? null
})

const problem = ref<string | null>(null)

function onSubmit() {
  const { kcal, proteinG, fatG, carbsG } = state
  if (state.name.trim() === '') problem.value = t('nutrition.custom.nameRequired')
  else if (kcal === null || proteinG === null || fatG === null || carbsG === null) problem.value = t('nutrition.custom.valuesRequired')
  else if (proteinG + fatG + carbsG > 101) problem.value = t('nutrition.custom.tooMuch')
  else if ((state.servingLabel.trim() === '') !== (state.servingG === null)) problem.value = t('nutrition.custom.servingBoth')
  else {
    problem.value = null
    emit('submit', {
      name: state.name.trim(),
      brand: state.brand.trim() || null,
      kcal,
      proteinG,
      fatG,
      carbsG,
      sugarsG: state.sugarsG,
      satFatG: state.satFatG,
      fiberG: state.fiberG,
      saltG: state.saltG,
      servingLabel: state.servingLabel.trim() || null,
      servingG: state.servingG,
      ...(initial?.barcode ? { barcode: initial.barcode } : {})
    })
  }
}

const required = ['kcal', 'proteinG', 'fatG', 'carbsG'] as const
const optional = ['satFatG', 'sugarsG', 'fiberG', 'saltG'] as const
</script>

<template>
  <form
    class="grid gap-4"
    novalidate
    @submit.prevent="onSubmit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField
        :label="t('nutrition.custom.name')"
        required
      >
        <UInput
          v-model="state.name"
          maxlength="120"
          class="w-full"
        />
      </UFormField>
      <UFormField
        :label="t('nutrition.custom.brand')"
        :hint="t('common.optional')"
      >
        <UInput
          v-model="state.brand"
          maxlength="80"
          class="w-full"
        />
      </UFormField>
    </div>

    <fieldset class="grid gap-3">
      <legend class="text-sm font-medium text-highlighted">
        {{ t('nutrition.custom.per100') }}
      </legend>
      <div class="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <UFormField
          v-for="field in required"
          :key="field"
          :label="t(`nutrition.custom.fields.${field}`)"
          required
        >
          <NumberField
            v-model="state[field]"
            :max="field === 'kcal' ? 900 : 100"
            :label="t(`nutrition.custom.fields.${field}`)"
          />
        </UFormField>
        <UFormField
          v-for="field in optional"
          :key="field"
          :label="t(`nutrition.custom.fields.${field}`)"
        >
          <NumberField
            v-model="state[field]"
            :max="100"
            :label="t(`nutrition.custom.fields.${field}`)"
          />
        </UFormField>
      </div>
    </fieldset>

    <div class="grid grid-cols-[1fr_8rem] gap-3">
      <UFormField
        :label="t('nutrition.custom.servingLabel')"
        :hint="t('common.optional')"
      >
        <UInput
          v-model="state.servingLabel"
          :placeholder="t('nutrition.custom.servingPlaceholder')"
          maxlength="40"
          class="w-full"
        />
      </UFormField>
      <UFormField :label="t('nutrition.custom.servingG')">
        <NumberField
          v-model="state.servingG"
          :min="1"
          :max="5000"
          :label="t('nutrition.custom.servingG')"
        />
      </UFormField>
    </div>

    <UAlert
      v-if="problem"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />

    <div class="flex justify-end gap-2">
      <UButton
        :label="t('nutrition.add.back')"
        color="neutral"
        variant="ghost"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="t('nutrition.custom.save')"
        :loading="loading"
      />
    </div>
  </form>
</template>
