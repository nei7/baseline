import type { Me, Profile } from '@baseline/shared'

/** The last known answer of /api/v1/me, so the app can open without a connection. */
const STORAGE_KEY = 'baseline:me'

function readStored(): Me | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Me) : null
  } catch {
    return null
  }
}

function writeStored(me: Me | null) {
  try {
    if (me) localStorage.setItem(STORAGE_KEY, JSON.stringify(me))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Private mode or a full disk: the app works without the copy, it just cannot open offline.
  }
}

/** Who is logged in. `me` is null for nobody. */
export const useSessionStore = defineStore('session', () => {
  const me = ref<Me | null>(null)
  const loaded = ref(false)
  /** True when `me` comes from the stored copy because the server could not be reached. */
  const stale = ref(false)
  let loading: Promise<void> | null = null

  function set(next: Me | null) {
    me.value = next
    loaded.value = true
    stale.value = false
    writeStored(next)
  }

  async function fetchMe() {
    try {
      set(await unwrap(useApi().GET('/api/v1/me')))
    } catch (error) {
      if (error instanceof ApiProblem && error.status === 401) return set(null)
      const stored = error instanceof ApiProblem && error.code === 'network' ? readStored() : null
      if (!stored) throw error
      me.value = stored
      loaded.value = true
      stale.value = true
    }
  }

  /** Asks the server who is logged in, once; later calls reuse the answer unless `force` is set. */
  function load(force = false): Promise<void> {
    if (loaded.value && !force) return Promise.resolve()
    loading ??= fetchMe().finally(() => {
      loading = null
    })
    return loading
  }

  async function signIn(email: string, password: string) {
    await authApi.signIn(email, password)
    await load(true)
  }

  async function signUp(input: { name: string, email: string, password: string }, inviteToken: string) {
    await authApi.signUp(input, inviteToken)
    await load(true)
  }

  /** Nobody is logged in any more, and the server knows it already. */
  function forget() {
    set(null)
  }

  async function signOut() {
    await authApi.signOut()
    set(null)
  }

  async function saveProfile(profile: Profile) {
    set(await unwrap(useApi().PUT('/api/v1/me/profile', { body: profile })))
  }

  return { me, loaded, stale, load, signIn, signUp, signOut, forget, saveProfile }
})
