<script setup lang="ts">
import { REMINDERS, type ReminderKind } from '@baseline/shared'

/** Reminders: which, when, and whether this device gets them. All of them are off until asked for. */
const { t } = useI18n()
const toast = useToast()
const { reminders, here, load, save, switchOn, switchOff, test, saveMail, testMail, saveHabits } = usePush()

const supported = ref(true)
const busy = ref(false)

onMounted(() => {
  supported.value = pushSupported()
  void load().catch(() => undefined)
})

/** Where the hour stands when a reminder is first switched on. */
const FIRST: Record<ReminderKind, string> = { plan: '08:00', workout: '16:00', checkin: '20:30' }

async function attempt(action: () => Promise<unknown>) {
  busy.value = true
  try {
    await action()
  } catch (error) {
    toast.add({ title: t(error instanceof ApiProblem ? problemMessageKey(error) : 'reminders.failed'), color: 'error' })
  } finally {
    busy.value = false
  }
}

const set = (kind: ReminderKind, time: string | null) =>
  attempt(async () => {
    if (reminders.value) await save({ ...reminders.value.settings, [kind]: time })
  })

/**
 * Names are asked for apart, each time. The switch of the habits never brings them back with it:
 * a name on a locked screen is something to agree to with the warning in front of one's eyes.
 */
const setHabits = (on: boolean) => attempt(() => saveHabits({ on, names: false }))
const setNames = (names: boolean) => attempt(() => saveHabits({ on: true, names }))

const allow = () =>
  attempt(async () => {
    if (!(await switchOn())) toast.add({ title: t('reminders.denied'), description: t('reminders.deniedBody'), icon: 'i-lucide-bell-off' })
  })

const tryOut = () =>
  attempt(async () => {
    const sent = await test()
    if (sent === 0) toast.add({ title: t('reminders.failed'), color: 'error' })
  })

const tryMail = () =>
  attempt(async () => {
    if ((await testMail()) === 0) toast.add({ title: t('reminders.mail.failed'), color: 'error' })
    else toast.add({ title: t('reminders.mail.sent'), description: t('reminders.mail.sentBody'), icon: 'i-lucide-mail-check' })
  })
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('reminders.title')"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('reminders.title') }}
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ t('reminders.lead') }}
    </p>

    <p
      v-if="reminders && !reminders.publicKey && !reminders.mail"
      class="mt-3 text-sm text-muted"
    >
      {{ t('reminders.noServer') }}
    </p>
    <template v-else-if="reminders">
      <ul class="mt-4 grid gap-4">
        <li
          v-for="kind in REMINDERS"
          :key="kind"
          class="flex items-center justify-between gap-3"
        >
          <USwitch
            :model-value="reminders.settings[kind] !== null"
            :label="t(`reminders.kinds.${kind}.name`)"
            :description="t(`reminders.kinds.${kind}.when`)"
            :disabled="busy"
            @update:model-value="set(kind, $event ? FIRST[kind] : null)"
          />
          <UInput
            v-if="reminders.settings[kind] !== null"
            type="time"
            :model-value="reminders.settings[kind] ?? ''"
            :aria-label="t('reminders.hour', { name: t(`reminders.kinds.${kind}.name`) })"
            class="w-32 shrink-0"
            @change="set(kind, ($event.target as HTMLInputElement).value.slice(0, 5) || FIRST[kind])"
          />
        </li>
        <!-- Notifications alone: a server that sends only e-mails has nothing to send these with. -->
        <template v-if="reminders.publicKey">
          <li>
            <USwitch
              :model-value="reminders.habits.on"
              :label="t('reminders.habits.name')"
              :description="t('reminders.habits.when')"
              :disabled="busy"
              @update:model-value="setHabits"
            />
          </li>
          <li
            v-if="reminders.habits.on"
            class="ml-4 border-l border-default pl-4"
          >
            <USwitch
              :model-value="reminders.habits.names"
              :label="t('reminders.habits.names')"
              :description="t('reminders.habits.namesWarning')"
              :disabled="busy"
              @update:model-value="setNames"
            />
          </li>
        </template>
      </ul>

      <div
        v-if="reminders.publicKey"
        class="mt-5 border-t border-default pt-4"
      >
        <p
          v-if="!supported"
          class="text-sm text-muted"
        >
          {{ t('reminders.unsupported') }}
        </p>
        <div
          v-else-if="here"
          class="flex flex-wrap items-center gap-2"
        >
          <p class="mr-auto text-sm text-default">
            {{ t('reminders.here') }}
          </p>
          <UButton
            :label="t('reminders.test')"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="busy"
            @click="tryOut"
          />
          <UButton
            :label="t('reminders.switchOff')"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="busy"
            @click="attempt(switchOff)"
          />
        </div>
        <div
          v-else
          class="flex flex-wrap items-center justify-between gap-2"
        >
          <p class="text-sm text-muted">
            {{ t('reminders.notHere') }}
          </p>
          <UButton
            :label="t('reminders.switchOn')"
            icon="i-lucide-bell"
            variant="soft"
            :loading="busy"
            @click="allow"
          />
        </div>
        <p
          v-if="supported"
          class="mt-3 text-sm text-muted"
        >
          {{ t('reminders.buttons') }}
        </p>
      </div>

      <div
        v-if="reminders.mail"
        class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4"
      >
        <USwitch
          :model-value="reminders.mail.on"
          :label="t('reminders.mail.name')"
          :description="t('reminders.mail.what', { address: reminders.mail.address })"
          :disabled="busy"
          @update:model-value="attempt(() => saveMail($event))"
        />
        <UButton
          v-if="reminders.mail.on"
          :label="t('reminders.mail.test')"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="busy"
          @click="tryMail"
        />
      </div>
    </template>
  </UCard>
</template>
