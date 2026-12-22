/** The account: who is logged in, their profile, and invitations for other people. */
import { z } from 'zod'
import { OWN_HIGHEST_RANGE } from '../domain/load'
import { IdSchema, InstantSchema, LocalDateSchema, LocaleSchema, TimeZoneSchema, orNull } from './common'

export const SEXES = ['female', 'male'] as const
export const SexSchema = z.enum(SEXES)

export const PASSWORD_MIN_LENGTH = 10

/**
 * What the app needs to know about a person before it can work for them. The body fields are
 * optional here: the nutrition and training modules ask for them when they first need them.
 * Onboarding sends the whole profile, and so does every later edit.
 */
export const ProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    locale: LocaleSchema,
    timeZone: TimeZoneSchema,
    /** The hour a new day starts at. 3 means that 01:30 still belongs to the day before. */
    dayStartHour: z.number().int().min(0).max(6),
    sex: SexSchema.nullable(),
    birthDate: LocalDateSchema.nullable(),
    heightCm: z.number().min(100).max(250).nullable(),
    /**
     * The highest pulse the person knows of themselves. null: worked out from their age. An app from
     * before this field saves the profile without it, so left out it stays as it was.
     */
    maxHeartRate: z.number().int().min(OWN_HIGHEST_RANGE.min).max(OWN_HIGHEST_RANGE.max).nullable().optional()
  })
  .meta({ id: 'Profile' })
export type Profile = z.infer<typeof ProfileSchema>

export const MeSchema = z
  .object({
    user: z.object({
      id: z.string(),
      email: z.string(),
      name: z.string()
    }),
    /** null until onboarding is finished. */
    profile: orNull(ProfileSchema)
  })
  .meta({ id: 'Me' })
export type Me = z.infer<typeof MeSchema>

export const INVITE_STATES = ['open', 'used', 'expired'] as const

const inviteFields = {
  id: IdSchema,
  /** If set, only this address can use the invitation. */
  email: z.string().nullable(),
  note: z.string().nullable(),
  state: z.enum(INVITE_STATES),
  createdAt: InstantSchema,
  expiresAt: InstantSchema,
  usedAt: InstantSchema.nullable()
}

export const InviteSchema = z.object(inviteFields).meta({ id: 'Invite' })
export type Invite = z.infer<typeof InviteSchema>

export const InviteListSchema = z.object({ items: z.array(InviteSchema) }).meta({ id: 'InviteList' })
export type InviteList = z.infer<typeof InviteListSchema>

export const InviteInputSchema = z
  .object({
    id: IdSchema,
    email: z.email().max(254).nullable().default(null),
    note: z.string().trim().max(120).nullable().default(null),
    /** How long the link stays valid. */
    validDays: z.number().int().min(1).max(30).default(7)
  })
  .meta({ id: 'InviteInput' })
export type InviteInput = z.input<typeof InviteInputSchema>

/** The invitation as its creator sees it once, right after making it: the only time the link is shown. */
export const CreatedInviteSchema = z
  .object({
    ...inviteFields,
    token: z.string(),
    url: z.string()
  })
  .meta({ id: 'CreatedInvite' })
export type CreatedInvite = z.infer<typeof CreatedInviteSchema>

/** What the registration page learns about a link before showing the form. */
export const InviteCheckSchema = z
  .object({
    valid: z.boolean(),
    /** Set when the invitation is tied to one address, so the form can fill it in. */
    email: z.string().nullable()
  })
  .meta({ id: 'InviteCheck' })
export type InviteCheck = z.infer<typeof InviteCheckSchema>

// ---- one's data -------------------------------------------------------------------------------

/** Everything the app keeps about a person, table by table, as it is stored. */
export const AccountExportSchema = z
  .object({
    app: z.string(),
    version: z.string(),
    exportedAt: InstantSchema,
    account: z.object({ name: z.string(), email: z.string() }),
    tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown())))
  })
  .meta({ id: 'AccountExport' })
export type AccountExport = z.infer<typeof AccountExportSchema>

export const AccountDeletionSchema = z.object({ password: z.string().min(1).max(200) }).meta({ id: 'AccountDeletion' })
