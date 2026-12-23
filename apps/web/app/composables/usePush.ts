import { type HabitReminders, type ReminderSettings, type Reminders, PushSubscriptionSchema } from '@baseline/shared'

/** The key of the server, as the browser wants it: bytes, not text. */
function bytesOf(key: string): Uint8Array<ArrayBuffer> {
  const plain = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(plain.length)
  for (let index = 0; index < plain.length; index++) bytes[index] = plain.charCodeAt(index)
  return bytes
}

/** Whether this browser can show notifications at all. On an iPhone only the installed app can. */
export const pushSupported = (): boolean => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const registration = async () => (pushSupported() ? ((await navigator.serviceWorker.getRegistration()) ?? null) : null)

/**
 * Reminders: the hours are kept on the server, the permission and the address of this browser
 * come from the browser.
 */
export function usePush() {
  const api = useApi()

  const reminders = ref<Reminders | null>(null)
  /** This very browser gets them. */
  const here = ref(false)

  async function look() {
    here.value = (await (await registration())?.pushManager.getSubscription()) != null && Notification.permission === 'granted'
  }

  async function load() {
    reminders.value = await unwrap(api.GET('/api/v1/reminders'))
    await look().catch(() => undefined)
  }

  async function save(settings: ReminderSettings) {
    reminders.value = await unwrap(api.PUT('/api/v1/reminders/settings', { body: settings }))
  }

  /** Asks the browser, then tells the server where to send. false: the person said no. */
  async function switchOn(): Promise<boolean> {
    const key = reminders.value?.publicKey
    if (!key || (await Notification.requestPermission()) !== 'granted') return false
    const worker = await navigator.serviceWorker.ready
    const subscription = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesOf(key) }))
    const body = PushSubscriptionSchema.parse(subscription.toJSON())
    reminders.value = await unwrap(api.PUT('/api/v1/reminders/devices', { body }))
    here.value = true
    return true
  }

  async function switchOff() {
    await forgetThisDevice()
    reminders.value = await unwrap(api.GET('/api/v1/reminders'))
    here.value = false
  }

  async function test(): Promise<number> {
    return (await unwrap(api.POST('/api/v1/reminders/test'))).sent
  }

  async function saveMail(on: boolean) {
    reminders.value = await unwrap(api.PUT('/api/v1/reminders/mail', { body: { on } }))
  }

  async function testMail(): Promise<number> {
    return (await unwrap(api.POST('/api/v1/reminders/mail/test'))).sent
  }

  /** Habits at their own hours, and whether their names are in the notifications. */
  async function saveHabits(habits: HabitReminders) {
    reminders.value = await unwrap(api.PUT('/api/v1/reminders/habits', { body: habits }))
  }

  return { reminders, here, load, save, switchOn, switchOff, test, saveMail, testMail, saveHabits }
}

/** Takes this browser off the list, also when the person logs out: the next one to use it is somebody else. */
export async function forgetThisDevice(): Promise<void> {
  const subscription = await (await registration())?.pushManager.getSubscription()
  if (!subscription) return
  await unwrap(useApi().DELETE('/api/v1/reminders/devices', { params: { query: { endpoint: subscription.endpoint } } }))
  await subscription.unsubscribe()
}
