import { z } from 'zod'
import { pl } from 'zod/locales'

/** Validation messages under form fields come from Zod; this makes them Polish. */
export default defineNuxtPlugin(() => {
  z.config(pl())
})
