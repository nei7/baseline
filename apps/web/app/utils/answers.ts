/**
 * The answers of the server for one list that is kept here. One may be out of date when it comes:
 * something was changed here while it was on its way, and it would undo that on the screen, so the
 * server is asked again. Or the same was asked once more meanwhile: then the later answer is the
 * one for both.
 */
export function answersOf<Answer>() {
  let changes = 0
  let asked = 0
  let last: Promise<Answer>

  function ask(question: () => Promise<Answer>): Promise<Answer> {
    const mine = ++asked
    last = (async () => {
      for (;;) {
        const before = changes
        try {
          const answer = await question()
          if (mine === asked && changes === before) return answer
        } catch (error) {
          if (mine === asked) throw error
        }
        if (mine !== asked) return last
      }
    })()
    return last
  }

  return {
    ask,
    /** Something of the list was changed here, and the server has it. */
    changed: () => void changes++
  }
}
