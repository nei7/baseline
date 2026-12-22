<script setup lang="ts">
import { FIRST_PRICE_DAY, type OfferUnit, type PriceInput, type ShoppingItem, isLocalDate, newId } from '@baseline/shared'
import type { PaidEntry } from '~/utils/products'

/** What a thing costs, or cost on some day. It goes to the person's prices and helps with the next list. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  item: Pick<ShoppingItem, 'name' | 'foodId' | 'measure'>
  chain: string | null
  /** For the price of one product of the chain, which has none in another: what it is in plain words, or null when its name says it. */
  product?: string | null
  /** How it is sold, when that is known. */
  pack?: { amount: number | null, unit: OfferUnit | null, loose: boolean }
  /** The entry in the price book that is put right. null: a new one. */
  entry?: PaidEntry | null
}>()

const { t } = useI18n()
const toast = useToast()
const prices = usePricesStore()
const shops = useShopsStore()
const today = useTodayStore()

type Per = 'pack' | 'kg' | 'piece'
const PACK_UNITS = ['g', 'kg', 'ml', 'l', 'piece'] as const

const state = reactive({ price: null as number | null, chain: '', per: 'pack' as Per, count: null as number | null, unit: 'g' as (typeof PACK_UNITS)[number], day: '' })
const problem = ref<string | null>(null)
const saving = ref(false)

/** What the form can say already of a thing whose pack is known. */
function soldAs(): { per?: Per, count?: number, unit?: (typeof PACK_UNITS)[number] } {
  const { amount = null, unit = null, loose = false } = props.entry ?? props.pack ?? {}
  if (loose) return { per: 'kg' }
  if (amount === null || unit === null) return {}
  return unit === 'piece' && amount === 1 ? { per: 'piece' } : { per: 'pack', ...shownAmount(amount, unit) }
}

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    Object.assign(state, {
      price: props.entry ? props.entry.priceGr / 100 : null,
      chain: props.chain ?? shops.chains[0] ?? '',
      per: props.item.measure?.unit === 'piece' ? 'piece' : 'pack',
      count: null,
      unit: 'g',
      day: props.entry?.seenOn ?? today.currentDate(),
      ...soldAs()
    })
    problem.value = null
  },
  { immediate: true }
)

const perItems = computed(() => (['pack', 'kg', 'piece'] as const).map(value => ({ label: t(`price.per.${value}`), value })))
const unitItems = computed(() => PACK_UNITS.map(value => ({ label: t(`offers.units.${value}`), value })))
/** The shops of the person, or that of the product, where they may not go. */
const chainItems = computed(() => (props.product !== undefined && props.chain ? [props.chain] : shops.chains).map(chain => ({ label: chain, value: chain })))

function amountOf(): Pick<PriceInput, 'amount' | 'unit' | 'loose'> {
  if (state.per === 'kg') return { amount: 1000, unit: 'g', loose: true }
  if (state.per === 'piece') return { amount: 1, unit: 'piece', loose: false }
  return state.count ? { ...storedAmount(state.count, state.unit), loose: false } : { amount: null, unit: null, loose: false }
}

async function finish(work: Promise<unknown>, done: string) {
  problem.value = null
  saving.value = true
  try {
    await work
    open.value = false
    toast.add({ title: done, icon: 'i-lucide-check' })
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  } finally {
    saving.value = false
  }
}

async function save() {
  const chain = state.chain.trim()
  if (!state.price) return void (problem.value = t('price.priceRequired'))
  if (chain === '') return void (problem.value = t('price.chainRequired'))
  if (!isLocalDate(state.day) || state.day > today.currentDate()) return void (problem.value = t('price.dayRequired'))
  if (state.day < FIRST_PRICE_DAY) return void (problem.value = t('price.dayTooOld'))
  await finish(prices.save(props.entry?.id ?? newId(), { chain, name: props.item.name, ...(props.product ? { product: props.product } : {}), foodId: props.item.foodId, priceGr: Math.round(state.price * 100), ...amountOf(), paidOn: state.day }), t('price.saved'))
}
const remove = (id: string) => finish(prices.remove(id), t('price.removed'))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('price.title', { name: item.name })"
    :description="t('price.lead')"
    :ui="{ header: 'pe-14' }"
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
          class="grid grid-cols-1 gap-3 sm:grid-cols-2"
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
        <UFormField :label="t('price.day')">
          <UInput
            v-model="state.day"
            type="date"
            :min="FIRST_PRICE_DAY"
            :max="today.currentDate()"
            class="w-full"
          />
        </UFormField>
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
          v-if="entry"
          :label="t('price.remove')"
          color="neutral"
          variant="ghost"
          class="mr-auto"
          :disabled="saving"
          @click="remove(entry.id)"
        />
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
