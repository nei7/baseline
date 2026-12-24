<script setup lang="ts">
import { CodingLinkInputSchema } from '@baseline/shared'

/**
 * The link with WakaTime, which counts the time spent in an editor. The person pastes a token of
 * their own account; the server keeps it sealed and reads the days with it, and nothing ever shows
 * it again. Here is also how the last reading went, and the way to undo the link, with or without
 * the days that were read.
 */
const { t, d } = useI18n()
const toast = useToast()
const store = useTimeStore()
const today = useTodayStore()
const momentText = useMomentText()

const failed = ref(false)
async function load() {
  failed.value = !(await store.loadLink())
}
onMounted(() => void load())

/**
 * The first answer after a link is not the last word: the server goes on reading, the hours of the
 * days first and then older days, a week a minute. So a link is asked about again as often, and
 * whenever the person comes back to the page.
 */
const LOOK_AGAIN_MS = 60_000
useIntervalFn(() => {
  if (store.link?.linked && !document.hidden) void store.loadLink()
}, LOOK_AGAIN_MS)
useEventListener(document, 'visibilitychange', () => {
  if (!document.hidden) void load()
})

const dayText = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: yearSaid(date, today.currentDate()), timeZone: 'UTC' })

/** The days there is any coding for: one, or from when to when. null: none. */
const days = computed(() => {
  const { days: n, firstDay, lastDay } = store.link ?? { days: 0, firstDay: null, lastDay: null }
  if (n === 0 || !firstDay || !lastDay) return null
  return n === 1 ? t('coding.state.oneDay', { day: dayText(firstDay) }) : t('coding.state.days', { n, first: dayText(firstDay), last: dayText(lastDay) })
})

/** How the link stands, a line for each thing. Somebody who never linked it has nothing to be told. */
const state = computed(() => {
  const link = store.link
  if (!link) return []
  if (!link.linked) return days.value ? [t('coding.state.off'), days.value] : []
  return [
    [t('coding.state.on'), link.lastAt ? t('coding.state.read', { when: momentText(link.lastAt) }) : t('coding.state.never')].join(' '),
    days.value ?? t('coding.state.noDays'),
    ...(link.hours ? [] : [t('coding.noHours')])
  ]
})
const problemText = computed(() => {
  const key = problemKey(store.link?.problem ?? null)
  return key && t(key)
})

// ---- reading now --------------------------------------------------------------------------------

const refreshing = ref(false)

async function refresh() {
  refreshing.value = true
  try {
    const { problem: why } = await store.refresh()
    // What went wrong with the reading itself is in the link, and the card says it.
    if (why === null) toast.add({ title: t('coding.refresh.done'), icon: 'i-lucide-check' })
  } catch (error) {
    // Asked for again too soon is no failure: the days were read a moment ago.
    if (error instanceof ApiProblem && error.code === 'rate_limited') toast.add({ title: t('coding.refresh.wait') })
    else toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    refreshing.value = false
  }
}

// ---- the dialog ---------------------------------------------------------------------------------

/** Pasting a token, undoing the link, or removing the days that stayed after it was undone. */
type Step = 'link' | 'unlink' | 'forget'

const open = ref(false)
const step = ref<Step>('link')
const token = ref('')
const withDays = ref(false)
const busy = ref(false)
/** What went wrong with the last try, and under it what that means for the person. */
const problem = ref<{ title: string, description?: string } | null>(null)

function show(next: Step) {
  step.value = next
  token.value = ''
  withDays.value = false
  problem.value = null
  open.value = true
}

const heading = computed(() => {
  if (step.value === 'link') return { title: store.link?.linked ? t('coding.link.changeTitle') : t('coding.link.title'), description: t('coding.how'), submit: t('coding.link.submit') }
  if (step.value === 'unlink') return { title: t('coding.unlink.title'), description: t('coding.unlink.lead'), submit: t('coding.unlink.submit') }
  return { title: t('coding.forget.title'), description: t('coding.forget.lead'), submit: t('coding.forget.submit') }
})
/** A token the server would not even try is not sent. */
const sendable = computed(() => CodingLinkInputSchema.safeParse({ token: token.value }).success)

