/**
 * A secret the database keeps in a way that can be read back: the token of a person's WakaTime
 * account, which the server has to send as it was typed. Every other secret here is kept as a
 * hash, because nothing has to read it again.
 *
 * AES-256-GCM, with a key that is not in the database: it is derived from BETTER_AUTH_SECRET. A
 * copy of the database alone opens nothing. When that secret changes, what was sealed cannot be
 * opened any more, and the person pastes their token again.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { config } from '../config'

/** Stands before what is sealed, so that another way of sealing can be told from this one later. */
const VERSION = 'v1'
/** What the key is for: another use of the same secret would get another key. */
const LABEL = 'baseline/coding/token'
const NONCE_BYTES = 12
const TAG_BYTES = 16

export interface Sealing {
  /** A text only `unseal` of the same secret reads. Sealed twice, the same text looks different. */
  seal(text: string): string
  /** What was sealed, or null when this cannot be opened: sealed with another secret, cut, or changed. */
  unseal(sealed: string): string | null
}

/** Seals and opens with the key of one secret. */
export function sealingWith(secret: string): Sealing {
  const key = Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), LABEL, 32))
  return {
    seal(text) {
      // A fresh nonce each time: used twice under one key, it would undo what this way of sealing promises.
      const nonce = randomBytes(NONCE_BYTES)
      const cipher = createCipheriv('aes-256-gcm', key, nonce)
      const hidden = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
      return `${VERSION}.${Buffer.concat([nonce, hidden, cipher.getAuthTag()]).toString('base64url')}`
    },
    unseal(sealed) {
      const [version, packed, ...more] = sealed.split('.')
      if (version !== VERSION || packed === undefined || more.length > 0) return null
      const bytes = Buffer.from(packed, 'base64url')
      if (bytes.length < NONCE_BYTES + TAG_BYTES) return null
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, NONCE_BYTES), { authTagLength: TAG_BYTES })
        decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES))
        return Buffer.concat([decipher.update(bytes.subarray(NONCE_BYTES, bytes.length - TAG_BYTES)), decipher.final()]).toString('utf8')
      } catch {
        return null
      }
    }
  }
}

export const { seal, unseal } = sealingWith(config.authSecret)
