<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { z } from 'zod'

definePageMeta({ layout: 'auth', public: true, guestOnly: true })

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()

useHead({ title: () => `${t('auth.login.title')} · ${t('app.name')}` })

const schema = z.object({
  email: z.email(),
  password: z.string().min(1)
})
type Credentials = z.output<typeof schema>

const state = reactive<Partial<Credentials>>({ email: '', password: '' })
const pending = ref(false)
const errorKey = ref<string | null>(null)

/** Where to go after logging in: only ever a path inside the app. */
function destination(): string {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/'
}

async function onSubmit(event: FormSubmitEvent<Credentials>) {
  pending.value = true
  errorKey.value = null
  try {
    await session.signIn(event.data.email, event.data.password)
    await navigateTo(destination(), { replace: true })
  } catch (error) {
    errorKey.value = error instanceof AuthError ? error.messageKey : problemMessageKey(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UCard>
    <h1 class="text-xl font-semibold text-highlighted">
      {{ t('auth.login.title') }}
    </h1>
    <p class="mt-1 text-sm text-muted">
      {{ t('auth.login.subtitle') }}
    </p>

    <UForm
      :schema="schema"
      :state="state"
      class="mt-6 grid gap-4"
      @submit="onSubmit"
    >
      <UFormField
        name="email"
        :label="t('auth.login.email')"
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="username"
          autofocus
          class="w-full"
        />
      </UFormField>
      <UFormField
        name="password"
        :label="t('auth.login.password')"
      >
        <UInput
          v-model="state.password"
          type="password"
          autocomplete="current-password"
          class="w-full"
        />
      </UFormField>

      <UAlert
        v-if="errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="t(errorKey)"
      />

      <UButton
        type="submit"
        :label="t('auth.login.submit')"
        :loading="pending"
        size="lg"
        block
      />
    </UForm>

    <p class="mt-6 text-sm text-muted">
      {{ t('auth.login.noAccount') }}
    </p>
  </UCard>
</template>
