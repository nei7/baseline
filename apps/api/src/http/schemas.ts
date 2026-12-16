/** Response shapes that more than one module uses. */
import { IdSchema } from '@baseline/shared'
import { z } from '@hono/zod-openapi'

/** The answer to removing something by id: the same whether or not there was anything to remove. */
export const RemovedSchema = z.object({ id: IdSchema }).meta({ id: 'Removed' })
