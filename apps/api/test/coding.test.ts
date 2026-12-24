/** The link with WakaTime. A stand-in answers in its place and in its format: the real one is never asked. */
import { addDays, dateRange, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sealingWith, unseal } from '../src/coding/sealed'
import { getCodingLink, linkCoding, refreshCoding, unlinkCoding } from '../src/coding/service'
import { readDueCoding } from '../src/coding/sync'
import { replaceWakaTime } from '../src/coding/wakatime'
import { db } from '../src/db/client'
import { codingDays, codingLinks, journalEntries } from '../src/db/schema'
import { codingOn } from '../src/time/recorded'
import { type Person, as, createPerson, validProfile } from './helpers'
import { type Account, type CodedDay, WAKA_ACCOUNT, WAKA_TOKEN, wakaTime } from './setup/wakatime'

// A Sunday at noon in Warsaw. Every day here is told from it, so nothing depends on the clock of the machine.
const TODAY = '2026-12-20'
const NOON = new Date('2026-12-20T11:00:00Z')
const later = (minutes: number) => new Date(NOON.getTime() + minutes * 60_000)
const day = (back: number) => addDays(TODAY, -back)
const H = 3600

const GOOD = 'waka_tok_good'
const NOTHING = { linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null }

/** Coding today, yesterday, four days ago and ten days ago. */
const work = (): Record<string, CodedDay> => ({
  [TODAY]: {
    spans: [
      [9 * H, 4500, 'baseline'],
      [10.5 * H, 2700, 'notes']
    ],
    languages: { TypeScript: 6000, Dart: 1200 },
    editors: { 'VS Code': 7200 }
  },
  [day(1)]: { spans: [[14 * H, 3600, 'baseline']], languages: { TypeScript: 3600 } },
  [day(4)]: { spans: [[20 * H, 1800, 'notes']] },
  [day(10)]: { spans: [[8 * H, 5400, 'baseline']] }
})

let person: Person
let coded: Record<string, CodedDay>
let accounts: Record<string, Account>
let stand: ReturnType<typeof wakaTime>
let warned: MockInstance

beforeEach(async () => {
  warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  // A look reads for everybody whose time has come: only the person of the test is there.
  await db.delete(codingLinks)
  person = await createPerson()
  coded = work()
  accounts = { [GOOD]: { days: coded } }
  stand = wakaTime(accounts, () => NOON)
  replaceWakaTime(stand)
})
afterEach(() => {
  replaceWakaTime(null)
  vi.restoreAllMocks()
})

/** What was asked since the last time, in short. */
const asked = () => stand.asked.splice(0).map(({ what, query }) => (what === 'summaries' ? `days ${query.start}..${query.end}` : `hours ${query.date}`))
const look = (now = NOON) => readDueCoding(() => now)
const kept = async (who = person) => Object.fromEntries(await codingOn(db, who.id, day(600), addDays(TODAY, 30)))
const row = async (who = person) => (await db.select().from(codingLinks).where(eq(codingLinks.userId, who.id)))[0]
const refusal = (status: number) => Response.json({ error: 'No' }, { status })

