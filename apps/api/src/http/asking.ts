/**
 * How the server asks the sites of others for pages and photographs: the chains, the makers of food and those who
 * deliver. Only over https, only the hosts named by whoever asks, also when a page or a redirect points elsewhere, and
 * one thing at a time of each host with a second before it, whoever asks: the weekly look at a shop and
 * somebody who wants to see a photograph stand in one line. What a site refuses is not asked for in another way.
 */
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { getCACertificates } from 'node:tls'
import { gunzipSync } from 'node:zlib'
import { small } from '../leaflets/picture'

/** What a page needs to be told, where an address alone is not enough. */
export interface Question {
  /** Sent with POST. */
  body?: string
  headers?: Record<string, string>
}

interface Connection {
  fetch: (url: string, init: { method?: string, body?: string, headers: Record<string, string>, signal: AbortSignal, certificate?: string }) => Promise<Response>
  /** Between two questions, so that a shop's server is not hurried. */
  pauseMs: number
}

/** Like `fetch` without following redirects, for sites with longer headers than the 16 kB it puts up with: the policy of Lidl alone has 21. */
const patient: Connection['fetch'] = (url, { method = 'GET', body, headers, signal, certificate }) =>
  new Promise((resolve, reject) => {
    // Next to those this computer trusts, one of which it still has to lead to.
    const ca = certificate === undefined ? undefined : [...getCACertificates('default'), certificate]
    request(url, { method, headers, signal, ca, maxHeaderSize: 65_536 }, (answer) => {
      const { statusCode = 500, headers: { location } } = answer
      const empty = statusCode === 204 || statusCode === 304
      if (empty) answer.resume()
      resolve(new Response(empty ? null : (Readable.toWeb(answer) as ReadableStream<Uint8Array>), { status: statusCode, headers: location ? { location } : {} }))
    })
      .on('error', reject)
      .end(body)
  })
const real: Connection = { fetch: patient, pauseMs: 1000 }
let connection = real

/** Tests answer in place of the sites. */
export function replaceSites(stand: Connection | null): void {
  connection = stand ?? real
}

/** What the shops, the makers of food and Lisek are told of who asks. The name of this app is nobody else's business. */
const WHO_ASKS = 'grocery-list/1.0'

const PATIENCE_MS = 20_000
const MOST_REDIRECTS = 3
const LARGEST_PAGE = 8_000_000
/** Unpacked. */
const LARGEST_MAP = 32_000_000
/** Made lighter before it goes to the model, when it has to be. */
export const LARGEST_PICTURE = 16_000_000
/** A whole shop in one file. */
const LARGEST_FEED = 200_000_000
const FEED_PATIENCE_MS = 10 * 60_000

export class Refused extends Error {
  constructor(host: string, readonly status: number) {
    super(`${host} answered ${status}`)
  }
}

/** A page that is not there any more is an empty one. */
export function unlessGone(error: unknown): string {
  if (error instanceof Refused && (error.status === 404 || error.status === 410)) return ''
  throw error
}

/** The last question to each host, answered or not. */
const lines = new Map<string, Promise<unknown>>()
function inLine<Answer>(host: string, work: () => Promise<Answer>): Promise<Answer> {
  const mine = (lines.get(host) ?? Promise.resolve()).then(work)
  const done = mine.catch(() => undefined).finally(() => {
    if (lines.get(host) === done) lines.delete(host)
  })
  lines.set(host, done)
  return mine
}

interface Asked extends Question {
  hosts: readonly string[]
  largest: number
  /** How many times longer than usual to wait before each, where a site asks for that. */
  pace?: number | undefined
  patienceMs?: number
  /** One the site leaves out, between its own and one that is trusted anyway. */
  certificate?: string | undefined
}

/** The pieces of an answer, handed on as they come. */
async function askFor(address: string, { hosts, largest, pace = 1, patienceMs = PATIENCE_MS, body, headers, certificate }: Asked, take: (piece: Buffer) => Promise<void> | void): Promise<void> {
  let url = new URL(address)
  for (let redirects = 0; redirects <= MOST_REDIRECTS; redirects++) {
    if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) throw new Error(`${url.hostname} is not a host of this chain`)
    const next = await inLine(url.hostname, async () => {
      if (connection.pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, connection.pauseMs * pace))
      const response = await connection.fetch(url.href, { ...(body !== undefined && { method: 'POST', body }), headers: { 'User-Agent': WHO_ASKS, ...headers }, signal: AbortSignal.timeout(patienceMs), certificate })
      const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
      if (location) {
        await response.body?.cancel()
        return location
      }
      if (!response.ok || !response.body) {
        await response.body?.cancel()
        throw new Refused(url.hostname, response.status)
      }
      let size = 0
      for await (const piece of response.body) {
        size += piece.length
        if (size > largest) throw new Error(`${url.hostname} sent more than ${largest} bytes`)
        await take(Buffer.from(piece.buffer, piece.byteOffset, piece.length))
      }
      return null
    })
    if (next === null) return
    url = new URL(next, url)
    // Some pages of Dino send to http:// for a slash at the end, and that sends back: it is asked under https:// at once.
    if (url.protocol === 'http:') url.protocol = 'https:'
  }
  throw new Error(`${url.hostname} redirects too many times`)
}

export async function ask(address: string, asked: Asked): Promise<Buffer> {
  const pieces: Buffer[] = []
  await askFor(address, asked, (piece) => void pieces.push(piece))
  return Buffer.concat(pieces)
}

export type Get = (url: string, question?: Question) => Promise<string>

const unpacked = (answer: Buffer): Buffer => (answer[0] === 0x1f && answer[1] === 0x8b ? gunzipSync(answer, { maxOutputLength: LARGEST_MAP }) : answer)

/**
 * Pages of these hosts as text, one after another.
 * @param pace how many times longer than usual to wait before each, where a site asks for that.
 * @param certificate one the site should send along with its own and does not.
 */
export const asked = (hosts: readonly string[], pace?: number, certificate?: string): Get => async (url, question) => {
  // A page of 400 kB comes in a tenth of that.
  const answer = await ask(url, { ...question, headers: { 'Accept-Encoding': 'gzip', ...question?.headers }, hosts, largest: LARGEST_PAGE, pace, certificate })
  // The maps of some sites are packed files, which may be packed once more on the way.
  return unpacked(unpacked(answer)).toString('utf8')
}

/** A file too long to be held as a whole, as the feed of a shop may be, handed on piece by piece. */
export const askedInPieces = (hosts: readonly string[]) => (url: string, take: (piece: Buffer) => void): Promise<void> => askFor(url, { hosts, largest: LARGEST_FEED, patienceMs: FEED_PATIENCE_MS }, take)

// ---- photographs --------------------------------------------------------------------------------

export function typeOfPicture(picture: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (picture[0] === 0xff && picture[1] === 0xd8) return 'image/jpeg'
  if (picture.toString('latin1', 1, 4) === 'PNG') return 'image/png'
  return picture.toString('latin1', 0, 4) === 'RIFF' && picture.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null
}

/** The photograph of one product, as the small WebP that is kept. null when it is not there, or is no photograph: that is an answer as well, and says nothing of the next one. */
export async function photographAt(url: string, hosts: readonly string[]): Promise<Buffer | null> {
  const picture = await ask(url, { hosts, largest: LARGEST_PICTURE }).catch((error: unknown) => Buffer.from(unlessGone(error)))
  return typeOfPicture(picture) === null ? null : small(picture)
}
