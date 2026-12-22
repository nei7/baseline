/** Photographs a person adds to what is theirs: an exercise, a dish, a step of a recipe. */
import { z } from 'zod'
import { IdSchema } from './common'

/** The longest a photograph may be on the way to the server, in base64. An app makes it smaller first. */
export const MAX_PICTURE_LENGTH = 3_500_000
/** The longer side of a photograph as it is kept, in pixels: a pan has to be seen from above it. */
export const PICTURE_EDGE = 1280

export const PictureInputSchema = z
  .object({
    /** A JPEG, a PNG or a WebP, in base64. The server draws it anew, so nothing a camera writes into it stays, the place above all. */
    image: z.string().min(40).max(MAX_PICTURE_LENGTH)
  })
  .meta({ id: 'PictureInput' })
export type PictureInput = z.infer<typeof PictureInputSchema>

export const PictureSchema = z.object({ id: IdSchema }).meta({ id: 'Picture' })
