import { describe, expect, it } from 'vitest'
import { answersOf } from '../../app/utils/answers'

/** Questions to a server that answers when the test says so. */
function server() {
  const waiting: { answer: (list: string) => void, fail: () => void }[] = []
  const ask = () => new Promise<string>((resolve, reject) => waiting.push({ answer: resolve, fail: () => reject(new Error('no answer')) }))
  return { waiting, ask }
}
const soon = () => new Promise(resolve => setTimeout(resolve))

describe('the answers for a list kept on the device', () => {
  it('are taken as they come when nothing happens meanwhile', async () => {
    const { waiting, ask } = server()
    const list = answersOf<string>()
    list.changed()
    const first = list.ask(ask)
    waiting[0]!.answer('old')
    await expect(first).resolves.toBe('old')
    expect(waiting).toHaveLength(1)
  })

  it('are asked for again when something was changed here while they were on their way', async () => {
    const { waiting, ask } = server()
    const list = answersOf<string>()
    const first = list.ask(ask)
    list.changed()
    waiting[0]!.answer('before the change')
    await soon()
    expect(waiting).toHaveLength(2)
    waiting[1]!.answer('after it')
    await expect(first).resolves.toBe('after it')
  })

  it('are those to the last question, whichever comes first', async () => {
    const { waiting, ask } = server()
    const list = answersOf<string>()
    const [first, second] = [list.ask(ask), list.ask(ask)]
    waiting[1]!.answer('of today')
    await expect(second).resolves.toBe('of today')
    waiting[0]!.answer('of yesterday')
    await expect(first).resolves.toBe('of today')
  })

  it('fail only when the last one does', async () => {
    const { waiting, ask } = server()
    const list = answersOf<string>()
    const [first, second] = [list.ask(ask), list.ask(ask)]
    waiting[0]!.fail()
    waiting[1]!.answer('here')
    await expect(Promise.all([first, second])).resolves.toEqual(['here', 'here'])
    const third = list.ask(ask)
    waiting[2]!.fail()
    await expect(third).rejects.toThrow('no answer')
  })
})
