/**
 * Photographs of the person's own exercises and recipes. They are sent one by one, before what
 * they belong to is saved, and named by it afterwards. So a photograph may come and never be
 * named: those are deleted after a week. One that was taken out of an exercise or a recipe, or
 * whose recipe was removed, goes at once.
 */
import { PICTURE_EDGE } from '@baseline/shared'
import { and, eq, inArray, lt, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { exercises, foods, pictures, recipes } from '../db/schema'
import { ApiError } from '../http/errors'
import { open } from '../leaflets/picture'

const WAITS_MS = 7 * 24 * 60 * 60_000

const notAPicture = () => new ApiError(422, 'validation_error', 'This is not a photograph the server can read.', [{ path: 'image', message: 'Not a JPEG, a PNG or a WebP in base64' }])

/** Drawn anew, the way up it was taken, and without what the camera wrote into it: the place, the time, the phone. */
async function drawn(image: string): Promise<Buffer> {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image)) throw notAPicture()
  try {
    const picture = await open(Buffer.from(image, 'base64'))
    const { format } = await picture.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format)) throw notAPicture()
    return await picture.rotate().flatten({ background: 'white' }).resize(PICTURE_EDGE, PICTURE_EDGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()
  } catch {
    throw notAPicture()
  }
}

const own = (userId: string, id: string) => and(eq(pictures.id, id), eq(pictures.userId, userId))

/** Keeps a photograph. The same request sent again finds it there and changes nothing. */
export async function savePicture(userId: string, id: string, image: string, now: Date = new Date()): Promise<void> {
  const known = async () => (await db.select({ userId: pictures.userId }).from(pictures).where(eq(pictures.id, id)))[0]
  const before = await known()
  if (!before) await db.insert(pictures).values({ id, userId, webp: await drawn(image), createdAt: now }).onConflictDoNothing()
  if ((before ?? (await known()))?.userId !== userId) throw new ApiError(404, 'not_found', 'No photograph of yours with this id.')
  await forgetUnnamed(userId, now)
}

export async function readPicture(userId: string, id: string): Promise<Buffer> {
  const [row] = await db.select({ webp: pictures.webp }).from(pictures).where(own(userId, id))
  if (!row) throw new ApiError(404, 'not_found', 'There is no such photograph.')
  return row.webp
}

/** Those of the ids that are photographs of this person. The rest are left out: words are worth saving without them. */
export async function knownPictures(tx: Tx, userId: string, ids: readonly (string | null | undefined)[]): Promise<(id: string | null | undefined) => string | null> {
  const wanted = [...new Set(ids.filter((id) => typeof id === 'string'))]
  const rows = wanted.length === 0 ? [] : await tx.select({ id: pictures.id }).from(pictures).where(and(eq(pictures.userId, userId), inArray(pictures.id, wanted)))
  const known = new Set(rows.map(({ id }) => id))
  return (id) => (id && known.has(id) ? id : null)
}

/** What names a photograph: an exercise, also a removed one, for old workouts still show it, and a recipe that is there, with its steps. */
const isNamed = sql`(
  exists (select 1 from ${exercises} where ${exercises.userId} = ${pictures.userId} and ${exercises.pictureId} = ${pictures.id})
  or exists (
    select 1 from ${recipes} join ${foods} on ${foods.id} = ${recipes.id}
    where ${recipes.userId} = ${pictures.userId} and ${foods.deletedAt} is null
      and (${recipes.pictureId} = ${pictures.id} or ${recipes.steps} @> jsonb_build_array(jsonb_build_object('pictureId', ${pictures.id}::text)))
  )
)`

/** Deletes those of the photographs that nothing names any more. For the ones that were just taken out of something. */
export async function forgetPictures(tx: Tx, userId: string, ids: readonly (string | null | undefined)[]): Promise<void> {
  const taken = [...new Set(ids.filter((id) => typeof id === 'string'))]
  if (taken.length > 0) await tx.delete(pictures).where(and(eq(pictures.userId, userId), inArray(pictures.id, taken), sql`not ${isNamed}`))
}

/** Deletes those that waited a week and were never named: somebody chose a photograph and left the form. */
async function forgetUnnamed(userId: string, now: Date): Promise<void> {
  await db.delete(pictures).where(and(eq(pictures.userId, userId), lt(pictures.createdAt, new Date(now.getTime() - WAITS_MS)), sql`not ${isNamed}`))
}
