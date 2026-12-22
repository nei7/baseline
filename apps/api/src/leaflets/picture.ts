/**
 * Pictures of pages: made small enough for the model to say where on them something is, and cut to
 * the place it named, so that a person sees what an offer looks like.
 */
import type { PageImage } from '../offers/leaflet'

/** In pixels of the page as the model got it, from its top left corner. */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Loaded with the first page, as most servers never need it. One picture at a time is fast enough, and spares the memory of a small server. */
export async function open(picture: Buffer) {
  const { default: sharp } = await import('sharp')
  sharp.cache(false)
  sharp.concurrency(1)
  return sharp(picture, { limitInputPixels: 50_000_000 })
}

/** What the models from 4.7 on see without making it smaller. They name places in the pixels of what they see. */
const LONGEST_EDGE = 2576
const MOST_TILES = 4784
const tiles = (pixels: number) => Math.ceil(pixels / 28)
const fits = (width: number, height: number) => tiles(Math.max(width, height)) * 28 <= LONGEST_EDGE && tiles(width) * tiles(height) <= MOST_TILES

/** In base64 it stays under the 5 MB a picture may have in the Claude API. */
export const HEAVIEST = 3_700_000

/**
 * The page as it is or, when the model would make it smaller itself, made smaller here: then both
 * sides count the same pixels. A page that is too heavy for the API, as the PNG pages of Biedronka
 * can be, is sent as a JPEG of the same size.
 */
export async function fitted(picture: Buffer, type: PageImage['type']): Promise<Required<PageImage>> {
  const { width, height } = await (await open(picture)).metadata()
  if (fits(width, height)) {
    if (picture.length <= HEAVIEST) return { type, data: picture.toString('base64'), size: { width, height } }
    const lighter = await (await open(picture)).jpeg({ quality: 88 }).toBuffer()
    return { type: 'image/jpeg', data: lighter.toString('base64'), size: { width, height } }
  }
  let scale = Math.min(LONGEST_EDGE / Math.max(width, height), Math.sqrt((MOST_TILES * 28 * 28) / (width * height)))
  while (!fits(Math.round(width * scale), Math.round(height * scale))) scale *= 0.99
  const { data, info } = await (await open(picture)).resize(Math.round(width * scale), Math.round(height * scale)).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true })
  return { type: 'image/jpeg', data: data.toString('base64'), size: { width: info.width, height: info.height } }
}

/** A place smaller than this on a side, on the page, was misread: nothing could be told from it. */
const SMALLEST = 40
/**
 * The model names a place smaller than the product, or a little beside it: of 5 pictures of Dino
 * looked at on 2026-12-21, all 5 cut the product off, though it saw the page in the pixels they
 * were cut from. So the picture takes a quarter of the longer side of the place more on every
 * side, and at least this share of the width of the page. More of the offers next to it is the
 * price of that.
 */
const AROUND = 0.25
const LEAST_AROUND = 0.025
/** The frames a picture is shown in are near to square: a narrower or flatter one is made wider or taller than this, within the page. */
const MOST_SLANT = 4 / 3
const LONGEST_SIDE = 480

/** From `from` to `to`, made at least `least` long, as evenly on both sides as the page lets: what does not fit on one side goes to the other. */
function stretched(from: number, to: number, least: number, most: number): [number, number] {
  const more = Math.max(0, least - (to - from)) / 2
  const [start, end] = [from - more, to + more]
  const shift = start < 0 ? -start : end > most ? most - end : 0
  return [Math.max(0, start + shift), Math.min(most, end + shift)]
}

/** The place cut out of the page with some room around it, as a small WebP. null when there is no such place on it. */
export async function cut({ data, size: { width, height } }: Required<PageImage>, box: Box): Promise<Buffer | null> {
  const on = { left: Math.max(box.left, 0), top: Math.max(box.top, 0), right: Math.min(box.right, width), bottom: Math.min(box.bottom, height) }
  if (!(on.right - on.left >= SMALLEST && on.bottom - on.top >= SMALLEST)) return null
  // The room that would be off the page is lost.
  const room = Math.max(width * LEAST_AROUND, Math.max(on.right - on.left, on.bottom - on.top) * AROUND)
  let [left, top, right, bottom] = [Math.max(0, on.left - room), Math.max(0, on.top - room), Math.min(width, on.right + room), Math.min(height, on.bottom + room)]
  ;[left, right] = stretched(left, right, (bottom - top) / MOST_SLANT, width)
  ;[top, bottom] = stretched(top, bottom, (right - left) / MOST_SLANT, height)
  const [x, y] = [Math.round(left), Math.round(top)]
  return (await open(Buffer.from(data, 'base64')))
    .extract({ left: x, top: y, width: Math.round(right) - x, height: Math.round(bottom) - y })
    .resize(LONGEST_SIDE, LONGEST_SIDE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer()
}

/** The photograph of one product, whole and on white, as the packshots without a background are meant to be seen. */
export async function small(picture: Buffer): Promise<Buffer> {
  return (await open(picture)).flatten({ background: 'white' }).resize(LONGEST_SIDE, LONGEST_SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
}
