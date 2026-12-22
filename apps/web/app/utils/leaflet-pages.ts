/**
 * The pages of a leaflet as pictures, made in the browser. A PDF of forty pages never leaves the
 * device: only the pages a person chooses do, one at a time, drawn anew as JPEGs. That also drops
 * what a phone writes into its photos, the place they were taken at above all.
 *
 * pdf.js is loaded when the first PDF is opened. It is not a part of the app that is kept for
 * working without a connection: reading a leaflet needs one anyway.
 */
import { MAX_PAGE_LENGTH } from '@baseline/shared'
import pdfUrl from 'pdfjs-dist/legacy/build/pdf.min.mjs?url'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { canvasOf, drawFile, fitted, jpegBlob, jpegWithin } from './pictures'

export interface PageSource {
  /** Draws the page with its longer side at most this long. */
  draw: (edge: number) => Promise<HTMLCanvasElement>
}

export interface Leaflet {
  pages: PageSource[]
  close: () => void
}

/** Where a page stops being readable is below this, and what the model looks at is not much above. */
const PAGE_EDGE = 2000
const THUMB_EDGE = 360

async function openPdf(file: File): Promise<Leaflet> {
  const pdf = (await import(/* @vite-ignore */ pdfUrl)) as typeof import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // The security policy of the app lets no WebAssembly run. The same decoders exist as plain
    // scripts, and nuxt.config.ts puts them at this address.
    useWasm: false,
    wasmUrl: '/pdfjs/'
  })
  const document = await task.promise
  return {
    pages: Array.from({ length: document.numPages }, (_, index) => ({
      draw: async (edge) => {
        const page = await document.getPage(index + 1)
        const size = page.getViewport({ scale: 1 })
        const { width, height, scale } = fitted(size.width, size.height, edge)
        const canvas = canvasOf(width, height)
        await page.render({ canvas, viewport: page.getViewport({ scale }) }).promise
        page.cleanup()
        return canvas
      }
    })),
    close: () => void task.destroy()
  }
}

/** The pages of the chosen files, in their order. Throws for a file that is neither a PDF nor a picture. */
export async function openLeaflet(files: readonly File[]): Promise<Leaflet> {
  const open: Leaflet[] = []
  try {
    for (const file of files) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      if (isPdf) open.push(await openPdf(file))
      else {
        // Found out now, not when the page is sent.
        const picture = await createImageBitmap(file)
        picture.close()
        open.push({ pages: [{ draw: edge => drawFile(file, edge) }], close: () => undefined })
      }
    }
  } catch (error) {
    for (const leaflet of open) leaflet.close()
    throw error
  }
  return { pages: open.flatMap(leaflet => leaflet.pages), close: () => open.forEach(leaflet => leaflet.close()) }
}

/** A picture of a page to show. The address has to be revoked when it is no longer shown. */
export async function pictureAddress(page: PageSource, edge: number = PAGE_EDGE): Promise<string> {
  return URL.createObjectURL(await jpegBlob(await page.draw(edge), 0.8))
}

/** A small one, to choose the page by. */
export const thumbOf = (page: PageSource): Promise<string> => pictureAddress(page, THUMB_EDGE)

/** A page as it is sent: a JPEG in base64, short enough for the server. */
export const jpegOf = async (page: PageSource): Promise<string> => jpegWithin(await page.draw(PAGE_EDGE), MAX_PAGE_LENGTH)
