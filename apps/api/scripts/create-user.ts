/**
 * Creates an account without an invitation. This is how the first person gets in; everybody after
 * them is invited from inside the app.
 *
 *   pnpm user:create
 *
 * It asks for the name, the address and the password. For scripts, the same three can be given as
 * USER_NAME, USER_EMAIL and USER_PASSWORD.
 */
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { PASSWORD_MIN_LENGTH } from '@baseline/shared'
import { auth } from '../src/auth/auth'
import { signUpWithoutInvite } from '../src/auth/invites'
import { closeDb } from '../src/db/client'
import { runMigrations } from '../src/db/migrate'

let muted = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk)
    done()
  }
})
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY === true })

/** `hidden` keeps the typed characters off the screen. */
async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question)
  muted = hidden
  const answer = await prompt.question('')
  muted = false
  if (hidden) process.stdout.write('\n')
  return answer.trim()
}

try {
  await runMigrations()

  const name = process.env.USER_NAME || (await ask('Name: '))
  const email = process.env.USER_EMAIL || (await ask('E-mail: '))
  const password = process.env.USER_PASSWORD || (await ask(`Password (at least ${PASSWORD_MIN_LENGTH} characters): `, true))

  if (name === '' || !email.includes('@')) throw new Error('A name and an e-mail address are needed.')
  if (password.length < PASSWORD_MIN_LENGTH) throw new Error(`The password must have at least ${PASSWORD_MIN_LENGTH} characters.`)

  const created = await signUpWithoutInvite(() => auth.api.signUpEmail({ body: { name, email, password } }))
  console.log(`Account created for ${created.user.email}. Log in at the address of the app.`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  prompt.close()
  await closeDb()
}
