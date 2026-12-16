/** Ids of catalogue rows: the same key always gives the same id, so loading a catalogue again changes none. */
import { createHash } from 'node:crypto'

/** The namespace of catalogue ids. Changing it would change every id. */
const NAMESPACE = '6f0c1e9a-5b7d-4c2e-9a41-3d8e2b7f1c50'

/**
 * An id that follows from other things: the same name always gives the same id, so a request
 * sent twice makes the same row. For rows the server makes on its own, such as the next round of
 * a repeating task.
 */
export const derivedId = (name: string): string => catalogId(name)

/** UUID version 5 (RFC 9562): the SHA-1 of the namespace and a name such as `usda_sr:1123`. */
export function catalogId(name: string): string {
  const namespace = Buffer.from(NAMESPACE.replaceAll('-', ''), 'hex')
  const bytes = createHash('sha1').update(namespace).update(name, 'utf8').digest().subarray(0, 16)
  bytes[6] = (bytes[6]! & 0x0f) | 0x50
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
