<script setup lang="ts">
import type { Connection, ConnectionChange } from '@baseline/shared'

/**
 * What one assistant added and changed, the latest first. A change can be put back for as long as
 * the thing is the way that change left it: the server says which, and says no when it no longer is.
 */
const props = defineProps<{ connection: Connection }>()

const { t, te } = useI18n()
const toast = useToast()
const store = useConnectionsStore()
const momentText = useMomentText()

const changes = ref<ConnectionChange[] | null>(null)
const errorKey = ref<string | null>(null)
const restoring = ref<string | null>(null)

async function load() {
  errorKey.value = null
  try {
    changes.value = await store.changesOf(props.connection.id)
  } catch (error) {
    if (changes.value === null) errorKey.value = problemMessageKey(error)
  }
}

onMounted(load)

/** A tool this version of the app has no words for is named by what it did. */
const did = ({ tool, kind }: ConnectionChange) => (te(`connections.did.${tool}`) ? t(`connections.did.${tool}`) : t(`connections.kinds.${kind}`))

/** A check-in, or a journal entry without a title, has no name: the record keeps none of their words. Then what was done is the name. */
const named = (change: ConnectionChange) => change.label || did(change)
const about = (change: ConnectionChange) => [...(change.label ? [did(change)] : []), momentText(change.createdAt)].join(' · ')

async function restore(change: ConnectionChange) {
  restoring.value = change.id
  try {
    await store.restore(props.connection.id, change.id)
    toast.add({ title: t('connections.changes.restored'), icon: 'i-lucide-check' })
  } catch (error) {
    const late = error instanceof ApiProblem && error.code === 'conflict'
    toast.add({ title: late ? t('connections.changes.late') : t(problemMessageKey(error)), color: late ? 'neutral' : 'error' })
  } finally {
    restoring.value = null
  }
  await load()
}
</script>

<template>
  <div>
    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      :title="t(errorKey)"
    />
    <p
      v-else-if="changes === null"
      class="text-sm text-muted"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-else-if="changes.length === 0"
      class="text-sm text-muted"
    >
      {{ t('connections.changes.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="change in changes"
        :key="change.id"
        class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="mr-auto min-w-0">
          <p class="text-sm text-default">
            {{ named(change) }}
          </p>
          <p class="mt-0.5 text-sm text-muted">
            {{ about(change) }}
          </p>
          <p
            v-if="change.restoredAt"
            class="mt-0.5 text-sm text-muted"
          >
            {{ t('connections.changes.restoredAt', { when: momentText(change.restoredAt) }) }}
          </p>
          <p
            v-else-if="change.kind === 'edit' && !change.canRestore"
            class="mt-0.5 text-sm text-muted"
          >
            {{ t('connections.changes.changedLater') }}
          </p>
        </div>
        <UButton
          v-if="change.canRestore"
          :label="t('connections.changes.restore')"
          :aria-label="t('connections.changes.restoreLabel', { name: named(change) })"
          icon="i-lucide-undo-2"
          color="neutral"
          variant="outline"
          size="sm"
          class="shrink-0"
          :loading="restoring === change.id"
          :disabled="restoring !== null"
          @click="restore(change)"
        />
      </li>
    </ul>
    <p
      v-if="changes && changes.length > 0"
      class="mt-4 text-sm text-muted"
    >
      {{ t('connections.changes.note') }}
    </p>
  </div>
</template>
