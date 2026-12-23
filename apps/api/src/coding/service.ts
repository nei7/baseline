/** The link of a person with WakaTime, and the days read through it. */
import type { CodingLink } from '@baseline/shared'

const NO_LINK: CodingLink = { linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null }

/** Not written yet: nobody is linked. */
export async function getCodingLink(_userId: string): Promise<CodingLink> {
  return NO_LINK
}

/** Not written yet. */
export async function linkCoding(_userId: string, _token: string): Promise<CodingLink> {
  return NO_LINK
}

/** Not written yet. */
export async function unlinkCoding(_userId: string, _withDays: boolean): Promise<CodingLink> {
  return NO_LINK
}

/** Not written yet. */
export async function refreshCoding(_userId: string): Promise<CodingLink> {
  return NO_LINK
}
