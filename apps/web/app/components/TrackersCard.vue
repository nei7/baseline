<script setup lang="ts">
import { PHONE_STEPS, SIGNALS, type Signal, type Tracker, type TrackerKey, WHOOP_EXPORT } from '@baseline/shared'

/**
 * What measures the person, and which of them counts for sleep, for steps and for the pulse. An app the
 * phone reads is here by itself; anything else gets a key to send its nights with.
 */
const { t } = useI18n()
const toast = useToast()
const store = useNightsStore()
const momentText = useMomentText()

onMounted(() => void store.load())

/** Its nights are counted; of steps and the pulse it is only said that they are there. */
const measured = ({ nights, measures }: Tracker) => [
  ...(nights > 0 || measures.length === 0 ? [t('trackers.nights', { n: nights }, nights)] : []),
  ...measures.flatMap(signal => (signal === 'sleep' ? [] : [t(`trackers.measures.${signal}`)]))
]
const about = (tracker: Tracker) =>
  [...measured(tracker), tracker.syncedAt ? t('trackers.synced', { when: momentText(tracker.syncedAt) }) : t('trackers.never')].join(' · ')

const address = `${useRequestURL().origin}/api/v1/nights`

/** What a program sends, with only the most common fields. The rest is in the README and in the OpenAPI document. */
const example = JSON.stringify(
  { nights: [{ date: '2026-03-12', startedAt: '2026-03-11T22:41:00+01:00', endedAt: '2026-03-12T06:52:00+01:00', asleepMin: 443, restingHr: 52, hrvMs: 61.5 }] },
  null,
  2
)

// ---- the dialog -------------------------------------------------------------------------------

type Step = { what: 'add' } | { what: 'renew' | 'remove', tracker: Tracker } | { what: 'key', made: TrackerKey }

const open = ref(false)
const step = ref<Step>({ what: 'add' })
const name = ref('')
const busy = ref(false)
const problem = ref<string | null>(null)

function show(next: Step) {
  step.value = next
  problem.value = null
  open.value = true
}

function startAdding() {
  name.value = ''
  show({ what: 'add' })
}

const heading = computed(() => {
  const now = step.value
  if (now.what === 'add') return { title: t('trackers.add.title'), description: t('trackers.add.lead') }
  if (now.what === 'key') return { title: t('trackers.key.title', { name: now.made.tracker.name }), description: t('trackers.key.lead') }
  const { name } = now.tracker
  if (now.what === 'renew') return { title: t('trackers.renew.title', { name }), description: t('trackers.renew.lead') }
  const lead = now.tracker.hasKey ? 'trackers.remove.lead' : now.tracker.id === WHOOP_EXPORT ? 'trackers.remove.leadFile' : 'trackers.remove.leadPhone'
  return { title: t('trackers.remove.title', { name }), description: t(lead) }
})

async function attempt(action: () => Promise<void>) {
  busy.value = true
  problem.value = null
  try {
    await action()
  } catch (error) {
    problem.value = t(problemMessageKey(error))
  } finally {
    busy.value = false
  }
}

const add = () => attempt(async () => show({ what: 'key', made: await store.addTracker(name.value.trim()) }))
const renew = (tracker: Tracker) => attempt(async () => show({ what: 'key', made: await store.renewKey(tracker.id) }))
const remove = (tracker: Tracker) =>
  attempt(async () => {
    await store.removeTracker(tracker.id)
    open.value = false
    toast.add({ title: t('trackers.remove.done'), icon: 'i-lucide-check' })
  })

/** The first in the list, where each tracker is followed by those joined to it. */
const main = computed(() => store.trackers[0])

const changing = ref(false)

async function change(action: () => Promise<void>, done?: string) {
  changing.value = true
  try {
    await action()
    if (done) toast.add({ title: done, icon: 'i-lucide-check' })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    changing.value = false
  }
}

/** Where several trackers measure the same, the person says which of them counts. */
const choices = computed(() =>
  SIGNALS.flatMap((signal) => {
    const items = choicesFor(store.trackers, signal).map(({ id, name }) => ({ label: name, value: id }))
    const chosen = store.trackers.find(({ mainFor }) => mainFor.includes(signal))?.id
    return items.length > 1 ? [{ signal, items, chosen }] : []
  })
)
const choose = (signal: Signal, id: string) => change(() => store.chooseTracker(id, signal))
/** A phone counts steps in a pocket and a strap on a wrist: one is not the other anew. */
const joinable = ({ id, main }: Tracker) => !main && !id.startsWith(PHONE_STEPS)
const join = (tracker: Tracker, to: Tracker) => change(() => store.joinTracker(tracker.id, to.id), t('trackers.joined'))
const part = (tracker: Tracker) => change(() => store.joinTracker(tracker.id, null), t('trackers.parted'))

