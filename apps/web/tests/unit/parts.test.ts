import { afterEach, describe, expect, it, vi } from 'vitest'
import { partsOf } from '../../app/utils/parts'

/** A server whose answers come when the test lets them. */
function waiting() {
  const asked: { question: string, offset: number, signal: AbortSignal, answer: (ids: string[], total: number) => void, fail: () => void }[] = []
  const parts = partsOf<string, { id: string }>((question, offset, signal) => new Promise((resolve, reject) => {
    asked.push({ question, offset, signal, answer: (ids, total) => resolve({ items: ids.map(id => ({ id })), total, elsewhere: Object.fromEntries(ids.map(id => [id, 3])) }), fail: () => reject(new Error('no signal')) })
    signal.addEventListener('abort', () => reject(new Error('aborted')))
  }))
  return { asked, parts }
}

describe('a long list, part by part', () => {
  afterEach(() => void vi.useRealTimers())

  it('grows from where the last part ended until there is nothing more', async () => {
    const { asked, parts } = waiting()
    const first = parts.first('milk')
    asked[0]!.answer(['a', 'b'], 5)
    const one = await first
    expect(one).toEqual({ items: [{ id: 'a' }, { id: 'b' }], given: 2, total: 5, elsewhere: { a: 3, b: 3 }, whole: false })
    const second = parts.next('milk', one!)
    // The list changed meanwhile, and "b" was moved on by a new one.
    asked[1]!.answer(['b', 'c'], 6)
    const two = await second
    expect([asked[1]!.offset, two]).toEqual([2, { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], given: 4, total: 6, elsewhere: { a: 3, b: 3, c: 3 }, whole: false }])
    const third = parts.next('milk', two!)
    asked[2]!.answer(['d', 'e'], 6)
    expect(await third).toMatchObject({ given: 6, whole: true })
  })

  it('has an end even where the server counts more than it gives', async () => {
    const { asked, parts } = waiting()
    const first = parts.first('milk')
    asked[0]!.answer([], 3)
    expect(await first).toEqual({ items: [], given: 0, total: 3, elsewhere: {}, whole: true })
  })

  it('forgets what was asked before, whichever answer comes first', async () => {
    const { asked, parts } = waiting()
    const early = parts.first('mi')
    const late = parts.first('milk')
    expect(asked[0]!.signal.aborted).toBe(true)
    asked[1]!.answer(['a'], 1)
    asked[0]!.answer(['x'], 1)
    expect([await early, await late]).toEqual([null, { items: [{ id: 'a' }], given: 1, total: 1, elsewhere: { a: 3 }, whole: true }])
    // Nor does more of a list come after another one was asked for.
    const more = parts.next('mi', { items: [], given: 2, total: 9, elsewhere: {}, whole: false })
    const other = parts.first('butter')
    asked[3]!.answer([], 0)
    expect([await more, (await other)?.total]).toEqual([null, 0])
  })

  it('tells when the last question got no answer, and does not wait for ever', async () => {
    vi.useFakeTimers()
    const { asked, parts } = waiting()
    const lost = parts.first('milk')
    asked[0]!.fail()
    await expect(lost).rejects.toThrow('no signal')
    const endless = parts.first('milk')
    vi.advanceTimersByTime(20_000)
    await expect(endless).rejects.toThrow('aborted')
    const left = parts.first('milk')
    parts.stop()
    expect(await left).toBeNull()
  })
})