describe('linking WakaTime', () => {
  it('keeps a token WakaTime takes, with the days of the last week at once', async () => {
    const link = await linkCoding(person.id, GOOD, NOON)
    expect(link).toEqual({ linked: true, hours: true, problem: null, lastAt: NOON.toISOString(), days: 3, firstDay: day(4), lastDay: TODAY })
    expect(await getCodingLink(person.id)).toEqual(link)

    // One question about the week and one about the hours of today, in the days of the person, to the one address.
    expect(stand.asked.map(({ url }) => url)).toEqual([
      `https://api.wakatime.com/api/v1/users/current/summaries?start=${day(6)}&end=${TODAY}&timezone=Europe%2FWarsaw`,
      `https://api.wakatime.com/api/v1/users/current/durations?date=${TODAY}&timezone=Europe%2FWarsaw`
    ])
    for (const { headers, redirect } of stand.asked) {
      expect(headers.Authorization).toBe(`Bearer ${GOOD}`)
      // Neither this app nor the person is named.
      expect(headers['User-Agent']).not.toMatch(/baseline/i)
      expect(headers['User-Agent']).not.toContain(person.email)
      expect(redirect).toBe('manual')
    }

    const days = await kept()
    // The days before the first one with coding say nothing. Those after it without any are days without coding.
    expect(Object.keys(days)).toEqual([day(4), day(3), day(2), day(1), TODAY])
    expect(days[TODAY]).toEqual({
      until: 12 * H,
      seconds: 7200,
      spans: [
        { at: 9 * H, seconds: 4500, project: 'baseline' },
        { at: 10.5 * H, seconds: 2700, project: 'notes' }
      ],
      projects: [
        { name: 'baseline', seconds: 4500 },
        { name: 'notes', seconds: 2700 }
      ],
      languages: [
        { name: 'TypeScript', seconds: 6000 },
        { name: 'Dart', seconds: 1200 }
      ],
      editors: [{ name: 'VS Code', seconds: 7200 }],
      categories: [{ name: 'Coding', seconds: 7200 }]
    })
    // The hours of the other days are not read yet.
    expect(days[day(1)]).toMatchObject({ until: 24 * H, seconds: 3600, spans: null, projects: [{ name: 'baseline', seconds: 3600 }] })
    expect(days[day(2)]).toEqual({ until: 24 * H, seconds: 0, spans: [], projects: [], languages: [], editors: [], categories: [] })
  })

  it('reads the hours and the older days afterwards, a week at each look, back to where there is nothing', async () => {
    await linkCoding(person.id, GOOD, NOON)
    asked()
    expect(await look()).toBe(1)
    // Today and yesterday, and then the week that ends today once more, for the hours of its days.
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`, `days ${day(6)}..${TODAY}`, `hours ${day(4)}`])
    expect((await kept())[day(1)]).toMatchObject({ seconds: 3600, spans: [{ at: 14 * H, seconds: 3600, project: 'baseline' }] })
    expect(Object.keys(await kept())).toEqual(dateRange(day(4), TODAY))

    // The next look takes the week before. A day with coding turns up in it, so the days between are days without coding after all.
    expect(await look(later(1))).toBe(1)
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `days ${day(13)}..${day(7)}`, `hours ${day(10)}`])
    expect(Object.keys(await kept())).toEqual(dateRange(day(10), TODAY))
    expect((await kept())[day(7)]).toMatchObject({ until: 24 * H, seconds: 0, spans: [] })
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 4, firstDay: day(10), lastDay: TODAY, lastAt: later(1).toISOString() })

    // Eight weeks without any coding at the far end: WakaTime was not in use before them.
    for (const minutes of [2, 3, 4, 5, 6, 7, 8, 9]) expect(await look(later(minutes))).toBe(1)
    expect(asked().filter((question) => !question.endsWith(`..${TODAY}`))).toEqual([20, 27, 34, 41, 48, 55, 62, 69].map((back) => `days ${day(back)}..${day(back - 6)}`))
    expect(Object.keys(await kept())).toEqual(dateRange(day(10), TODAY))
    expect(await row()).toMatchObject({ backTo: day(69), backDone: true })

    // From then on today and yesterday, once an hour.
    expect(await look(later(10))).toBe(0)
    expect(await look(later(68))).toBe(0)
    expect(await look(later(69))).toBe(1)
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`])
    expect((await kept())[TODAY]).toMatchObject({ until: 13 * H + 540, seconds: 7200 })
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 4, lastAt: later(69).toISOString() })
  })

  it('makes up for the days it missed: a few at once, more by going back again', async () => {
    await linkCoding(person.id, GOOD, NOON)
    // The way back is over, and the last reading that worked was so many days ago.
    const away = (days: number) => db.update(codingLinks).set({ lastAt: new Date(NOON.getTime() - days * 24 * H * 1000), nextAt: NOON, backTo: day(69), backDone: true })
    asked()
    await away(3)
    expect(await look()).toBe(1)
    expect(asked()).toEqual([`days ${day(3)}..${TODAY}`, `hours ${day(1)}`])
    expect(await row()).toMatchObject({ lastAt: NOON, backTo: day(69), backDone: true })

    // More than a week is more than every plan of WakaTime gives at once: the way back begins again, from today.
    await away(10)
    expect(await look()).toBe(1)
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `days ${day(6)}..${TODAY}`, `hours ${day(4)}`])
    expect(await row()).toMatchObject({ lastAt: NOON, backTo: day(6), backDone: false })
  })

  it('reads a day to its end once it is over', async () => {
    await linkCoding(person.id, GOOD, NOON)
    expect((await kept())[TODAY]).toMatchObject({ until: 12 * H, seconds: 7200 })
    // An hour after midnight. What was today is over, and the new day has had an hour so far, with no coding in it.
    expect(await look(later(13 * 60))).toBe(1)
    const days = await kept()
    expect(days[TODAY]).toMatchObject({ until: 24 * H, seconds: 7200 })
    expect(days[addDays(TODAY, 1)]).toEqual({ until: H, seconds: 0, spans: [], projects: [], languages: [], editors: [], categories: [] })
  })

  it('keeps a stretch with the day it began on, as far as its midnight', async () => {
    const at = (moment: string) => Date.parse(moment) / 1000
    // Ten to midnight in Warsaw.
    const late = new Date('2026-12-20T22:50:00Z')
    stand.instead = ({ what }) =>
      what === 'durations'
        ? Response.json({
            data: [
              // Names no project, and runs past midnight.
              { project: null, time: at('2026-12-20T22:30:00Z'), duration: 3600 },
              // Began the evening before: a stretch of that evening.
              { project: 'baseline', time: at('2026-12-19T22:40:00Z'), duration: 1800 },
              { project: 'baseline', time: at('2026-12-20T08:00:00Z') + 0.7, duration: 600.4 },
              // Not a second long.
              { project: 'notes', time: at('2026-12-20T10:00:00Z'), duration: 0.3 }
            ]
          })
        : null
    await linkCoding(person.id, GOOD, late)
    expect((await kept())[TODAY]).toMatchObject({
      until: 23 * H + 50 * 60,
      spans: [
        { at: 9 * H, seconds: 600, project: 'baseline' },
        { at: 23.5 * H, seconds: 1800, project: 'Unknown Project' }
      ]
    })
  })

  it('takes names as WakaTime writes them, without those that add up to nothing', async () => {
    const long = 'x'.repeat(300)
    stand.instead = ({ what }) =>
      what === 'summaries'
        ? Response.json({
            data: [
              {
                range: { date: TODAY },
                grand_total: { total_seconds: 100.6 },
                projects: [{ name: long, total_seconds: 40.4 }, { name: '  spaced  ', total_seconds: 60.2 }, { name: 'nothing', total_seconds: 0.2 }, { name: '', total_seconds: 5 }, { total_seconds: 5 }],
                languages: 'none'
              },
              // A day nobody asked about.
              { range: { date: '2020-01-01' }, grand_total: { total_seconds: 5 } }
            ]
          })
        : null
    expect(await linkCoding(person.id, GOOD, NOON)).toMatchObject({ linked: true, days: 1, firstDay: TODAY, lastDay: TODAY })
    const days = await kept()
    expect(Object.keys(days)).toEqual([TODAY])
    expect(days[TODAY]).toMatchObject({
      seconds: 101,
      projects: [
        { name: 'spaced', seconds: 60 },
        { name: long.slice(0, 200), seconds: 40 }
      ],
      languages: [],
      editors: [],
      categories: []
    })
  })

  it('goes back a year at most', async () => {
    // Coding every twentieth day, for longer than a year.
    const sparse: Record<string, CodedDay> = {}
    for (let back = 0; back < 600; back += 20) sparse[day(back)] = { spans: [[9 * H, 600, 'baseline']] }
    accounts[GOOD] = { days: sparse }
    await linkCoding(person.id, GOOD, NOON)
    for (let minutes = 0; minutes < 60; minutes++) await look(later(minutes))
    const asksFrom = stand.asked.flatMap(({ what, query }) => (what === 'summaries' ? [query.start!] : [])).sort()
    // Fifty-two weeks, today among them.
    expect(asksFrom[0]).toBe(day(363))
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 19, firstDay: day(360), lastDay: TODAY })
    expect(await row()).toMatchObject({ backDone: true })
  })

  it('writes a day again only when it changed', async () => {
    await linkCoding(person.id, GOOD, NOON)
    await look()
    const writtenAt = async () => new Map((await db.select().from(codingDays).where(eq(codingDays.userId, person.id))).map((saved) => [saved.localDate, saved.updatedAt.getTime()]))
    const before = await writtenAt()
    coded[day(1)]!.spans.push([16 * H, 1200, 'notes'])
    asked()
    await look(later(1))
    // Yesterday adds up to something else, so its hours are asked for again. Those of today are known.
    expect(asked().slice(0, 2)).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`])
    expect((await kept())[day(1)]).toMatchObject({
      seconds: 4800,
      spans: [
        { at: 14 * H, seconds: 3600, project: 'baseline' },
        { at: 16 * H, seconds: 1200, project: 'notes' }
      ],
      projects: [
        { name: 'baseline', seconds: 3600 },
        { name: 'notes', seconds: 1200 }
      ]
    })
    // The days that are as they were have not been touched.
    const after = await writtenAt()
    for (const back of [2, 3, 4]) expect(after.get(day(back))).toBe(before.get(day(back)))
  })

  it('counts the days on the clock of the person', async () => {
    expect((await as(person).put('/api/v1/me/profile', { ...validProfile, timeZone: 'America/New_York' })).status).toBe(200)
    // Half past ten in the evening of the 19th in New York, when it is already the 20th in Warsaw.
    const evening = new Date('2026-12-20T03:30:00Z')
    expect(await linkCoding(person.id, GOOD, evening)).toMatchObject({ linked: true, days: 2, firstDay: day(4), lastDay: day(1) })
    expect(stand.asked.map(({ query }) => [query.timezone, query.start ?? query.date])).toEqual([
      ['America/New_York', day(7)],
      ['America/New_York', day(1)]
    ])
    expect((await kept())[day(1)]).toMatchObject({ until: 22.5 * H, seconds: 3600, spans: [{ at: 14 * H, seconds: 3600, project: 'baseline' }] })
  })

  it('sends an API key the way WakaTime takes one', async () => {
    const key = 'e2c1f7a0-1b2c-4d3e-8f90-a1b2c3d4e5f6'
    accounts[key] = { days: coded }
    expect(await linkCoding(person.id, key, NOON)).toMatchObject({ linked: true, days: 3 })
    expect(stand.asked[0]!.headers.Authorization).toBe(`Basic ${Buffer.from(key).toString('base64')}`)
  })
})

describe('a token WakaTime does not take', () => {
  it('is not kept, and leaves a link that was there as it was', async () => {
    expect(await linkCoding(person.id, 'waka_tok_wrong', NOON)).toEqual({ ...NOTHING, problem: 'token' })
    expect(await row()).toBeUndefined()
    // It is not tried a second time, for the hours.
    expect(asked()).toEqual([`days ${day(6)}..${TODAY}`])
    expect(await getCodingLink(person.id)).toEqual(NOTHING)

    await linkCoding(person.id, GOOD, NOON)
    expect(await linkCoding(person.id, 'waka_tok_wrong', later(5))).toMatchObject({ linked: true, problem: 'token', days: 3, lastAt: NOON.toISOString() })
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: null })
    expect(unseal((await row())!.token)).toBe(GOOD)
  })

  it('stops the readings once it is not taken any more, until another is pasted', async () => {
    await linkCoding(person.id, GOOD, NOON)
    delete accounts[GOOD]
    expect(await look()).toBe(1)
    // The days that were read stay, and so does the moment they were read.
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: 'token', days: 3, lastAt: NOON.toISOString() })
    asked()
    expect(await look(later(600))).toBe(0)
    expect(await refreshCoding(person.id, later(600))).toMatchObject({ linked: true, problem: 'token' })
    expect(asked()).toEqual([])

    accounts.waka_tok_new = { days: coded }
    expect(await linkCoding(person.id, 'waka_tok_new', later(601))).toMatchObject({ linked: true, problem: null, lastAt: later(601).toISOString() })
    expect(await look(later(601))).toBe(1)
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: null })
  })

  it('may be one without the right to what days add up to', async () => {
    accounts[GOOD]!.totals = false
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'rights' })
    expect(await row()).toBeUndefined()
  })
})

describe('a token without the right to the hours of a day', () => {
  it('is kept, with what the days add up to', async () => {
    accounts[GOOD]!.hours = false
    expect(await linkCoding(person.id, GOOD, NOON)).toMatchObject({ linked: true, hours: false, problem: null, days: 3 })
    expect((await kept())[TODAY]).toMatchObject({ until: 12 * H, seconds: 7200, spans: null, projects: [{ name: 'baseline', seconds: 4500 }, { name: 'notes', seconds: 2700 }] })
    expect(asked()).toEqual([`days ${day(6)}..${TODAY}`, `hours ${TODAY}`])

    // Nobody asks for the hours again.
    await look()
    await look(later(1))
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `days ${day(6)}..${TODAY}`, `days ${day(1)}..${TODAY}`, `days ${day(13)}..${day(7)}`])
    expect(await getCodingLink(person.id)).toMatchObject({ hours: false, problem: null, days: 4 })
    const days = await kept()
    expect(days[day(10)]).toMatchObject({ seconds: 5400, spans: null })
    // A day without coding has no hours to miss.
    expect(days[day(9)]).toMatchObject({ seconds: 0, spans: [] })
  })

  it('is not assumed when the question about the hours goes unanswered', async () => {
    stand.instead = ({ what }) => {
      if (what === 'durations') throw new TypeError('fetch failed')
      return null
    }
    expect(await linkCoding(person.id, GOOD, NOON)).toMatchObject({ linked: true, hours: true, problem: null, days: 3 })
    expect((await kept())[TODAY]).toMatchObject({ seconds: 7200, spans: null })
    // The reading that follows asks again.
    stand.instead = null
    await look()
    expect((await kept())[TODAY]!.spans).toHaveLength(2)
    expect(await getCodingLink(person.id)).toMatchObject({ hours: true, problem: null })
  })

  it('stops asking for them once the right is gone, and keeps the days', async () => {
    await linkCoding(person.id, GOOD, NOON)
    accounts[GOOD]!.hours = false
    asked()
    await look()
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`, `days ${day(6)}..${TODAY}`])
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, hours: false, problem: null, days: 3 })
    const days = await kept()
    expect(days[day(1)]).toMatchObject({ seconds: 3600, spans: null })
    // What was read of today stays for as long as the day adds up to the same.
    expect(days[TODAY]!.spans).toHaveLength(2)
  })
})

