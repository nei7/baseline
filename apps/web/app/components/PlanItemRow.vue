<script setup lang="ts">
import { type LocalDate, type PlannerItem, addDays } from '@baseline/shared'
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * One task or event on a list of the plan. A task is ticked off with the round button; a tap on
 * the words opens the form; moving it to another day is behind the menu.
 */
const props = defineProps<{
  item: PlannerItem
  /** The day the row is shown under: a repeating event is shown on days other than its first. */
  date?: LocalDate | null
  /** Show the day the task is planned for, on lists that are not grouped by day. */
  showDate?: boolean
}>()

const { t, d } = useI18n()
const store = usePlannerStore()
const today = useTodayStore()
const dialogs = usePlanDialogs()

const isTask = computed(() => props.item.kind === 'task')
const done = computed(() => props.item.doneDate !== null)

const details = computed(() => {
  const { item } = props
  const parts: string[] = []
  if (props.showDate && item.date) parts.push(d(new Date(`${item.date}T12:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' }))
  const hours = timeRange(item)
  if (hours) parts.push(hours)
  else if (item.durationMin !== null) parts.push(t('plan.row.about', { time: formatMinutes(item.durationMin) }))
  if (item.repeat) parts.push(repeatText(item.repeat, t))
  if (isTask.value && item.priority !== 'normal') parts.push(t(`plan.priority.${item.priority}`))
  if (item.energy) parts.push(t(`plan.energyShort.${item.energy}`))
  return parts.join(' · ')
})

/** What was expected of an activity and how it was, once both are known. */
const outcome = computed(() => {
  const activity = props.item.activity
  if (!activity || activity.gotPleasure === null || activity.expectPleasure === null) return null
  return t('plan.activity.outcome', { expected: activity.expectPleasure, got: activity.gotPleasure })
})

const menu = computed<DropdownMenuItem[][]>(() => {
  const { item } = props
  const now = today.currentDate()
  const moves: DropdownMenuItem[] = []
  if (isTask.value && !done.value) {
    if (item.date !== now) moves.push({ label: t('plan.row.toToday'), icon: 'i-lucide-sun', onSelect: () => void store.moveTo(item, now) })
    if (item.date !== addDays(now, 1)) moves.push({ label: t('plan.row.toTomorrow'), icon: 'i-lucide-sunrise', onSelect: () => void store.moveTo(item, addDays(now, 1)) })
    if (item.date !== null) moves.push({ label: t('plan.row.toInbox'), icon: 'i-lucide-inbox', onSelect: () => void store.moveTo(item, null) })
  }
  return [
    [{ label: t('plan.row.edit'), icon: 'i-lucide-pencil', onSelect: () => dialogs.edit(item) }, ...moves],
    [{ label: t('plan.row.remove'), icon: 'i-lucide-trash-2', onSelect: () => void store.remove(item.id) }]
  ]
})
</script>

<template>
  <li class="flex items-center gap-3 py-2.5">
    <button
      v-if="isTask"
      type="button"
      :aria-label="done ? t('plan.row.undoNamed', { title: item.title }) : t('plan.row.doNamed', { title: item.title })"
      :aria-pressed="done"
      class="flex size-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
      :class="done ? 'border-primary bg-primary text-inverted' : 'border-accented text-transparent hover:border-primary'"
      @click="dialogs.toggle(item)"
    >
      <UIcon
        name="i-lucide-check"
        class="size-5"
      />
    </button>
    <!-- An event is not ticked off: its place on the line is a mark, not a button. -->
    <span
      v-else
      class="flex size-11 shrink-0 items-center justify-center text-muted"
      aria-hidden="true"
    >
      <UIcon
        name="i-lucide-calendar"
        class="size-5"
      />
    </span>

    <button
      type="button"
      class="min-w-0 flex-1 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
      :aria-label="t('plan.row.open', { title: item.title })"
      @click="dialogs.edit(item)"
    >
      <span
        class="block truncate font-medium text-highlighted"
        :class="{ 'text-muted line-through decoration-1': done }"
      >{{ item.title }}</span>
      <span
        v-if="details"
        class="mt-0.5 block truncate text-sm text-muted tabular-nums"
      >{{ details }}</span>
      <span
        v-if="outcome"
        class="mt-0.5 block truncate text-sm text-muted tabular-nums"
      >{{ outcome }}</span>
    </button>

    <UDropdownMenu
      :items="menu"
      :content="{ align: 'end' }"
    >
      <UButton
        icon="i-lucide-ellipsis-vertical"
        color="neutral"
        variant="ghost"
        :aria-label="t('plan.row.more', { title: item.title })"
      />
    </UDropdownMenu>
  </li>
</template>
