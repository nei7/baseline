<script setup lang="ts">
import type { Profile } from '@baseline/shared'

const { t } = useI18n()
const toast = useToast()
const session = useSessionStore()
const { $pwa } = useNuxtApp()

useHead({ title: () => `${t('settings.title')} · ${t('app.name')}` })

const saving = ref(false)

async function saveProfile(profile: Profile) {
  saving.value = true
  try {
    await session.saveProfile(profile)
    toast.add({ title: t('profile.saved'), icon: 'i-lucide-check' })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const signingOut = ref(false)

async function signOut() {
  signingOut.value = true
  try {
    await session.signOut()
    await navigateTo('/login', { replace: true })
  } catch (error) {
    toast.add({ title: t(error instanceof AuthError ? error.messageKey : 'errors.unknown'), color: 'error' })
  } finally {
    signingOut.value = false
  }
}

const version = useRuntimeConfig().public.version
</script>

<template>
  <div>
    <PageHeader :title="t('settings.title')" />

    <div class="grid gap-6">
      <UCard>
        <template #header>
          <h2 class="font-medium text-highlighted">
            {{ t('settings.profile') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('settings.profileHint') }}
          </p>
        </template>
        <ProfileForm
          :initial="session.me?.profile"
          :submit-label="t('common.save')"
          :loading="saving"
          @submit="saveProfile"
        />
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="font-medium text-highlighted">
              {{ t('settings.appearance') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('settings.appearanceHint') }}
            </p>
          </div>
          <UColorModeSelect
            :aria-label="t('settings.theme')"
            class="w-36 shrink-0"
          />
        </div>
      </UCard>

      <InvitesCard />

      <UCard v-if="$pwa?.showInstallPrompt && !$pwa?.isPWAInstalled">
        <div class="flex items-center justify-between gap-4">
          <div>
            <h2 class="font-medium text-highlighted">
              {{ t('settings.install') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('settings.installHint') }}
            </p>
          </div>
          <UButton
            :label="t('settings.install')"
            icon="i-lucide-download"
            variant="soft"
            class="shrink-0"
            @click="$pwa?.install()"
          />
        </div>
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-4">
          <div class="min-w-0">
            <h2 class="font-medium text-highlighted">
              {{ t('settings.account') }}
            </h2>
            <p class="mt-1 truncate text-sm text-muted">
              {{ t('settings.signedInAs', { email: session.me?.user.email }) }}
            </p>
          </div>
          <UButton
            :label="t('nav.signOut')"
            icon="i-lucide-log-out"
            color="neutral"
            variant="outline"
            :loading="signingOut"
            class="shrink-0"
            @click="signOut"
          />
        </div>
      </UCard>

      <p class="text-center text-sm text-dimmed">
        {{ t('app.name') }} · {{ t('settings.version', { version }) }}
      </p>
    </div>
  </div>
</template>
