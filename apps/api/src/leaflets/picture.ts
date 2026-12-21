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
async function open(picture: Buffer) {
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

/** A place smaller than this on a side was misread: nothing could be told from it. */
const SMALLEST = 40
/** Around what the model named, as a share of the page. */
const MARGIN = 0.012
const LONGEST_SIDE = 480

/** The place cut out of the page, as a small WebP. null when there is no such place on it. */
export async function cut({ data, size: { width, height } }: Required<PageImage>, box: Box): Promise<Buffer | null> {
  const within = (value: number, most: number) => Math.round(Math.min(Math.max(value, 0), most))
  const left = within(box.left - width * MARGIN, width)
  const top = within(box.top - width * MARGIN, height)
  const wide = within(box.right + width * MARGIN, width) - left
  const high = within(box.bottom + width * MARGIN, height) - top
  if (!(box.right - box.left >= SMALLEST && box.bottom - box.top >= SMALLEST && wide >= SMALLEST && high >= SMALLEST)) return null
  return (await open(Buffer.from(data, 'base64')))
    .extract({ left, top, width: wide, height: high })
    .resize(LONGEST_SIDE, LONGEST_SIDE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer()
}

/** The photograph of one product, whole and on white, as the packshots without a background are meant to be seen. */
export async function small(picture: Buffer): Promise<Buffer> {
  return (await open(picture)).flatten({ background: 'white' }).resize(LONGEST_SIDE, LONGEST_SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
}
