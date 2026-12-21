import { type NearbyQuery, type NearbyShop, type NearbyShops, type Place, type Shop, newId } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const ITEMS_KEY = 'shops:items'

/**
 * The shops a person goes to. The list stays on the device; finding and changing needs the server,
 * which is the only one that learns where the person looks, and keeps none of it.
 */
export const useShopsStore = defineStore('shops', () => {
  const session = useSessionStore()
  const api = useApi()

  const items = ref<Shop[]>([])
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)

  /** What offers are kept under, each name once. */
  const chains = computed(() => [...new Set(items.value.map(shop => shop.chain))].sort((a, b) => a.localeCompare(b, 'pl')))

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function take(shops: Shop[]) {
    items.value = shops
    loaded.value = true
    const local = db()
    if (local) await writeCached(local, ITEMS_KEY, shops)
  }

  async function load() {
    errorKey.value = null
    const local = db()
    if (!loaded.value && local) {
      const stored = await readCached<Shop[]>(local, ITEMS_KEY)
      if (stored && !loaded.value) {
        items.value = stored
        loaded.value = true
      }
    }
    try {
      await take((await unwrap(api.GET('/api/v1/shops'))).items)
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  async function add({ sourceId }: NearbyShop) {
    const shop = await unwrap(api.PUT('/api/v1/shops/{id}', { params: { path: { id: newId() } }, body: { sourceId } }))
    await take([...items.value.filter(other => other.id !== shop.id), shop])
  }

  async function remove(id: string) {
    await unwrap(api.DELETE('/api/v1/shops/{id}', { params: { path: { id } } }))
    await take(items.value.filter(shop => shop.id !== id))
  }

  // ---- finding them -------------------------------------------------------------------------

  const places = async (query: string): Promise<Place[]> => (await unwrap(api.POST('/api/v1/shops/places', { body: { query } }))).places
  const nearby = (query: NearbyQuery): Promise<NearbyShops> => unwrap(api.POST('/api/v1/shops/nearby', { body: query }))

  function reset() {
    items.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { items, chains, loaded, errorKey, load, add, remove, places, nearby, reset }
})