describe('when WakaTime asks to wait', () => {
  it('a token is not kept, whichever way it says so', async () => {
    stand.instead = () => refusal(429)
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'busy' })
    // "Sometimes we return 302 instead of 429". It is not followed anywhere.
    stand.instead = () => new Response(null, { status: 302, headers: { Location: 'https://wakatime.com/login' } })
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'busy' })
    expect(asked()).toEqual([`days ${day(6)}..${TODAY}`, `days ${day(6)}..${TODAY}`])
    expect(await row()).toBeUndefined()
  })

  it('a reading says so and comes back ten minutes later', async () => {
    await linkCoding(person.id, GOOD, NOON)
    stand.instead = () => refusal(429)
    expect(await look()).toBe(1)
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: 'busy', days: 3, lastAt: NOON.toISOString() })
    expect(await look(later(9))).toBe(0)
    stand.instead = null
    expect(await look(later(10))).toBe(1)
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, lastAt: later(10).toISOString() })
  })

  it('in the middle of a reading, what was read so far is kept', async () => {
    await linkCoding(person.id, GOOD, NOON)
    stand.instead = ({ what }) => (what === 'durations' ? refusal(429) : null)
    await look()
    // The days were read, their hours were not.
    expect(await getCodingLink(person.id)).toMatchObject({ problem: 'busy', hours: true, lastAt: NOON.toISOString() })
    expect((await kept())[day(1)]).toMatchObject({ seconds: 3600, spans: null })
    stand.instead = null
    asked()
    await look(later(10))
    expect(asked().slice(0, 2)).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`])
    expect((await kept())[day(1)]!.spans).toHaveLength(1)
  })
})

describe('when WakaTime does not answer', () => {
  it('a token is not kept', async () => {
    stand.instead = () => {
      throw new TypeError(`fetch failed for Bearer ${GOOD}`)
    }
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'unreachable' })
    // An answer that makes no sense is no answer either.
    stand.instead = () => new Response('<html>Bad gateway</html>', { status: 502 })
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'unreachable' })
    stand.instead = () => new Response('<html>Maintenance</html>')
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'unreachable' })
    stand.instead = () => Response.json({ data: [{ range: { date: 'today' }, grand_total: { total_seconds: 'many' } }] })
    expect(await linkCoding(person.id, GOOD, NOON)).toEqual({ ...NOTHING, problem: 'unreachable' })
    expect(await row()).toBeUndefined()
    // What the log says of it has nothing of the question in it.
    expect(warned.mock.calls.length).toBeGreaterThan(0)
    expect(JSON.stringify(warned.mock.calls)).not.toContain('waka_tok')
  })

  it('a reading says so, keeps the days it had and comes back ten minutes later', async () => {
    await linkCoding(person.id, GOOD, NOON)
    stand.instead = () => {
      throw new TypeError('fetch failed')
    }
    expect(await look()).toBe(1)
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: 'unreachable', days: 3, lastAt: NOON.toISOString() })
    expect(await look(later(9))).toBe(0)
    stand.instead = null
    expect(await look(later(10))).toBe(1)
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null })
  })
})

describe('days WakaTime does not give', () => {
  it('end the way back, with no trouble to tell of', async () => {
    // Its plan gives two weeks, and both are read.
    accounts[GOOD]!.reach = 14
    await linkCoding(person.id, GOOD, NOON)
    await look()
    await look(later(1))
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 4, firstDay: day(10) })
    asked()
    await look(later(2))
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `days ${day(20)}..${day(14)}`])
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 4, firstDay: day(10), lastAt: later(2).toISOString() })
    expect(await row()).toMatchObject({ backTo: day(13), backDone: true })
    // Nobody asks for older days again.
    expect(await look(later(3))).toBe(0)
    expect(await look(later(62))).toBe(1)
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`])
  })

  it('do not keep a token from being taken, when even a week is too much', async () => {
    accounts[GOOD]!.reach = 3
    expect(await linkCoding(person.id, GOOD, NOON)).toMatchObject({ linked: true, hours: true, problem: null, days: 1, firstDay: TODAY })
    expect(asked()).toEqual([`days ${day(6)}..${TODAY}`, `days ${TODAY}..${TODAY}`, `hours ${TODAY}`])
    // Yesterday comes with the reading that follows, and that is as far back as it goes.
    await look()
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`, `days ${day(6)}..${TODAY}`])
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, days: 2, firstDay: day(1), lastDay: TODAY })
    expect(await row()).toMatchObject({ backDone: true })

    // After days it missed, more of them than the account is given: today and yesterday are read all the same.
    await db.update(codingLinks).set({ lastAt: new Date(NOON.getTime() - 5 * 24 * H * 1000), nextAt: later(1) })
    await look(later(1))
    expect(asked()).toEqual([`days ${day(5)}..${TODAY}`, `days ${day(1)}..${TODAY}`])
    expect(await getCodingLink(person.id)).toMatchObject({ problem: null, lastAt: later(1).toISOString() })
  })

  it('leave a day without its hours when only those are refused, and the other days with theirs', async () => {
    await linkCoding(person.id, GOOD, NOON)
    // The hours of two older days are refused: once the way a day outside the plan is, once the way a missing right is.
    stand.instead = ({ what, query }) => (what !== 'durations' ? null : query.date === day(4) ? refusal(402) : query.date === day(10) ? refusal(403) : null)
    await look()
    await look(later(1))
    expect(await getCodingLink(person.id)).toMatchObject({ hours: true, problem: null, days: 4 })
    const days = await kept()
    expect(days[day(10)]).toMatchObject({ seconds: 5400, spans: null })
    expect(days[day(4)]).toMatchObject({ seconds: 1800, spans: null })
    expect(days[day(1)]!.spans).toHaveLength(1)
  })
})

describe('the token', () => {
  it('is kept sealed', async () => {
    await linkCoding(person.id, GOOD, NOON)
    const { token } = (await row())!
    expect(token).toMatch(/^v1\.[\w-]+$/)
    expect(token).not.toContain(GOOD)
    expect(Buffer.from(token.slice(3), 'base64url').toString('latin1')).not.toContain(GOOD)
    expect(unseal(token)).toBe(GOOD)
  })

  it('opens only with the secret it was sealed with, and only whole', () => {
    const [ours, theirs] = [sealingWith('the secret of this server'), sealingWith('another secret')]
    const sealed = ours.seal(GOOD)
    expect(ours.unseal(sealed)).toBe(GOOD)
    // The same text sealed twice does not look the same.
    expect(ours.seal(GOOD)).not.toBe(sealed)
    expect(theirs.unseal(sealed)).toBeNull()
    expect(ours.unseal(`${sealed.slice(0, 10)}${sealed[10] === 'A' ? 'B' : 'A'}${sealed.slice(11)}`)).toBeNull()
    expect(ours.unseal(sealed.slice(0, 20))).toBeNull()
    expect(ours.unseal(`v2.${sealed.slice(3)}`)).toBeNull()
    expect(ours.unseal(GOOD)).toBeNull()
    expect(ours.unseal('')).toBeNull()
  })

  it('is asked for again once the server cannot open it', async () => {
    await linkCoding(person.id, GOOD, NOON)
    // As after a change of the secret of the server.
    await db
      .update(codingLinks)
      .set({ token: sealingWith('the secret from before').seal(GOOD) })
      .where(eq(codingLinks.userId, person.id))
    asked()
    expect(await getCodingLink(person.id)).toMatchObject({ linked: true, problem: 'token', days: 3 })
    expect(await look()).toBe(1)
    expect(await look(later(120))).toBe(0)
    expect(await refreshCoding(person.id, later(120))).toMatchObject({ linked: true, problem: 'token' })
    expect(asked()).toEqual([])
    expect(await linkCoding(person.id, GOOD, later(121))).toMatchObject({ linked: true, problem: null })
  })

  it('is not in the copy of an account, which has the days', async () => {
    await linkCoding(person.id, GOOD, NOON)
    const copy = await (await as(person).get('/api/v1/me/export')).text()
    const { tables } = JSON.parse(copy) as { tables: Record<string, { localDate: string, totalS: number }[]> }
    expect(tables).not.toHaveProperty('coding_links')
    expect(tables.coding_days!.map(({ localDate, totalS }) => [localDate, totalS]).sort()).toEqual([
      [day(4), 1800],
      [day(3), 0],
      [day(2), 0],
      [day(1), 3600],
      [TODAY, 7200]
    ])
    expect(copy).not.toContain('waka_tok')
    expect(copy).not.toContain((await row())!.token)
  })
})

describe('removing the link', () => {
  it('forgets the token and leaves the days, or takes them as well', async () => {
    await linkCoding(person.id, GOOD, NOON)
    expect(await unlinkCoding(person.id, false)).toEqual({ ...NOTHING, days: 3, firstDay: day(4), lastDay: TODAY })
    expect(await row()).toBeUndefined()
    expect(await look()).toBe(0)
    // Twice is the same as once.
    expect(await unlinkCoding(person.id, false)).toEqual({ ...NOTHING, days: 3, firstDay: day(4), lastDay: TODAY })
    expect(Object.keys(await kept())).toHaveLength(5)

    await linkCoding(person.id, GOOD, NOON)
    expect(await unlinkCoding(person.id, true)).toEqual(NOTHING)
    expect(await kept()).toEqual({})
    expect(await unlinkCoding(person.id, true)).toEqual(NOTHING)
  })
})

describe('a reading', () => {
  it('belongs to one server at a time, until that one is gone', async () => {
    await linkCoding(person.id, GOOD, NOON)
    asked()
    let first = true
    stand.instead = async () => {
      if (!first) return null
      first = false
      // While one server reads, a second finds nothing to do, and a reading the person asks for is left to the next time.
      expect(await look()).toBe(0)
      await refreshCoding(person.id, NOON)
      return null
    }
    expect(await look()).toBe(1)
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`, `days ${day(6)}..${TODAY}`, `hours ${day(4)}`])

    // A server that went away in the middle holds the link until its lease is over.
    await db.update(codingLinks).set({ nextAt: NOON, leaseUntil: later(10) })
    expect(await look(later(9))).toBe(0)
    expect(await refreshCoding(person.id, later(9))).toMatchObject({ linked: true })
    expect(asked()).toEqual([])
    expect(await look(later(10))).toBe(1)
  })

  it('writes nothing more once the link was changed under it', async () => {
    accounts.waka_tok_other = { days: { [day(1)]: { spans: [[7 * H, 600, 'elsewhere']] } } }
    await linkCoding(person.id, GOOD, NOON)
    let pasted = false
    stand.instead = async ({ what }) => {
      // In the middle of a reading the person pastes the token of another account.
      if (what === 'durations' && !pasted) {
        pasted = true
        await linkCoding(person.id, 'waka_tok_other', later(1))
      }
      return null
    }
    expect(await look()).toBe(1)
    // What that reading had of the account from before is not written over the new one, and the link is as the person left it.
    expect((await kept())[day(1)]).toMatchObject({ seconds: 600, projects: [{ name: 'elsewhere', seconds: 600 }] })
    const link = (await row())!
    expect(unseal(link.token)).toBe('waka_tok_other')
    expect(link).toMatchObject({ leaseUntil: null, nextAt: later(1), lastAt: later(1), backTo: addDays(TODAY, 1), backDone: false, problem: null })
  })

  it('settles the habits of each day whose coding changed, and of the days that go with the link', async () => {
    // A habit kept by writing stands in for one kept by coding: what is shown here is that the days are settled at all.
    const habit = { name: 'Dziennik', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null }
    expect((await as(person).put(`/api/v1/habits/${newId()}`, { ...habit, auto: { type: 'journal', kind: null }, effectiveFrom: day(8) })).status).toBe(200)
    const points = async () => ((await (await as(person).get('/api/v1/progress')).json()) as { overall: { xp: number } }).overall.xp
    // Written past the journal, so nothing has settled that day yet.
    const entry = newId()
    await db.insert(journalEntries).values({ id: entry, userId: person.id, localDate: day(1), kind: 'free', title: null, body: 'Kod', answers: {} })
    const before = await points()

    await linkCoding(person.id, GOOD, NOON)
    const settled = await points()
    expect(settled).toBeGreaterThan(before)

    // Without the days nothing changed, so nothing is settled. With them the day is, and what kept the habit is not there any more.
    await db.delete(journalEntries).where(eq(journalEntries.id, entry))
    await unlinkCoding(person.id, false)
    expect(await points()).toBe(settled)
    await unlinkCoding(person.id, true)
    expect(await points()).toBe(before)
  })
})

