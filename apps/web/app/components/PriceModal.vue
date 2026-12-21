<script setup lang="ts">
import { type OfferUnit, type PriceInput, type ShoppingItem, newId } from '@baseline/shared'

/** What a thing costs, or cost. It goes to the person's prices and helps with the next list. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  item: Pick<ShoppingItem, 'name' | 'foodId' | 'measure'>
  chain: string | null
  /** How it is sold, when that is known. */
  pack?: { amount: number | null, unit: OfferUnit | null, loose: boolean }
  /** The entry in the price book that is put right. null: a new one. */
  entryId?: string | null
}>()

const { t } = useI18n()
const toast = useToast()
const prices = usePricesStore()
const shops = useShopsStore()
const today = useTodayStore()

type Per = 'pack' | 'kg' | 'piece'
const PACK_UNITS = ['g', 'kg', 'ml', 'l', 'piece'] as const

const state = reactive({ price: null as number | null, chain: '', per: 'pack' as Per, count: null as number | null, unit: 'g' as (typeof PACK_UNITS)[number] })
const problem = ref<string | null>(null)
const saving = ref(false)

/** What the form can say already of a thing whose pack is known. */
function soldAs(): { per?: Per, count?: number, unit?: (typeof PACK_UNITS)[number] } {
  const { amount = null, unit = null, loose = false } = props.pack ?? {}
  if (loose) return { per: 'kg' }
  if (amount === null || unit === null) return {}
  return unit === 'piece' && amount === 1 ? { per: 'piece' } : { per: 'pack', ...shownAmount(amount, unit) }
}

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    Object.assign(state, { price: null, chain: props.chain ?? shops.chains[0] ?? '', per: props.item.measure?.unit === 'piece' ? 'piece' : 'pack', count: null, unit: 'g', ...soldAs() })
    problem.value = null
  },
  { immediate: true }
)

const perItems = computed(() => (['pack', 'kg', 'piece'] as const).map(value => ({ label: t(`price.per.${value}`), value })))
const unitItems = computed(() => PACK_UNITS.map(value => ({ label: t(`offers.units.${value}`), value })))
/** The shops of the person, and that of the product, where they may not go. */
const chainItems = computed(() => [...new Set([...shops.chains, ...(props.chain ? [props.chain] : [])])].map(chain => ({ label: chain, value: chain })))

function amountOf(): Pick<PriceInput, 'amount' | 'unit' | 'loose'> {
  if (state.per === 'kg') return { amount: 1000, unit: 'g', loose: true }
  if (state.per === 'piece') return { amount: 1, unit: 'piece', loose: false }
  return state.count ? { ...storedAmount(state.count, state.unit), loose: false } : { amount: null, unit: null, loose: false }
}

async function save() {
  const chain = state.chain.trim()
  if (!state.price) return void (problem.value = t('price.priceRequired'))
  if (chain === '') return void (problem.value = t('price.chainRequired'))
  problem.value = null
  saving.value = true
  try {
    await prices.save(props.entryId ?? newId(), { chain, name: props.item.name, foodId: props.item.foodId, priceGr: Math.round(state.price * 100), ...amountOf(), paidOn: today.currentDate() })
    open.value = false
    toast.add({ title: t('price.saved'), icon: 'i-lucide-check' })
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('price.title', { name: item.name })"
    :description="t('price.lead')"
  >
    <template #body>
      <form
        id="price-form"
        class="grid gap-4"
        novalidate
        @submit.prevent="save"
      >
        <div class="grid grid-cols-2 gap-3">
          <UFormField :label="t('price.price')">
            <NumberField
              v-model="state.price"
              live
              :max="10_000"
              :label="t('price.price')"
            />
          </UFormField>
          <UFormField :label="t('price.chain')">
            <USelect
              v-if="chainItems.length > 0"
              v-model="state.chain"
              :items="chainItems"
              class="w-full"
            />
            <UInput
              v-else
              v-model="state.chain"
              maxlength="60"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
        </div>
        <URadioGroup
          v-model="state.per"
          :legend="t('price.perLabel')"
          :items="perItems"
          orientation="horizontal"
        />
        <div
          v-if="state.per === 'pack'"
          class="grid grid-cols-2 gap-3"
        >
          <UFormField
            :label="t('price.packSize')"
            :hint="t('common.optional')"
          >
            <NumberField
              v-model="state.count"
              live
              :max="state.unit === 'g' || state.unit === 'ml' ? 100_000 : 100"
              :label="t('price.packSize')"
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
        <UAlert
          v-if="problem"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="problem"
        />
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          :label="t('common.cancel')"
          color="neutral"
          variant="outline"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="price-form"
          :label="t('price.save')"
          :loading="saving"
        />
      </div>
    </template>
  </UModal>
</template>