async function attempt(action: () => Promise<void>) {
  busy.value = true
  problem.value = null
  try {
    await action()
  } catch (error) {
    problem.value = { title: t(problemMessageKey(error)) }
  } finally {
    busy.value = false
  }
}

const link = () =>
  attempt(async () => {
    const answer = await store.saveToken(token.value.trim())
    const why = refusalKey(answer.problem)
    if (why) {
      // What the answer says is about the token that was pasted, not about the link: the card behind the dialog stays as it was.
      // A link that was there, with nothing wrong at the last look, goes on working with the token it has.
      const works = answer.linked && store.link?.problem === null
      problem.value = { title: t('coding.link.notKept'), description: [t(why), ...(works ? [t('coding.link.stillWorks')] : [])].join(' ') }
      return
    }
    open.value = false
    toast.add({ title: t('coding.link.done'), description: t('coding.link.more'), icon: 'i-lucide-check' })
  })

const unlink = () =>
  attempt(async () => {
    const days = step.value === 'forget' || withDays.value
    await store.unlink(days)
    open.value = false
    toast.add({ title: t(step.value === 'forget' ? 'coding.forget.done' : days ? 'coding.unlink.doneWithDays' : 'coding.unlink.done'), icon: 'i-lucide-check' })
  })
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('coding.title')"
  >
    <div class="flex items-center justify-between gap-4">
      <h2 class="font-medium text-highlighted">
        {{ t('coding.title') }}
      </h2>
      <UButton
        v-if="store.link && !store.link.linked"
        :label="t('coding.link.open')"
        icon="i-lucide-link"
        variant="soft"
        class="shrink-0"
        @click="show('link')"
      />
    </div>
    <!-- Under both, at its full width: it is too long to stand in a column next to the button. -->
    <p class="mt-1 text-sm text-muted">
      {{ t('coding.lead') }} {{ t('coding.sealed') }}
    </p>

    <UAlert
      v-if="!store.link && failed"
      color="error"
      variant="subtle"
      :title="t('coding.failed')"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
      class="mt-4"
    />
    <p
      v-else-if="!store.link"
      class="mt-4 text-sm text-muted"
    >
      {{ t('common.loading') }}
    </p>
    <template v-else>
      <ul
        v-if="state.length > 0"
        class="mt-4 grid gap-1 text-sm text-default"
      >
        <li
          v-for="line in state"
          :key="line"
        >
          {{ line }}
        </li>
      </ul>
      <UAlert
        v-if="problemText"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="problemText"
        class="mt-4"
      />

      <div
        v-if="store.link.linked"
        class="mt-4 flex flex-wrap gap-2"
      >
        <UButton
          :label="t('coding.refresh.label')"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
          :loading="refreshing"
          @click="refresh"
        />
        <UButton
          :label="t('coding.link.change')"
          color="neutral"
          variant="outline"
          @click="show('link')"
        />
        <UButton
          :label="t('coding.unlink.open')"
          color="neutral"
          variant="ghost"
          @click="show('unlink')"
        />
      </div>
      <UButton
        v-else-if="store.link.days > 0"
        :label="t('coding.forget.open')"
        color="neutral"
        variant="link"
        size="sm"
        class="mt-2 -ml-2.5"
        @click="show('forget')"
      />
    </template>

    <UModal
      v-model:open="open"
      :title="heading.title"
      :description="heading.description"
    >
      <template #body>
        <form
          class="grid gap-4"
          @submit.prevent="step === 'link' ? link() : unlink()"
        >
          <UFormField
            v-if="step === 'link'"
            :label="t('coding.link.token')"
          >
            <UInput
              v-model="token"
              type="password"
              autocomplete="off"
              maxlength="300"
              class="w-full"
            />
          </UFormField>
          <UCheckbox
            v-if="step === 'unlink' && store.link && store.link.days > 0"
            v-model="withDays"
            :label="t('coding.unlink.withDays')"
          />
          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            :title="problem.title"
            :description="problem.description"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
            <UButton
              type="submit"
              :label="heading.submit"
              :color="step === 'link' ? 'primary' : 'error'"
              :loading="busy"
              :disabled="step === 'link' && !sendable"
            />
          </div>
        </form>
      </template>
    </UModal>
  </UCard>
</template>
