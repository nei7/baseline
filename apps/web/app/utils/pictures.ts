/**
 * Pictures drawn anew in the browser before they are sent: smaller, and without what a phone
 * writes into its photos, the place they were taken at above all.
 */
import { MAX_PICTURE_LENGTH, PICTURE_EDGE } from '@baseline/shared'

/** The size that fits: never larger than `edge`, never larger than `most` times the original. */
export function fitted(width: number, height: number, edge: number, most = Number.POSITIVE_INFINITY): { width: number, height: number, scale: number } {
  const scale = Math.min(most, edge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale }
}

export function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/** A picture from a file, with its longer side at most this long. Throws for a file that is none. */
export async function drawFile(file: Blob, edge: number): Promise<HTMLCanvasElement> {
  const picture = await createImageBitmap(file)
  const { width, height } = fitted(picture.width, picture.height, edge, 1)
  const canvas = canvasOf(width, height)
  const context = canvas.getContext('2d')!
  // JPEG knows no transparency, and would show it black.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(picture, 0, 0, width, height)
  picture.close()
  return canvas
}

export const jpegBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture could not be drawn'))), 'image/jpeg', quality))

const base64Of = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error ?? new Error('The picture could not be read'))
    reader.readAsDataURL(blob)
  })

/** As it is sent: a JPEG in base64, at most this many characters. */
export async function jpegWithin(canvas: HTMLCanvasElement, most: number): Promise<string> {
  for (const quality of [0.8, 0.6, 0.4]) {
    const jpeg = await base64Of(await jpegBlob(canvas, quality))
    if (jpeg.length <= most) return jpeg
  }
  throw new Error('The picture is too large')
}

/** A photograph of an exercise or a dish, ready to be sent. */
export const photoOf = async (file: Blob): Promise<string> => jpegWithin(await drawFile(file, PICTURE_EDGE), MAX_PICTURE_LENGTH)

/** Where one of the person's own photographs is. It never changes, so the browser keeps it for a week. */
export const photoPath = (id: string): string => `/api/v1/pictures/${id}`