describe('a reading the person asks for', () => {
  it('takes today and yesterday at once, and leaves the rest to its hour', async () => {
    await linkCoding(person.id, GOOD, NOON)
    asked()
    coded[TODAY]!.spans.push([11.5 * H, 900, 'baseline'])
    expect(await refreshCoding(person.id, later(30))).toMatchObject({ linked: true, problem: null, lastAt: later(30).toISOString(), days: 3 })
    expect(asked()).toEqual([`days ${day(1)}..${TODAY}`, `hours ${day(1)}`, `hours ${TODAY}`])
    expect((await kept())[TODAY]).toMatchObject({ until: 12.5 * H, seconds: 8100 })
    expect((await kept())[TODAY]!.spans).toHaveLength(3)
    // The reading of every hour is still due, with its way back to go.
    expect(await row()).toMatchObject({ nextAt: NOON, backTo: addDays(TODAY, 1), backDone: false, leaseUntil: null })
  })

  it('is not done more often than once a minute', async () => {
    await linkCoding(person.id, GOOD, NOON)
    await refreshCoding(person.id, later(1))
    await expect(refreshCoding(person.id, later(1.5))).rejects.toMatchObject({ status: 429, code: 'rate_limited' })
    expect(await refreshCoding(person.id, later(2))).toMatchObject({ linked: true })
  })

  it('reads nothing without a link', async () => {
    expect(await refreshCoding(person.id, NOON)).toEqual(NOTHING)
    expect(await refreshCoding(person.id, NOON)).toEqual(NOTHING)
    expect(asked()).toEqual([])
  })
})

