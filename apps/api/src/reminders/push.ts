/** Sending notifications through the push services of the browsers, or not at all without keys. */
import { REMINDER_TEXTS, type ReminderText, TEST_TEXT, type ReminderKind } from '@baseline/shared'
import { WebPushError, sendNotification } from 'web-push'
import { config } from '../config'

export interface Device {
  endpoint: string
  p256dh: string
  auth: string
}

/** sent; gone: the browser no longer takes them and the device can be forgotten; failed: worth another try some day. */
export type Outcome = 'sent' | 'gone' | 'failed'
export type Sender = (device: Device, payload: string) => Promise<Outcome>

const { publicKey, privateKey } = config.push
/** Half an hour: a reminder that arrives later than that is about another time of the day. */
const TTL_SECONDS = 1800

const overTheWire: Sender = async ({ endpoint, p256dh, auth }, payload) => {
  try {
    await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
      TTL: TTL_SECONDS,
      timeout: 10_000,
      vapidDetails: { subject: config.push.subject, publicKey: publicKey!, privateKey: privateKey! }
    })
    return 'sent'
  } catch (error) {
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return 'gone'
    console.error(`[push] a notification was not sent: ${error instanceof WebPushError ? `${error.statusCode}` : String(error)}`)
    return 'failed'
  }
}

let sender: Sender | null = publicKey && privateKey ? overTheWire : null

/** Tests take the notifications in place of a push service. */
export function replaceSender(stand: Sender | null): void {
  sender = stand
}

export const canSend = (): boolean => sender !== null

/** The key browsers subscribe with; null when this server sends nothing. */
export const pushKey = (): string | null => (sender ? (publicKey ?? 'c3RhbmQtaW4') : null)

/** What the service worker of the app shows. Encrypted on the way; only the browser can read it. */
const payloadOf = ({ title, body, url }: ReminderText, tag: string): string => JSON.stringify({ title: title.pl, body: body.pl, url, tag })

export async function push(device: Device, kind: ReminderKind | 'test'): Promise<Outcome> {
  if (!sender) return 'failed'
  return sender(device, payloadOf(kind === 'test' ? TEST_TEXT : REMINDER_TEXTS[kind], kind))
}

/**
 * The push services of the browsers people use. The address of a device comes from the browser
 * but is sent by whoever is logged in; without this list the server could be made to call any
 * address, inside its own network too.
 */
const SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/]

export function isPushService(endpoint: string): boolean {
  const url = URL.parse(endpoint)
  return url !== null && url.protocol === 'https:' && url.port === '' && SERVICES.some((service) => service.test(url.hostname))
}
