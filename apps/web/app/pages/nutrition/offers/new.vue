<script setup lang="ts">
import { type OfferDraft, newId } from '@baseline/shared'
import type { OfferFields } from '~/components/OfferForm.vue'
import type { PageSource } from '~/utils/leaflet-pages'

/**
 * Offers out of a leaflet: the model reads the pages, the person checks what it read, and only
 * then is anything saved.
 */
const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const store = useOffersStore()
const shops = useShopsStore()
const assistant = useAssistantStore()
const { offerText, datesText } = useOfferText()

useHead({ title: () => `${t('offers.leaflet.title')} · ${t('app.name')}` })

onMounted(() => {
  void shops.load()
  void assistant.loadState()
})

const chain = ref(typeof route.query.chain === 'string' ? route.query.chain : '')

// ---- what was read ----------------------------------------------------------------------------

interface Row {
  /** Given once, so a save that is repeated makes no second offer. */
  id: string
  page: number
  draft: OfferDraft
}

const rows = ref<Row[]>([])
const sources = new Map<number, PageSource>()

function take({ number, source }: { number: number, source: PageSource }, drafts: OfferDraft[]) {
  sources.set(number, source)
  rows.value = [...rows.value, ...drafts.map(draft => ({ id: newId(), page: number, draft }))]
}

const pages = computed(() => [...new Set(rows.value.map(row => row.page))].sort((a, b) => a - b).map(number => ({ number, rows: rows.value.filter(row => row.page === number) })))

/** The days of the leaflet: as typed, and until then as most of its offers say. */
const typed = reactive<Dates>({ from: '', to: '' })
const dates = computed<Dates>(() => {
  const read = leafletDates(rows.value.map(row => row.draft))
  return { from: typed.from || read.from, to: typed.to || read.to }
})
const from = computed({ get: () => dates.value.from, set: value => (typed.from = value) })
const to = computed({ get: () => dates.value.to, set: value => (typed.to = value) })

/** Said at an offer only when its days are not those of the whole leaflet. */
function ownDates(draft: OfferDraft): string | null {
  const own = datesOf(draft, dates.value)
  return own && (own.validFrom !== dates.value.from || own.validTo !== dates.value.to) ? datesText(own, true) : null
}

const withoutPrice = computed(() => rows.value.filter(row => !saysEnough(row.draft)))
const drop = (ids: string[]) => (rows.value = rows.value.filter(row => !ids.includes(row.id)))

// ---- putting one right ------------------------------------------------------------------------

const editing = ref<Row | null>(null)
const open = computed({ get: () => editing.value !== null, set: value => (editing.value = value ? editing.value : null) })

function change({ chain: _, ...draft }: OfferFields) {
  rows.value = rows.value.map(row => (row.id === editing.value?.id ? { ...row, draft } : row))
  editing.value = null
}

// ---- the page next to it ----------------------------------------------------------------------

const viewing = ref<{ number: number, url: string | null } | null>(null)
const viewOpen = computed({ get: () => viewing.value !== null, set: value => value || closeView() })

async function view(number: number) {
  viewing.value = { number, url: null }
  const source = sources.get(number)
  if (!source) return
  const url = await pictureAddress(source)
  if (viewing.value?.number === number) viewing.value = { number, url }
  else URL.revokeObjectURL(url)
}

function closeView() {
  if (viewing.value?.url) URL.revokeObjectURL(viewing.value.url)
  viewing.value = null
}
onBeforeUnmount(closeView)

// ---- saving -----------------------------------------------------------------------------------

const saving = ref(false)
const problem = ref<string | null>(null)
let saved = false
// What was missing may have just been filled in.
watch([chain, dates, rows], () => (problem.value = null))

async function save() {
  const entries = rows.value.map(row => ({ id: row.id, draft: row.draft, days: datesOf(row.draft, dates.value) }))
  problem.value = null
  if (chain.value.trim() === '') problem.value = t('offers.form.chainRequired')
  else if (entries.some(entry => entry.days === null)) problem.value = t('offers.leaflet.datesRequired')
  if (problem.value) return
  saving.value = true
  try {
    await store.save(entries.map(({ id, draft, days }) => ({ id, offer: { ...draft, chain: chain.value.trim(), ...days! } })))
    saved = true
    toast.add({ title: t('offers.leaflet.saved', { n: entries.length }, entries.length), icon: 'i-lucide-check' })
    await navigateTo('/nutrition/products', { replace: true })
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  } finally {
    saving.value = false
  }
}

// ---- leaving with something unsaved: reading it cost money ------------------------------------

const unsaved = () => rows.value.length > 0 && !saved
const leavingTo = ref<string | null>(null)
const leaveOpen = computed({ get: () => leavingTo.value !== null, set: value => (leavingTo.value = value ? leavingTo.value : null) })

onBeforeRouteLeave((target) => {
  if (!unsaved()) return true
  leavingTo.value = target.fullPath
  return false
})
useEventListener(window, 'beforeunload', (event) => {
  if (unsaved()) event.preventDefault()
})

