<script setup lang="ts">
import { PASSWORD_MIN_LENGTH } from '@baseline/shared'

/** The account: a copy of everything in it, a new password, and leaving for good. */
const emit = defineEmits<{ deleted: [] }>()

const { t } = useI18n()
const toast = useToast()
const api = useApi()

// ---- a new password ---------------------------------------------------------------------------

const changing = ref(false)
const passwords = reactive({ current: '', next: '' })
const busy = ref(false)
const problem = ref<string | null>(null)

const open = (which: 'changing' | 'leaving') => {
  Object.assign(passwords, { current: '', next: '' })
  problem.value = null
  if (which === 'changing') changing.value = true
  else leaving.value = true
}

async function change() {
  if (passwords.next.length < PASSWORD_MIN_LENGTH) {
    problem.value = t('auth.register.passwordTooShort', { min: PASSWORD_MIN_LENGTH })
    return
  }
  busy.value = true
  try {
    await authApi.changePassword(passwords.current, passwords.next)
    changing.value = false
    toast.add({ title: t('account.password.changed'), icon: 'i-lucide-check' })
  } catch (error) {
    problem.value = t(error instanceof AuthError ? error.messageKey : 'errors.unknown')
  } finally {
    busy.value = false
  }
}

// ---- leaving ----------------------------------------------------------------------------------

const leaving = ref(false)

async function leave() {
  busy.value = true
  try {
    await unwrap(api.POST('/api/v1/me/delete', { body: { password: passwords.current } }))
    leaving.value = false
    emit('deleted')
  } catch (error) {
    problem.value = t(error instanceof ApiProblem && error.code === 'forbidden' ? 'account.wrongPassword' : problemMessageKey(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('account.title')"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('account.title') }}
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ t('account.lead') }}
    </p>
    <div class="mt-4 flex flex-wrap gap-2">
      <!-- A plain link: the browser saves the file itself, also in the installed app. -->
      <UButton
        href="/api/v1/me/export"
        external
        download
        :label="t('account.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
      />
      <UButton
        :label="t('account.password.change')"
        icon="i-lucide-key-round"
        color="neutral"
        variant="outline"
        @click="open('changing')"
      />
      <UButton
        :label="t('account.delete.open')"
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        @click="open('leaving')"
      />
    </div>

    <UModal
      v-model:open="changing"
      :title="t('account.password.change')"
      :description="t('account.password.lead')"
    >
      <template #body>
        <form
          class="grid gap-4"
          @submit.prevent="change"
        >
          <UFormField :label="t('account.password.current')">
            <UInput
              v-model="passwords.current"
              type="password"
              autocomplete="current-password"
              class="w-full"
            />
          </UFormField>
          <UFormField
            :label="t('account.password.next')"
            :help="t('auth.register.passwordHint', { min: PASSWORD_MIN_LENGTH })"
          >
            <UInput
              v-model="passwords.next"
              type="password"
              autocomplete="new-password"
              class="w-full"
            />
          </UFormField>
          <UAlert
            v-if="problem"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />
          <UButton
            type="submit"
            :label="t('common.save')"
            :loading="busy"
            :disabled="passwords.current === '' || passwords.next === ''"
            class="justify-self-end"
          />
        </form>
      </template>
    </UModal>

    <UModal
      v-model:open="leaving"
      :title="t('account.delete.title')"
      :description="t('account.delete.body')"
    >
      <template #body>
        <form
          class="grid gap-4"
          @submit.prevent="leave"
        >
          <UFormField :label="t('account.delete.password')">
            <UInput
              v-model="passwords.current"
              type="password"
              autocomplete="current-password"
              class="w-full"
            />
          </UFormField>
          <UAlert
            v-if="problem"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="leaving = false"
            />
            <UButton
              type="submit"
              :label="t('account.delete.confirm')"
              color="error"
              :loading="busy"
              :disabled="passwords.current === ''"
            />
          </div>
        </form>
      </template>
    </UModal>
  </UCard>
</template>
