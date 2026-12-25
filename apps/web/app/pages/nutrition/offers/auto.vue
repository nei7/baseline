<script setup lang="ts">
import { LEAFLET_CHAINS, type LeafletChain, type LoadedLeaflet } from '@baseline/shared'

/** Leaflets the server loads by itself: whose, how often, what it may cost, and what came of it. */
const { t, d, n } = useI18n()
const toast = useToast()
const store = useOffersStore()
const shops = useShopsStore()
const { datesText } = useOfferText()

useHead({ title: () => `${t('offers.auto.title')} · ${t('app.name')}` })

const errorKey = ref<string | null>(null)
/** The form waits for the settings: the store may know them from before, and until they are put in, the switch says "off". */
const isReady = ref(false)
const state = computed(() => store.leaflets)

// ---- what is chosen ---------------------------------------------------------------------------

const EVERY = [1, 2, 3, 7]
const on = ref(false)
const everyDays = ref(2)
const chains = ref<LeafletChain[]>([])
const saving = ref(false)
const chainsMissing = ref(false)

const often = computed(() => [...new Set([...EVERY, everyDays.value])].sort((a, b) => a - b).map(days => ({ value: days, label: t('offers.auto.every', { n: days }, days) })))

async function load() {
  errorKey.value = null
  try {
    await Promise.all([store.loadLeaflets(), shops.load()])
    const { settings } = state.value!
    on.value = settings.on
    everyDays.value = settings.everyDays
    // The first time, the shops the person goes to are ticked already.
    chains.value = settings.chains.length > 0 ? [...settings.chains] : LEAFLET_CHAINS.filter(chain => shops.chains.includes(chain))
    isReady.value = true
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}

const tick = (chain: LeafletChain, ticked: boolean) => {
  chains.value = LEAFLET_CHAINS.filter(other => (other === chain ? ticked : chains.value.includes(other)))
  chainsMissing.value = false
}

async function save() {
  chainsMissing.value = on.value && chains.value.length === 0
  if (chainsMissing.value) return
  saving.value = true
  try {
    await store.saveLeaflets({ on: on.value, everyDays: everyDays.value, chains: chains.value })
    toast.add({ title: t('offers.auto.saved'), icon: 'i-lucide-check' })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

// ---- what came of it --------------------------------------------------------------------------

/** The next round should have begun by now, or is about to. */
const soon = computed(() => !state.value?.working && state.value?.nextAt != null && Date.parse(state.value.nextAt) <= now.value)
const now = ref(Date.now())

const LOOK_AGAIN_MS = 5000
const timer = setInterval(() => {
  now.value = Date.now()
  if ((state.value?.working || soon.value) && !document.hidden) void store.loadLeaflets().catch(() => undefined)
}, LOOK_AGAIN_MS)
onMounted(load)
onBeforeUnmount(() => clearInterval(timer))

const at = (moment: string) => d(new Date(moment), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
const when = computed(() => {
  if (!state.value) return ''
  if (state.value.working) return t('offers.auto.working')
  if (soon.value) return t('offers.auto.soon')
  const { lastAt, nextAt } = state.value
  return [lastAt && t('offers.auto.last', { at: at(lastAt) }), nextAt && t('offers.auto.next', { at: at(nextAt) })].filter(Boolean).join(' ')
})
const usd = (value: number) => n(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function found(leaflet: LoadedLeaflet): string {
  return [
    t('offers.auto.offers', { n: leaflet.offers }, leaflet.offers),
    t('offers.auto.pages', { done: leaflet.pagesDone, all: leaflet.pages }),
    leaflet.pagesFailed > 0 && t('offers.auto.failed', { n: leaflet.pagesFailed }, leaflet.pagesFailed)
  ]
    .filter(Boolean)
    .join(' · ')
}
</script>

<template>
  <div>
    <UButton
      to="/nutrition/products"
      :label="t('products.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('offers.auto.title')"
      :description="t('offers.auto.lead')"
    />

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <USkeleton
      v-else-if="!state || !isReady"
      class="h-40 rounded-lg"
    />
    <p
      v-else-if="!state.available"
      class="text-sm text-muted"
    >
      {{ t('offers.auto.noModel') }}
    </p>
    <div
      v-else
      class="grid gap-8"
    >
      <form
        class="grid gap-5"
        @submit.prevent="save"
      >
        <USwitch
          v-model="on"
          :label="t('offers.auto.switch')"
        />
        <fieldset>
          <legend class="mb-3 font-medium text-highlighted">
            {{ t('offers.auto.chains') }}
          </legend>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <UCheckbox
              v-for="chain in LEAFLET_CHAINS"
              :key="chain"
              :model-value="chains.includes(chain)"
              :label="chain"
              @update:model-value="tick(chain, $event === true)"
            />
          </div>
          <p
            v-if="chainsMissing"
            class="mt-2 text-sm text-default"
            role="alert"
          >
            {{ t('offers.auto.chainsRequired') }}
          </p>
        </fieldset>
        <UFormField
          :label="t('offers.auto.often')"
          name="often"
        >
          <USelect
            v-model="everyDays"
            :items="often"
            class="w-48"
          />
        </UFormField>

        <div class="grid gap-2 rounded-lg bg-elevated p-4 text-sm text-default">
          <p>{{ t('offers.auto.where') }}</p>
          <p>{{ t('offers.auto.unchecked') }}</p>
          <p class="text-muted tabular-nums">
            {{ t('offers.auto.cost', { limit: usd(state.limitUsd) }) }}
            {{ t('offers.auto.spent', { spent: usd(state.spentUsd), limit: usd(state.limitUsd) }) }}
          </p>
        </div>

        <UButton
          type="submit"
          :label="t('offers.auto.save')"
          :loading="saving"
          class="justify-self-start"
        />
      </form>

      <section
        v-if="state.settings.on || state.items.length > 0"
        :aria-label="t('offers.auto.state')"
        class="grid gap-3"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('offers.auto.state') }}
        </h2>
        <p
          class="text-sm text-muted tabular-nums"
          role="status"
        >
          {{ when }}
        </p>
        <UAlert
          v-if="state.problem"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="state.problem === 'budget' ? t('offers.auto.budget') : t('offers.auto.model')"
        />
        <UAlert
          v-if="state.unreachable.length > 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('offers.auto.unreachable', { chains: state.unreachable.join(', ') })"
        />
        <ul
          v-if="state.items.length > 0"
          class="divide-y divide-default"
        >
          <li
            v-for="leaflet in state.items"
            :key="leaflet.id"
            class="py-3"
          >
            <a
              :href="leaflet.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-highlighted underline decoration-1 underline-offset-2"
            >{{ leaflet.chain }}: {{ leaflet.title }}</a>
            <p class="text-sm text-muted tabular-nums">
              {{ found(leaflet) }}<template v-if="leaflet.validFrom && leaflet.validTo">
                · {{ datesText({ validFrom: leaflet.validFrom, validTo: leaflet.validTo }, true) }}
              </template>
            </p>
          </li>
        </ul>
        <p
          v-else-if="!state.working && !soon"
          class="text-sm text-muted"
        >
          {{ t('offers.auto.none') }}
        </p>
      </section>
    </div>
  </div>
</template>