describe('the routes of the link', () => {
  it('link, show, read and remove, and never answer with the token', async () => {
    // Through the routes the clock is that of the machine, so the days are told from its today.
    const sameDays = (today: string): Record<string, CodedDay> => ({ [today]: { spans: [[60, 600, 'baseline']] }, [addDays(today, -1)]: { spans: [[14 * H, 3600, 'baseline']] } })
    replaceWakaTime(wakaTime({ [GOOD]: { days: sameDays } }))
    const answers: string[] = []
    const said = async (response: Response) => {
      const text = await response.text()
      answers.push(text)
      return { status: response.status, ...(JSON.parse(text) as Record<string, unknown>) }
    }

    expect((await as(null).get('/api/v1/coding/link')).status).toBe(401)
    expect((await as(null).put('/api/v1/coding/link', { token: GOOD })).status).toBe(401)
    expect(await said(await as(person).get('/api/v1/coding/link'))).toEqual({ status: 200, ...NOTHING })
    expect((await as(person).put('/api/v1/coding/link', { token: 'short' })).status).toBe(422)
    expect((await as(person).put('/api/v1/coding/link', { token: 'waka_tok with a space' })).status).toBe(422)

    expect(await said(await as(person).put('/api/v1/coding/link', { token: 'waka_tok_wrong' }))).toMatchObject({ status: 200, linked: false, problem: 'token' })
    // Pasted with the spaces around it.
    expect(await said(await as(person).put('/api/v1/coding/link', { token: ` ${GOOD}\n` }))).toMatchObject({ status: 200, linked: true, hours: true, problem: null, days: 2 })
    expect(await said(await as(person).get('/api/v1/coding/link'))).toMatchObject({ status: 200, linked: true, days: 2 })

    expect(await said(await as(person).post('/api/v1/coding/refresh'))).toMatchObject({ status: 200, linked: true, problem: null })
    expect(await said(await as(person).post('/api/v1/coding/refresh'))).toMatchObject({ status: 429, code: 'rate_limited' })

    expect(await said(await as(person).delete('/api/v1/coding/link'))).toMatchObject({ status: 200, linked: false, days: 2 })
    expect(await said(await as(person).delete('/api/v1/coding/link?days=true'))).toEqual({ status: 200, ...NOTHING })
    expect(await said(await as(person).post('/api/v1/coding/refresh'))).toEqual({ status: 200, ...NOTHING })
    expect(answers.join('')).not.toContain('waka_tok')
  })
})

