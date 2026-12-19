/** Sending reminders by e-mail through the mailbox of whoever runs this server, or not at all without one. */
import { MAIL_FOOTER, REMINDER_TEXTS, type ReminderKind, TEST_TEXT } from '@baseline/shared'
import { createTransport } from 'nodemailer'
import { config } from '../config'

export interface Letter {
  to: string
  subject: string
  text: string
}
/** Resolves when the mail server took the letter; rejects when it did not. */
export type Mailer = (letter: Letter) => Promise<void>

const { host, port, user, password, from } = config.mail

function overSmtp(): Mailer {
  const transport = createTransport({
    host: host!,
    port,
    // 465 is encrypted from the first byte; on any other port nothing is said before STARTTLS.
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: user!, pass: password! },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000
  })
  return async (letter) => {
    await transport.sendMail({ from: { name: 'Baseline', address: from! }, ...letter })
  }
}

let mailer: Mailer | null = host && user && password && from ? overSmtp() : null

/** Tests take the letters in place of a mail server. */
export function replaceMailer(stand: Mailer | null): void {
  mailer = stand
}

export const canMail = (): boolean => mailer !== null

/** The same words as in a notification: a mailbox is read over a shoulder too, and by its provider. */
export async function mail(to: string, kind: ReminderKind | 'test'): Promise<boolean> {
  if (!mailer) return false
  const { title, body, url } = kind === 'test' ? TEST_TEXT : REMINDER_TEXTS[kind]
  const text = `${body.pl}\n\n${config.publicUrl}${url}\n\n--\n${MAIL_FOOTER.pl} ${config.publicUrl}/settings\n`
  try {
    await mailer({ to, subject: `${title.pl} · Baseline`, text })
    return true
  } catch (error) {
    // Only the code: the message of a mail server often repeats the address.
    const { code, responseCode } = error as { code?: string, responseCode?: number }
    console.error(`[mail] a reminder was not sent: ${code ?? 'unknown'} ${responseCode ?? ''}`)
    return false
  }
}
