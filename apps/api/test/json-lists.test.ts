/** A long file of JSON, read object by object as its pieces come. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { eachInLists } from '../src/products/json-lists'
import type { Ask } from '../src/products/tiles'

/** A file that comes in pieces of so many bytes. */
const inPiecesOf = (size: number, file: string): Ask =>
  Object.assign(() => Promise.reject(new Error('it is asked for in pieces')), {
    inPieces: (_: string, take: (piece: Buffer) => void) => {
      const bytes = Buffer.from(file)
      for (let at = 0; at < bytes.length; at += size) take(bytes.subarray(at, at + size))
      return Promise.resolve()
    }
  })
async function read(file: string, size = 7): Promise<[string, unknown][]> {
  const found: [string, unknown][] = []
  await eachInLists(inPiecesOf(size, file), 'https://sklep.example/wszystko.json', (list, one) => found.push([list, one]))
  return found
}

const SHELVES = [{ id: '1', name: { pl: 'Nabiał' }, in: [{ id: '2' }] }, { id: '2', name: { pl: 'Sery, żółte i białe' }, in: [] }]
const PRODUCTS = [
  { id: '10', name: 'Ser „Gouda” {plastry} [150 g]', says: 'on powiedział: "ser}" i \\ wyszedł', price: 5.99 },
  { id: '11', name: 'Zażółć gęślą jaźń', shelves: [{ id: '1' }, { id: '2' }], says: '\\"{[' },
  { id: '12', name: '🧀', says: '' }
]
const FILE = { madeOn: '2026-12-25 {', about: { shelves: [{ id: 'not one of a list of the file' }] }, shelves: SHELVES, count: 3, numbers: [1, 2, [3]], products: PRODUCTS, none: [] }
const ALL = [...SHELVES.map((one) => ['shelves', one]), ...PRODUCTS.map((one) => ['products', one])]

describe('a long file of JSON', () => {
  // By one byte every letter of several of them is cut in two.
  it.each([1, 2, 3, 7, 64, 100_000])('is read object by object in pieces of %s bytes', async (size) => {
    expect(await read(JSON.stringify(FILE), size)).toEqual(ALL)
  })

  it('may be written over several lines, with its letters as numbers', async () => {
    const spaced = JSON.stringify(FILE, null, 2).replace(/[^\x20-\x7e\n]/g, (letter) => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`)
    expect(await read(spaced)).toEqual(ALL)
  })

  it('has been read in vain where it breaks off', async () => {
    const file = JSON.stringify(FILE)
    await expect(read(file.slice(0, -1))).rejects.toThrow('the file of sklep.example breaks off')
    await expect(read(file.slice(0, file.indexOf('jaźń')))).rejects.toThrow('breaks off')
    expect(await read('')).toEqual([])
  })
})