describe('the stand-in of the browser tests', () => {
  it('takes one token and has two days for it, with no older ones to read', async () => {
    stand = wakaTime({ [WAKA_TOKEN]: WAKA_ACCOUNT }, () => NOON)
    replaceWakaTime(stand)
    expect(await linkCoding(person.id, 'waka_tok_another', NOON)).toEqual({ ...NOTHING, problem: 'token' })
    expect(await linkCoding(person.id, WAKA_TOKEN, NOON)).toEqual({ linked: true, hours: true, problem: null, lastAt: NOON.toISOString(), days: 2, firstDay: day(1), lastDay: TODAY })
    expect((await kept())[day(1)]).toMatchObject({ seconds: 3600, spans: null })

    // The first reading has the hours of yesterday, and the one after it finds that there are no older days.
    expect(await look()).toBe(1)
    const read = await kept()
    expect(await look(later(1))).toBe(1)
    expect(await row()).toMatchObject({ backDone: true, problem: null, hours: true, nextAt: later(61) })
    // Between the two only today went on.
    expect(await kept()).toEqual({ ...read, [TODAY]: { ...read[TODAY], until: 12 * H + 60 } })
    expect(read).toEqual({
      [day(1)]: {
        until: 24 * H,
        seconds: 3600,
        spans: [{ at: 14 * H, seconds: 3600, project: 'baseline' }],
        projects: [{ name: 'baseline', seconds: 3600 }],
        languages: [{ name: 'TypeScript', seconds: 3600 }],
        editors: [{ name: 'VS Code', seconds: 3600 }],
        categories: [{ name: 'Coding', seconds: 3600 }]
      },
      [TODAY]: {
        until: 12 * H,
        seconds: 7200,
        spans: [
          { at: 600, seconds: 4500, project: 'baseline' },
          { at: 5400, seconds: 2700, project: 'notes' }
        ],
        projects: [
          { name: 'baseline', seconds: 4500 },
          { name: 'notes', seconds: 2700 }
        ],
        languages: [
          { name: 'TypeScript', seconds: 5400 },
          { name: 'Dart', seconds: 1800 }
        ],
        editors: [{ name: 'VS Code', seconds: 7200 }],
        categories: [{ name: 'Coding', seconds: 7200 }]
      }
    })
  })
})