const { copy, copied } = useClipboard({ legacy: true })
const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement).select()
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('trackers.title')"
  >
    <div class="flex items-start justify-between gap-4">
      <div>
        <h2 class="font-medium text-highlighted">
          {{ t('trackers.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('trackers.lead') }}
        </p>
      </div>
      <UButton
        :label="t('trackers.add.open')"
        icon="i-lucide-plus"
        variant="soft"
        class="shrink-0"
        @click="startAdding"
      />
    </div>

    <UAlert
      v-if="store.errorKey"
      color="error"
      variant="subtle"
      :title="t(store.errorKey)"
      class="mt-4"
    />
    <p
      v-else-if="!store.loaded"
      class="mt-4 text-sm text-muted"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-else-if="store.trackers.length === 0"
      class="mt-4 text-sm text-muted"
    >
      {{ t('trackers.empty') }}
    </p>
    <template v-else>
      <ul class="mt-4">
        <li
          v-for="tracker in store.trackers"
          :key="tracker.id"
          :class="tracker.joinedTo === null ? 'py-3 first:pt-0 last:pb-0' : 'ml-1 border-l-2 border-default pb-3 pl-3 last:pb-0'"
        >
          <div class="flex items-center gap-1">
            <div class="mr-auto min-w-0">
              <p class="truncate text-sm text-default">
                {{ tracker.name }}
              </p>
              <p class="mt-0.5 text-sm text-muted">
                {{ about(tracker) }}
              </p>
            </div>
            <UButton
              v-if="tracker.hasKey"
              icon="i-lucide-key-round"
              color="neutral"
              variant="ghost"
              :aria-label="t('trackers.renew.open', { name: tracker.name })"
              @click="show({ what: 'renew', tracker })"
            />
            <UButton
              icon="i-lucide-trash-2"
              color="neutral"
              variant="ghost"
              :aria-label="t('trackers.remove.open', { name: tracker.name })"
              @click="show({ what: 'remove', tracker })"
            />
          </div>
          <UButton
            v-if="tracker.joinedTo !== null"
            :label="t('trackers.part')"
            :aria-label="t('trackers.partLabel', { name: tracker.name })"
            color="neutral"
            variant="outline"
            size="sm"
            class="mt-2"
            :disabled="changing"
            @click="part(tracker)"
          />
          <div
            v-else-if="main && joinable(tracker)"
            class="mt-2"
          >
            <UButton
              :label="t('trackers.join', { name: main.name })"
              :aria-label="t('trackers.joinLabel', { name: tracker.name, to: main.name })"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="changing"
              @click="join(tracker, main)"
            />
          </div>
        </li>
      </ul>
      <p
        v-if="store.trackers.length > 1"
        class="mt-3 text-sm text-muted"
      >
        {{ t('trackers.joinNote') }}
      </p>
      <div
        v-if="choices.length > 0"
        class="mt-4 border-t border-default pt-4"
      >
        <h3 class="text-sm font-medium text-highlighted">
          {{ t('trackers.main') }}
        </h3>
        <p class="mt-1 text-sm text-muted">
          {{ t('trackers.several') }}
        </p>
        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          <UFormField
            v-for="choice in choices"
            :key="choice.signal"
            :label="t(`trackers.signals.${choice.signal}`)"
          >
            <USelect
              :model-value="choice.chosen"
              :items="choice.items"
              :disabled="changing"
              class="w-full"
              @update:model-value="id => void choose(choice.signal, String(id))"
            />
          </UFormField>
        </div>
      </div>
    </template>

    <WhoopImport class="mt-4 border-t border-default pt-4" />

    <UModal
      v-model:open="open"
      :title="heading.title"
      :description="heading.description"
    >
      <template #body>
        <div
          v-if="step.what === 'key'"
          class="grid grid-cols-1 gap-4"
        >
          <UFormField :label="t('trackers.key.key')">
            <UInput
              :model-value="step.made.key"
              readonly
              class="w-full font-mono"
              @focus="selectAll"
            />
          </UFormField>
          <UFormField
            :label="t('trackers.key.address')"
            :help="t('trackers.key.how')"
          >
            <UInput
              :model-value="address"
              readonly
              class="w-full font-mono"
              @focus="selectAll"
            />
          </UFormField>
          <div>
            <p class="text-sm font-medium text-default">
              {{ t('trackers.key.example') }}
            </p>
            <pre class="mt-1 overflow-x-auto rounded-md bg-elevated p-3 text-xs text-default">{{ example }}</pre>
          </div>
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.close')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
            <UButton
              :label="copied ? t('common.copied') : t('trackers.key.copy')"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copy(step.made.key)"
            />
          </div>
        </div>

        <form
          v-else
          class="grid gap-4"
          @submit.prevent="step.what === 'add' ? add() : step.what === 'renew' ? renew(step.tracker) : remove(step.tracker)"
        >
          <UFormField
            v-if="step.what === 'add'"
            :label="t('trackers.add.name')"
          >
            <UInput
              v-model="name"
              :placeholder="t('trackers.add.placeholder')"
              maxlength="120"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            :title="problem"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
            <UButton
              type="submit"
              :label="t(`trackers.${step.what}.submit`)"
              :color="step.what === 'remove' ? 'error' : 'primary'"
              :loading="busy"
              :disabled="step.what === 'add' && name.trim() === ''"
            />
          </div>
        </form>
      </template>
    </UModal>
  </UCard>
</template>
