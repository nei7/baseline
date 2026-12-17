<script setup lang="ts">
import { REMINDERS, type ReminderKind } from '@baseline/shared'

/** Reminders: which, when, and whether this device gets them. All of them are off until asked for. */
const { t } = useI18n()
const toast = useToast()
const { reminders, here, load, save, switchOn, switchOff, test } = usePush()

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

const allow = () =>
  attempt(async () => {
    if (!(await switchOn())) toast.add({ title: t('reminders.denied'), description: t('reminders.deniedBody'), icon: 'i-lucide-bell-off' })
  })

const tryOut = () =>
  attempt(async () => {
    const sent = await test()
    if (sent === 0) toast.add({ title: t('reminders.failed'), color: 'error' })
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
      v-if="reminders && !reminders.publicKey"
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
      </ul>

      <div class="mt-5 border-t border-default pt-4">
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
      </div>
    </template>
  </UCard>
</template>
