/**
 * Reads a zip archive in the browser. Only as much of the format as the copies of data other apps
 * give people take: files packed the usual way, up to 4 GB, without a password.
 */

const LIST_ENDS = 0x06054B50
const LISTED = 0x02014B50
const STORED = 0
const DEFLATED = 8

export const isZip = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4B

/** The text of each file whose name ends with `ending`. Throws when the archive is damaged, or packed in another way. */
export async function textsInZip(bytes: Uint8Array, ending: string): Promise<string[]> {
  const fields = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const short = (at: number) => fields.getUint16(at, true)
  const long = (at: number) => fields.getUint32(at, true)

  // The list of files is at the end, and after it there may only be a comment.
  let end = bytes.length - 22
  while (end >= 0 && long(end) !== LIST_ENDS) end--
  if (end < 0) throw new Error('not a zip archive')

  const texts: string[] = []
  let at = long(end + 16)
  for (let left = short(end + 10); left > 0; left--) {
    if (long(at) !== LISTED) throw new Error('the list of files is damaged')
    const [method, size, nameLength] = [short(at + 10), long(at + 20), short(at + 28)]
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))
    if (name.toLowerCase().endsWith(ending)) {
      // The file itself has its name before it once more, and how long the extras are is said only there.
      const file = long(at + 42)
      const start = file + 30 + short(file + 26) + short(file + 28)
      texts.push(await unpacked(bytes.subarray(start, start + size), method))
    }
    at += 46 + nameLength + short(at + 30) + short(at + 32)
  }
  return texts
}

async function unpacked(packed: Uint8Array, method: number): Promise<string> {
  if (method === STORED) return new TextDecoder().decode(packed)
  if (method !== DEFLATED) throw new Error(`packed in an unknown way: ${method}`)
  return new Response(new Blob([packed.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
}
