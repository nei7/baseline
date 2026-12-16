<script setup lang="ts">
import { PASSWORD_MIN_LENGTH } from '@baseline/shared'
import type { FormSubmitEvent } from '@nuxt/ui'
import { z } from 'zod'

definePageMeta({ layout: 'auth', public: true, guestOnly: true })

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()

useHead({ title: () => `${t('auth.register.title')} · ${t('app.name')}` })

const token = typeof route.query.invite === 'string' ? route.query.invite : ''

/** checking -> the form, or one of the two dead ends. */
const phase = ref<'checking' | 'ready' | 'invalid' | 'missing' | 'failed'>(token === '' ? 'missing' : 'checking')
/** Set when the invitation is for one address: the field is filled in and locked. */
const lockedEmail = ref<string | null>(null)

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.email(),
  password: z.string().min(PASSWORD_MIN_LENGTH)
})
type Registration = z.output<typeof schema>

const state = reactive<Partial<Registration>>({ name: '', email: '', password: '' })
const pending = ref(false)
const errorKey = ref<string | null>(null)

async function checkInvite() {
  phase.value = 'checking'
  try {
    const check = await unwrap(useApi().GET('/api/v1/invites/check', { params: { query: { token } } }))
    if (!check.valid) {
      phase.value = 'invalid'
      return
    }
    lockedEmail.value = check.email
    if (check.email) state.email = check.email
    phase.value = 'ready'
  } catch {
    phase.value = 'failed'
  }
}

if (token !== '') void checkInvite()

async function onSubmit(event: FormSubmitEvent<Registration>) {
  pending.value = true
  errorKey.value = null
  try {
    await session.signUp(event.data, token)
    await navigateTo('/onboarding', { replace: true })
  } catch (error) {
    errorKey.value = error instanceof AuthError ? error.messageKey : problemMessageKey(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UCard>
    <template v-if="phase === 'ready'">
      <h1 class="text-xl font-semibold text-highlighted">
        {{ t('auth.register.title') }}
      </h1>
      <p class="mt-1 text-sm text-muted">
        {{ t('auth.register.subtitle') }}
      </p>

      <UForm
        :schema="schema"
        :state="state"
        class="mt-6 grid gap-4"
        @submit="onSubmit"
      >
        <UFormField
          name="name"
          :label="t('auth.register.name')"
          :help="t('auth.register.nameHint')"
        >
          <UInput
            v-model="state.name"
            autocomplete="given-name"
            autofocus
            class="w-full"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('auth.register.email')"
          :help="lockedEmail ? t('auth.register.emailLocked') : undefined"
        >
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="username"
            :readonly="lockedEmail !== null"
            class="w-full"
          />
        </UFormField>
        <UFormField
          name="password"
          :label="t('auth.register.password')"
          :help="t('auth.register.passwordHint', { min: PASSWORD_MIN_LENGTH })"
        >
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="new-password"
            class="w-full"
          />
        </UFormField>

        <UAlert
          v-if="errorKey"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t(errorKey, { min: PASSWORD_MIN_LENGTH })"
        />

        <UButton
          type="submit"
          :label="t('auth.register.submit')"
          :loading="pending"
          size="lg"
          block
        />
      </UForm>
    </template>

    <p
      v-else-if="phase === 'checking'"
      class="flex items-center gap-2 text-sm text-muted"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-4 animate-spin"
      />
      {{ t('auth.register.checking') }}
    </p>

    <template v-else-if="phase === 'failed'">
      <h1 class="text-xl font-semibold text-highlighted">
        {{ t('errors.offlineTitle') }}
      </h1>
      <p class="mt-2 text-sm text-muted">
        {{ t('errors.offlineBody') }}
      </p>
      <UButton
        :label="t('common.retry')"
        icon="i-lucide-rotate-cw"
        class="mt-6"
        @click="checkInvite"
      />
    </template>

    <template v-else>
      <h1 class="text-xl font-semibold text-highlighted">
        {{ phase === 'invalid' ? t('auth.register.invalidTitle') : t('auth.register.missingTitle') }}
      </h1>
      <p class="mt-2 text-sm text-muted">
        {{ phase === 'invalid' ? t('auth.register.invalidBody') : t('auth.register.missingBody') }}
      </p>
    </template>

    <template #footer>
      <UButton
        to="/login"
        :label="t('auth.register.toLogin')"
        color="neutral"
        variant="link"
        class="px-0"
      />
    </template>
  </UCard>
</template>
