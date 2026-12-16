/**
 * Identifiers. Every row a user creates gets its id on the client, before the request is sent,
 * so that a request repeated after a lost connection writes the same row instead of a second one.
 *
 * UUIDv7 (RFC 9562): the first 48 bits are the Unix time in milliseconds, so ids sort by creation
 * time and index well in PostgreSQL.
 */

const HEX = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'))

type Bytes = Uint8Array<ArrayBuffer>

/** A new UUIDv7. `now` and `random` are parameters only so that tests can fix them. */
export function newId(now: number = Date.now(), random: (bytes: Bytes) => Bytes = fillRandom): string {
  const bytes = random(new Uint8Array(16))

  // 48-bit big-endian timestamp. Bitwise operators work on 32 bits, so the high part is divided out.
  const high = Math.floor(now / 0x1_0000_0000)
  const low = now >>> 0
  bytes[0] = (high >>> 8) & 0xff
  bytes[1] = high & 0xff
  bytes[2] = (low >>> 24) & 0xff
  bytes[3] = (low >>> 16) & 0xff
  bytes[4] = (low >>> 8) & 0xff
  bytes[5] = low & 0xff

  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70 // version 7
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80 // RFC variant

  const hex = Array.from(bytes, (byte) => HEX[byte]).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function fillRandom(bytes: Bytes): Bytes {
  return globalThis.crypto.getRandomValues(bytes)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function isId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

/** The creation time encoded in a UUIDv7, in milliseconds since the Unix epoch. */
export function idTimestamp(id: string): number {
  return Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16)
}