async function leave() {
  const target = leavingTo.value
  saved = true
  leavingTo.value = null
  if (target) await navigateTo(target)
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
      :title="t('offers.leaflet.title')"
      :description="t('offers.leaflet.lead')"
    />

    <USkeleton
      v-if="assistant.state === null"
      class="h-40 rounded-lg"
    />
    <div
      v-else-if="!assistant.state.available"
      class="grid justify-items-start gap-3"
    >
      <p class="text-default">
        {{ t('offers.leaflet.noModel') }}
      </p>
      <UButton
        to="/nutrition/products"
        :label="t('offers.byHand')"
        icon="i-lucide-plus"
      />
    </div>
    <div
      v-else
      class="grid gap-8"
    >
      <div>
        <UFormField
          :label="t('offers.form.chain')"
          required
        >
          <UInput
            v-model="chain"
            maxlength="60"
            autocomplete="off"
            class="w-full"
          />
        </UFormField>
        <div
          v-if="shops.chains.length > 0"
          class="mt-2 flex flex-wrap gap-2"
        >
          <UButton
            v-for="name in shops.chains"
            :key="name"
            :label="name"
            color="neutral"
            variant="outline"
            size="sm"
            @click="chain = name"
          />
        </div>
      </div>

      <LeafletReader @read="take" />

      <section
        v-if="rows.length > 0"
        :aria-label="t('offers.leaflet.check')"
        class="grid gap-5"
      >
        <div>
          <h2 class="text-lg font-medium text-highlighted">
            {{ t('offers.leaflet.check') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('offers.leaflet.checkLead') }}
          </p>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <UFormField
            :label="t('offers.form.validFrom')"
            required
          >
            <UInput
              v-model="from"
              type="date"
              class="w-full"
            />
          </UFormField>
          <UFormField
            :label="t('offers.form.validTo')"
            required
          >
            <UInput
              v-model="to"
              type="date"
              class="w-full"
            />
          </UFormField>
        </div>

        <section
          v-for="page in pages"
          :key="page.number"
          :aria-label="t('offers.leaflet.page', { n: page.number })"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-medium text-muted tabular-nums">
              {{ t('offers.leaflet.page', { n: page.number }) }}
            </h3>
            <UButton
              :label="t('offers.leaflet.view')"
              :aria-label="t('offers.leaflet.viewNamed', { n: page.number })"
              icon="i-lucide-eye"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="view(page.number)"
            />
          </div>
          <ul class="divide-y divide-default">
            <li
              v-for="row in page.rows"
              :key="row.id"
              class="flex items-start justify-between gap-3 py-3"
            >
              <div class="min-w-0">
                <p class="text-highlighted">
                  {{ row.draft.name }}
                </p>
                <p class="text-sm text-default tabular-nums">
                  {{ saysEnough(row.draft) ? offerText(row.draft) : t('offers.leaflet.noPrice') }}
                </p>
                <p class="text-sm text-muted tabular-nums">
                  {{ [t('offers.leaflet.knownAs', { product: row.draft.product }), ownDates(row.draft)].filter(Boolean).join(' · ') }}
                </p>
              </div>
              <div class="flex shrink-0">
                <UButton
                  icon="i-lucide-pencil"
                  color="neutral"
                  variant="ghost"
                  :aria-label="t('offers.editNamed', { name: row.draft.name })"
                  @click="editing = row"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  :aria-label="t('offers.leaflet.skipNamed', { name: row.draft.name })"
                  @click="drop([row.id])"
                />
              </div>
            </li>
          </ul>
        </section>

        <UAlert
          v-if="withoutPrice.length > 0"
          color="neutral"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('offers.leaflet.withoutPrice', { n: withoutPrice.length }, withoutPrice.length)"
          :actions="[{ label: t('offers.leaflet.dropThem'), color: 'neutral', variant: 'outline', onClick: () => void drop(withoutPrice.map(row => row.id)) }]"
        />
        <UAlert
          v-if="problem"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="problem"
        />
        <UButton
          :label="t('offers.leaflet.save', { n: rows.length }, rows.length)"
          icon="i-lucide-check"
          :loading="saving"
          :disabled="withoutPrice.length > 0"
          class="justify-self-start"
          @click="save"
        />
      </section>
    </div>

    <UModal
      v-model:open="open"
      :title="t('offers.form.change')"
      :description="t('offers.form.lead')"
    >
      <template #body>
        <OfferForm
          v-if="editing"
          :key="editing.id"
          :initial="{ ...editing.draft, chain }"
          leaflet
          @submit="change"
          @cancel="editing = null"
        />
      </template>
    </UModal>

    <UModal
      v-model:open="viewOpen"
      :title="t('offers.leaflet.page', { n: viewing?.number ?? 0 })"
      :description="t('offers.leaflet.viewLead')"
      fullscreen
    >
      <template #body>
        <img
          v-if="viewing?.url"
          :src="viewing.url"
          :alt="t('offers.leaflet.page', { n: viewing.number })"
          class="mx-auto w-full max-w-3xl"
        >
        <USkeleton
          v-else
          class="h-96 w-full"
        />
      </template>
    </UModal>

    <UModal
      v-model:open="leaveOpen"
      :title="t('offers.leaflet.leaveTitle')"
      :description="t('offers.leaflet.leaveBody')"
    >
      <template #footer>
        <UButton
          :label="t('offers.leaflet.stay')"
          @click="leavingTo = null"
        />
        <UButton
          :label="t('offers.leaflet.leave')"
          color="neutral"
          variant="outline"
          @click="leave"
        />
      </template>
    </UModal>
  </div>
</template>
