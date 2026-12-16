import { describe, expect, it } from 'vitest'
import { idTimestamp, isId, newId } from '../src/ids'

const zeros = (bytes: Uint8Array<ArrayBuffer>) => bytes.fill(0)
const ones = (bytes: Uint8Array<ArrayBuffer>) => bytes.fill(0xff)

describe('newId', () => {
  it('produces a version 7 UUID with the RFC variant', () => {
    expect(newId(0, zeros)).toBe('00000000-0000-7000-8000-000000000000')
    expect(newId(0, ones)).toBe('00000000-0000-7fff-bfff-ffffffffffff')
  })

  it('puts the timestamp in the first 48 bits, big-endian', () => {
    // 2026-12-16T12:00:00.000Z
    const at = Date.UTC(2026, 11, 16, 12)
    const id = newId(at, zeros)
    expect(id.slice(0, 13)).toBe(`${at.toString(16).padStart(12, '0').slice(0, 8)}-${at.toString(16).padStart(12, '0').slice(8)}`)
    expect(idTimestamp(id)).toBe(at)
  })

  it('sorts by creation time as a plain string', () => {
    const earlier = newId(1_800_000_000_000)
    const later = newId(1_800_000_000_001)
    expect(earlier < later).toBe(true)
  })

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => newId()))
    expect(ids.size).toBe(2000)
  })
})

describe('isId', () => {
  it('accepts what newId makes and rejects everything else', () => {
    expect(isId(newId())).toBe(true)
    expect(isId('00000000-0000-7000-8000-000000000000')).toBe(true)
    expect(isId('00000000-0000-0000-0000-000000000000')).toBe(false)
    expect(isId('00000000-0000-7000-8000-00000000000')).toBe(false)
    expect(isId('00000000-0000-7000-8000-00000000000G')).toBe(false)
    expect(isId(42)).toBe(false)
    expect(isId(null)).toBe(false)
  })
})
