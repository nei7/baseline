<script setup lang="ts">
import { type Connection, type ConnectionInput, type ConnectionKey, DEFAULT_CONNECTION_ALLOW } from '@baseline/shared'

/**
 * Other assistants the person connects to the app over MCP, such as Claude. Each gets a key, shown
 * once, and switches of its own: what it may read, whether it may add, and whether it may change.
 * What it did is listed here, with a way back for every change.
 */
const { t } = useI18n()
const toast = useToast()
const store = useConnectionsStore()
const momentText = useMomentText()

onMounted(() => void store.load())

const does = ({ mayWrite, mayEdit }: Connection) => t(`connections.does.${mayWrite ? (mayEdit ? 'both' : 'write') : mayEdit ? 'edit' : 'read'}`)
const about = (connection: Connection) =>
  [does(connection), connection.usedAt ? t('connections.used', { when: momentText(connection.usedAt) }) : t('connections.never')].join(' · ')

const address = `${useRequestURL().origin}/api/mcp`
/** For Claude Code, ready to paste. Other assistants take the address and the key in their own settings. */
const command = (key: string) => `claude mcp add --transport http baseline ${address} --header "Authorization: Bearer ${key}"`

// ---- the dialog -------------------------------------------------------------------------------

type Step = { what: 'add' } | { what: 'settings' | 'changes' | 'renew' | 'remove', connection: Connection } | { what: 'key', made: ConnectionKey }

const open = ref(false)
const step = ref<Step>({ what: 'add' })
/** Goes up with every opening, so a form never begins with what was typed into the one before. */
const turn = ref(0)
const busy = ref(false)
const problem = ref<string | null>(null)

function show(next: Step) {
  step.value = next
  problem.value = null
  turn.value += 1
  open.value = true
}

/** Nothing is read or done until the person says so: only what the app's own assistant reads by default is switched on to begin with. */
const fresh: ConnectionInput = { name: '', allow: DEFAULT_CONNECTION_ALLOW, mayWrite: false, mayEdit: false }
const settingsOf = ({ name, allow, mayWrite, mayEdit }: Connection): ConnectionInput => ({ name, allow, mayWrite, mayEdit })

