import { crc32, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { isZip, textsInZip } from '../../app/utils/zip'

/** An archive as programs write it. `extra` is what some add before a file and leave out of the list at the end. */
function zip(files: Record<string, string>, { stored = false, extra = 0, comment = '' } = {}): Uint8Array {
  const before: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const whole = Buffer.from(text)
    const packed = stored ? whole : deflateRawSync(whole)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034B50, 0)
    head.writeUInt16LE(stored ? 0 : 8, 8)
    head.writeUInt16LE(Buffer.byteLength(name), 26)
    head.writeUInt16LE(extra, 28)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014B50, 0)
    entry.writeUInt16LE(stored ? 0 : 8, 10)
    entry.writeUInt32LE(crc32(whole), 16)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(whole.length, 24)
    entry.writeUInt16LE(Buffer.byteLength(name), 28)
    entry.writeUInt32LE(at, 42)
    const file = [head, Buffer.from(name), Buffer.alloc(extra), packed]
    before.push(...file)
    list.push(entry, Buffer.from(name))
    at += Buffer.concat(file).length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(Buffer.concat(list).length, 12)
  end.writeUInt32LE(at, 16)
  end.writeUInt16LE(Buffer.byteLength(comment), 20)
  return new Uint8Array(Buffer.concat([...before, ...list, end, Buffer.from(comment)]))
}

const FILES = { 'sleeps.csv': 'a,b\n1,ż\n'.repeat(500), 'notes.txt': 'nothing', 'folder/WORKOUTS.CSV': 'c\n', 'empty.csv': '' }
const TABLES = [FILES['sleeps.csv'], 'c\n', '']

describe('a zip archive', () => {
  it('gives the text of the files asked for', async () => {
    expect(await textsInZip(zip(FILES), '.csv')).toEqual(TABLES)
    expect(await textsInZip(zip(FILES, { stored: true, extra: 28, comment: 'from a program that says more' }), '.csv')).toEqual(TABLES)
    expect(await textsInZip(zip({}), '.csv')).toEqual([])
  })

  it('is read from any place in a longer buffer', async () => {
    const archive = zip(FILES)
    const within = new Uint8Array(archive.length + 16)
    within.set(archive, 8)
    expect(await textsInZip(within.subarray(8, 8 + archive.length), '.csv')).toEqual(TABLES)
  })

  it('is told from anything else by its first letters', () => {
    expect(isZip(zip(FILES))).toBe(true)
    expect([new Uint8Array(), new TextEncoder().encode('Cycle start time,')].filter(isZip)).toEqual([])
  })

  it('is refused when something is missing from it', async () => {
    const archive = zip(FILES)
    await expect(textsInZip(archive.subarray(0, archive.length - 40), '.csv')).rejects.toThrow('not a zip archive')
    await expect(textsInZip(archive.subarray(60), '.csv')).rejects.toThrow()
    const packed = zip({ 'a.csv': 'text' })
    // The way of packing, in the list at the end: 12 is bzip2.
    packed[packed.length - 22 - 46 - 5 + 10] = 12
    await expect(textsInZip(packed, '.csv')).rejects.toThrow('packed in an unknown way: 12')
  })
})
