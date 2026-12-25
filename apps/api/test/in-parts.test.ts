/** Long work done a little at a time. */
import { expect, it } from 'vitest'
import { eachInParts } from '../src/in-parts'

const busyFor = (ms: number) => {
  for (const until = performance.now() + ms; performance.now() < until; );
}

it('goes through all in their order, and lets others in between', async () => {
  const done: number[] = []
  let letIn = 0
  const others = setInterval(() => letIn++, 1)
  await eachInParts([1, 2, 3, 4, 5, 6], (item) => {
    busyFor(15)
    done.push(item)
  })
  clearInterval(others)
  expect(done).toEqual([1, 2, 3, 4, 5, 6])
  expect(letIn).toBeGreaterThanOrEqual(2)
})