const heading = computed(() => {
  const now = step.value
  if (now.what === 'add') return { title: t('connections.add.title'), description: t('connections.add.lead') }
  if (now.what === 'key') return { title: t('connections.key.title', { name: now.made.connection.name }), description: t('connections.key.lead') }
  const { name } = now.connection
  if (now.what === 'settings') return { title: t('connections.settings.title', { name }), description: t('connections.settings.lead') }
  if (now.what === 'changes') return { title: t('connections.changes.title', { name }), description: t('connections.changes.lead') }
  if (now.what === 'renew') return { title: t('connections.renew.title', { name }), description: t('connections.renew.lead') }
  return { title: t('connections.remove.title', { name }), description: t('connections.remove.lead') }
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

const add = (settings: ConnectionInput) => attempt(async () => show({ what: 'key', made: await store.add(settings) }))
const save = (connection: Connection, settings: ConnectionInput) =>
  attempt(async () => {
    await store.save(connection.id, settings)
    open.value = false
    toast.add({ title: t('connections.settings.done'), icon: 'i-lucide-check' })
  })
const renew = (connection: Connection) => attempt(async () => show({ what: 'key', made: await store.renewKey(connection.id) }))
const remove = (connection: Connection) =>
  attempt(async () => {
    await store.remove(connection.id)
    open.value = false
    toast.add({ title: t('connections.remove.done'), icon: 'i-lucide-check' })
  })

const { copy: copyKey, copied: keyCopied } = useClipboard({ legacy: true })
const { copy: copyCommand, copied: commandCopied } = useClipboard({ legacy: true })
const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement).select()
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('connections.title')"
  >
    <div class="flex items-start justify-between gap-4">
      <div>
        <h2 class="font-medium text-highlighted">
          {{ t('connections.title') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('connections.lead') }}
        </p>
      </div>
      <UButton
        :label="t('connections.add.open')"
        icon="i-lucide-plus"
        variant="soft"
        class="shrink-0"
        @click="show({ what: 'add' })"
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
      v-else-if="store.connections.length === 0"
      class="mt-4 text-sm text-muted"
    >
      {{ t('connections.empty') }}
    </p>
    <ul
      v-else
      class="mt-4 divide-y divide-default"
    >
      <li
        v-for="connection in store.connections"
        :key="connection.id"
        class="flex flex-wrap items-center gap-1 py-3 first:pt-0 last:pb-0"
      >
        <div class="mr-auto min-w-0">
          <p class="truncate text-sm text-default">
            {{ connection.name }}
          </p>
          <p class="mt-0.5 text-sm text-muted">
            {{ about(connection) }}
          </p>
        </div>
        <UButton
          icon="i-lucide-history"
          color="neutral"
          variant="ghost"
          :aria-label="t('connections.changes.open', { name: connection.name })"
          @click="show({ what: 'changes', connection })"
        />
        <UButton
          icon="i-lucide-sliders-horizontal"
          color="neutral"
          variant="ghost"
          :aria-label="t('connections.settings.open', { name: connection.name })"
          @click="show({ what: 'settings', connection })"
        />
        <UButton
          icon="i-lucide-key-round"
          color="neutral"
          variant="ghost"
          :aria-label="t('connections.renew.open', { name: connection.name })"
          @click="show({ what: 'renew', connection })"
        />
        <UButton
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          :aria-label="t('connections.remove.open', { name: connection.name })"
          @click="show({ what: 'remove', connection })"
        />
      </li>
    </ul>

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
          <UFormField :label="t('connections.key.key')">
            <UInput
              :model-value="step.made.key"
              readonly
              class="w-full font-mono"
              @focus="selectAll"
            />
          </UFormField>
          <UFormField
            :label="t('connections.key.address')"
            :help="t('connections.key.reach')"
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
              {{ t('connections.key.code') }}
            </p>
            <pre class="mt-1 overflow-x-auto rounded-md bg-elevated p-3 text-xs text-default">{{ command(step.made.key) }}</pre>
            <UButton
              :label="commandCopied ? t('common.copied') : t('connections.key.copyCommand')"
              :icon="commandCopied ? 'i-lucide-check' : 'i-lucide-copy'"
              color="neutral"
              variant="outline"
              size="sm"
              class="mt-2"
              @click="copyCommand(command(step.made.key))"
            />
          </div>
          <div class="grid gap-1 text-sm text-default">
            <p class="font-medium">
              {{ t('connections.key.web') }}
            </p>
            <p class="text-muted">
              {{ t('connections.key.webHow') }}
            </p>
            <p class="text-muted">
              {{ t('connections.key.webKey') }}
            </p>
          </div>
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.close')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
            <UButton
              :label="keyCopied ? t('common.copied') : t('connections.key.copy')"
              :icon="keyCopied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyKey(step.made.key)"
            />
          </div>
        </div>

        <ConnectionForm
          v-else-if="step.what === 'add'"
          :key="`add-${turn}`"
          :settings="fresh"
          :submit-label="t('connections.add.submit')"
          :loading="busy"
          :problem="problem"
          @submit="add"
          @cancel="open = false"
        />

        <ConnectionForm
          v-else-if="step.what === 'settings'"
          :key="`settings-${turn}`"
          :settings="settingsOf(step.connection)"
          :submit-label="t('common.save')"
          :loading="busy"
          :problem="problem"
          @submit="save(step.connection, $event)"
          @cancel="open = false"
        />

        <div v-else-if="step.what === 'changes'">
          <ConnectionChanges
            :key="`changes-${turn}`"
            :connection="step.connection"
          />
          <div class="mt-4 flex justify-end">
            <UButton
              :label="t('common.close')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
          </div>
        </div>

        <form
          v-else
          class="grid gap-4"
          @submit.prevent="step.what === 'renew' ? renew(step.connection) : remove(step.connection)"
        >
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
              :label="t(`connections.${step.what}.submit`)"
              :color="step.what === 'remove' ? 'error' : 'primary'"
              :loading="busy"
            />
          </div>
        </form>
      </template>
    </UModal>
  </UCard>
</template>
