import type { LocalDate, PlannerItem, PlannerItemInput, PlannerKind } from '@baseline/shared'

/** The item in the form: a new one has no id yet. */
interface Editing {
  id: string | null
  input: PlannerItemInput
}

// One form and one "how was it" window for the whole app, opened from any list of the plan.
const editing = ref<Editing | null>(null)
const rating = ref<PlannerItem | null>(null)

/**
 * Opening the windows of the plan from wherever an item is shown: the lists, the calendar, the
 * first screen. The windows themselves are in the layout, once.
 */
export function usePlanDialogs() {
  const store = usePlannerStore()
  const today = useTodayStore()

  /** Opens the form for a new item; a task for today unless said otherwise. */
  function create(kind: PlannerKind = 'task', date: LocalDate | null = today.currentDate(), title = '') {
    editing.value = { id: null, input: { ...newPlanInput(kind, date), title } }
  }

  function edit(item: PlannerItem) {
    editing.value = { id: item.id, input: planInput(item) }
  }

  /** Ticks a task off or opens it again. An activity done is then asked how it was. */
  function toggle(item: PlannerItem) {
    const done = item.doneDate === null
    if (done && item.activity) rating.value = item
    void store.setDone(item, done)
  }

  return { editing, rating, create, edit, toggle }
}
