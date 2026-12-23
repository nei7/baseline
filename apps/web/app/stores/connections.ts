import { type Connection, type ConnectionChange, type ConnectionInput, type ConnectionKey, newId } from '@baseline/shared'

/**
 * Other assistants the person connected to the app: what each may read, add and change, and what
 * it did. Nothing of this is kept on the device: a key is shown once, by the server, and the list
 * of what an assistant did is asked for when the person looks at it.
 */
export const useConnectionsStore = defineStore('connections', () => {
  const api = useApi()

  /** In the order they were made. */
  const connections = ref<Connection[]>([])
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)

  async function load(): Promise<void> {
    errorKey.value = null
    try {
      connections.value = (await unwrap(api.GET('/api/v1/connections'))).items
      loaded.value = true
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** Resolves to the key, which nobody can read again. */
  async function add(input: ConnectionInput): Promise<ConnectionKey> {
    const made = await unwrap(api.POST('/api/v1/connections', { body: { id: newId(), ...input } }))
    await load()
    return made
  }

  async function save(id: string, input: ConnectionInput): Promise<void> {
    const saved = await unwrap(api.PUT('/api/v1/connections/{id}', { params: { path: { id } }, body: input }))
    connections.value = connections.value.map(connection => (connection.id === id ? saved : connection))
  }

  /** The key before it stops working at once. */
  async function renewKey(id: string): Promise<ConnectionKey> {
    const made = await unwrap(api.POST('/api/v1/connections/{id}/key', { params: { path: { id } } }))
    await load()
    return made
  }

  async function remove(id: string): Promise<void> {
    await unwrap(api.DELETE('/api/v1/connections/{id}', { params: { path: { id } } }))
    await load()
  }

  /** What a connection added and changed, the latest first. */
  const changesOf = async (id: string): Promise<ConnectionChange[]> =>
    (await unwrap(api.GET('/api/v1/connections/{id}/changes', { params: { path: { id } } }))).items

  /** Puts back what was there before a change. Refused with `conflict` when the thing was changed again since. */
  const restore = async (id: string, changeId: string): Promise<ConnectionChange> =>
    unwrap(api.POST('/api/v1/connections/{id}/changes/{changeId}/restore', { params: { path: { id, changeId } } }))

  function reset() {
    connections.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { connections, loaded, errorKey, load, add, save, renewKey, remove, changesOf, restore, reset }
})
