/**
 * Sets a new password for an account and logs it out everywhere. There is no "forgot password"
 * mail in the app, so this, run by whoever keeps the server, is the way back in.
 *
 *   pnpm user:password
 */
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { PASSWORD_MIN_LENGTH } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { auth } from '../src/auth/auth'
import { closeDb, db } from '../src/db/client'
import { users } from '../src/db/schema'

let muted = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk)
    done()
  }
})
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY === true })

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question)
  muted = hidden
  const answer = await prompt.question('')
  muted = false
  if (hidden) process.stdout.write('\n')
  return answer.trim()
}

try {
  const email = (process.env.USER_EMAIL || (await ask('E-mail: '))).toLowerCase()
  const [user] = await db.select().from(users).where(eq(users.email, email))
  if (!user) throw new Error('There is no account with this address.')
  const password = process.env.USER_PASSWORD || (await ask(`New password (at least ${PASSWORD_MIN_LENGTH} characters): `, true))
  if (password.length < PASSWORD_MIN_LENGTH) throw new Error(`The password must have at least ${PASSWORD_MIN_LENGTH} characters.`)

  const context = await auth.$context
  await context.internalAdapter.updatePassword(user.id, await context.password.hash(password))
  await context.internalAdapter.deleteUserSessions(user.id)
  console.log(`The password of ${user.email} is changed. Every device has to log in again.`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  prompt.close()
  await closeDb()
}
