<script setup lang="ts">
import type { Profile } from '@baseline/shared'

definePageMeta({ layout: 'auth' })

const { t } = useI18n()
const toast = useToast()
const session = useSessionStore()

useHead({ title: () => `${t('onboarding.title')} · ${t('app.name')}` })

const pending = ref(false)
const errorKey = ref<string | null>(null)

async function onSubmit(profile: Profile) {
  pending.value = true
  errorKey.value = null
  try {
    await session.saveProfile(profile)
    toast.add({ title: t('onboarding.done'), icon: 'i-lucide-sparkles' })
    await navigateTo('/', { replace: true })
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UCard>
    <h1 class="text-xl font-semibold text-highlighted">
      {{ t('onboarding.title') }}
    </h1>
    <p class="mt-1 mb-6 text-sm text-muted">
      {{ t('onboarding.subtitle') }}
    </p>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="t(errorKey)"
      class="mb-5"
    />

    <ProfileForm
      :suggested-name="session.me?.user.name"
      :submit-label="t('onboarding.submit')"
      :loading="pending"
      @submit="onSubmit"
    />
  </UCard>
</template>
