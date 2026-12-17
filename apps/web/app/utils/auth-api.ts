/**
 * Logging in and out. These routes belong to Better Auth, not to the OpenAPI contract, so they
 * are called directly. Three small requests are not worth shipping its client library.
 */

/** Why a call failed, as a key under `auth` or `errors` in the translations. */
export class AuthError extends Error {
  constructor(readonly messageKey: string, readonly code: string) {
    super(code)
    this.name = 'AuthError'
  }
}

const MESSAGE_KEYS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'auth.login.invalid',
  INVITE_REQUIRED: 'auth.register.inviteRefused',
  USER_ALREADY_EXISTS: 'auth.register.emailTaken',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'auth.register.emailTaken',
  INVALID_PASSWORD: 'account.wrongPassword',
  PASSWORD_TOO_SHORT: 'auth.register.passwordTooShort',
  INVALID_EMAIL: 'errors.validation_error'
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<void> {
  let response: Response
  try {
    response = await fetch(`/api/auth${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    })
  } catch {
    throw new AuthError('errors.network', 'network')
  }
  if (response.ok) return
  const code = await response.json().then(
    (payload: { code?: unknown }) => (typeof payload.code === 'string' ? payload.code : ''),
    () => ''
  )
  if (response.status === 429) throw new AuthError('errors.rate_limited', code || 'rate_limited')
  throw new AuthError(MESSAGE_KEYS[code] ?? 'errors.unknown', code || String(response.status))
}

export const authApi = {
  signIn: (email: string, password: string) => post('/sign-in/email', { email, password, rememberMe: true }),
  signUp: (input: { name: string, email: string, password: string }, inviteToken: string) => post('/sign-up/email', input, { 'X-Invite-Token': inviteToken }),
  /** Every other device has to log in again. */
  changePassword: (currentPassword: string, newPassword: string) => post('/change-password', { currentPassword, newPassword, revokeOtherSessions: true }),
  signOut: () => post('/sign-out', {})
}
