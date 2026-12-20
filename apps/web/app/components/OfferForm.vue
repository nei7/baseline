<script setup lang="ts">
import type { LocalDate, OfferDraft } from '@baseline/shared'

/**
 * One offer to type in or to put right. `leaflet` is for one that was read from a page: its shop
 * and its days are those of the whole leaflet, unless it has days of its own.
 */
export type OfferFields = OfferDraft & { chain: string }

const props = defineProps<{ initial?: OfferFields, chains?: string[], leaflet?: boolean, loading?: boolean }>()
const emit = defineEmits<{ submit: [offer: OfferFields], cancel: [] }>()

const { t } = useI18n()

const { initial } = props
const amount = initial?.amount && initial.unit ? shownAmount(initial.amount, initial.unit) : null

const state = reactive({
  chain: initial?.chain ?? '',
  name: initial?.name ?? '',
  product: initial?.product ?? '',
  count: amount?.count ?? null,
  unit: amount?.unit ?? ('kg' as AmountUnit),
  price: initial?.priceGr ? initial.priceGr / 100 : null,
  regularPrice: initial?.regularPriceGr ? initial.regularPriceGr / 100 : null,
  condition: initial?.condition ?? '',
  validFrom: initial?.validFrom ?? '',
  validTo: initial?.validTo ?? ''
})

const unitItems = computed(() => AMOUNT_UNITS.map(value => ({ label: t(`offers.units.${value}`), value })))
const problem = ref<string | null>(null)

/** Nothing costs nothing: an empty field and a zero both mean the price is not known. */
const grosze = (price: number | null): number | null => (price ? Math.round(price * 100) : null)

function onSubmit() {
  const name = state.name.trim()
  const offer: OfferFields = {
    chain: state.chain.trim(),
    name,
    product: state.product.trim() || name.slice(0, 80),
    category: initial?.category ?? null,
    ...(state.count ? storedAmount(state.count, state.unit) : { amount: null, unit: null }),
    priceGr: grosze(state.price),
    regularPriceGr: grosze(state.regularPrice),
    condition: state.condition.trim() || null,
    validFrom: (state.validFrom || null) as LocalDate | null,
    validTo: (state.validTo || null) as LocalDate | null
  }
  if (!props.leaflet && offer.chain === '') problem.value = t('offers.form.chainRequired')
  else if (name === '') problem.value = t('offers.form.nameRequired')
  else if (!saysEnough(offer)) problem.value = t('offers.form.priceRequired')
  else if (!props.leaflet && (!offer.validFrom || !offer.validTo)) problem.value = t('offers.form.datesRequired')
  else if (offer.validFrom && offer.validTo && offer.validFrom > offer.validTo) problem.value = t('offers.form.datesOrder')
  else {
    problem.value = null
    emit('submit', offer)
  }
}
</script>

<template>
  <form
    class="grid gap-4"
    novalidate
    @submit.prevent="onSubmit"
  >
    <div v-if="!leaflet">
      <UFormField
        :label="t('offers.form.chain')"
        required
      >
        <UInput
          v-model="state.chain"
          maxlength="60"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
      <div
        v-if="chains && chains.length > 0"
        class="mt-2 flex flex-wrap gap-2"
      >
        <UButton
          v-for="chain in chains"
          :key="chain"
          :label="chain"
          color="neutral"
          variant="outline"
          size="sm"
          @click="state.chain = chain"
        />
      </div>
    </div>

    <UFormField
      :label="t('offers.form.name')"
      required
    >
      <UInput
        v-model="state.name"
        maxlength="160"
        autocomplete="off"
        class="w-full"
      />
    </UFormField>
    <UFormField
      :label="t('offers.form.product')"
      :hint="t('common.optional')"
      :help="t('offers.form.productHelp')"
    >
      <UInput
        v-model="state.product"
        maxlength="80"
        autocomplete="off"
        class="w-full"
      />
    </UFormField>

    <div class="grid grid-cols-2 gap-3">
      <UFormField :label="t('offers.form.price')">
        <NumberField
          v-model="state.price"
          live
          :max="10_000"
          :label="t('offers.form.price')"
        />
      </UFormField>
      <UFormField
        :label="t('offers.form.regularPrice')"
        :hint="t('common.optional')"
      >
        <NumberField
          v-model="state.regularPrice"
          live
          :max="10_000"
          :label="t('offers.form.regularPrice')"
        />
      </UFormField>
      <UFormField :label="t('offers.form.count')">
        <NumberField
          v-model="state.count"
          live
          :max="state.unit === 'g' || state.unit === 'ml' ? 100_000 : 100"
          :label="t('offers.form.count')"
        />
      </UFormField>
      <UFormField :label="t('offers.form.unit')">
        <USelect
          v-model="state.unit"
          :items="unitItems"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      :label="t('offers.form.condition')"
      :hint="t('common.optional')"
    >
      <UInput
        v-model="state.condition"
        :placeholder="t('offers.form.conditionExample')"
        maxlength="120"
        autocomplete="off"
        class="w-full"
      />
    </UFormField>

    <div>
      <div class="grid grid-cols-2 gap-3">
        <UFormField
          :label="t('offers.form.validFrom')"
          :required="!leaflet"
        >
          <UInput
            v-model="state.validFrom"
            type="date"
            class="w-full"
          />
        </UFormField>
        <UFormField
          :label="t('offers.form.validTo')"
          :required="!leaflet"
        >
          <UInput
            v-model="state.validTo"
            type="date"
            class="w-full"
          />
        </UFormField>
      </div>
      <p
        v-if="leaflet"
        class="mt-2 text-sm text-muted"
      >
        {{ t('offers.form.datesOfLeaflet') }}
      </p>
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
        :label="t('common.cancel')"
        color="neutral"
        variant="ghost"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="t('common.save')"
        :loading="loading"
      />
    </div>
  </form>
</template>
