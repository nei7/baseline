<script setup lang="ts">
import type { Profile } from '@baseline/shared'
import { deleteLocalDb } from '~/offline/db'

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
const outbox = useOutbox()
const today = useTodayStore()
const training = useTrainingStore()
const mind = useMindStore()
const nights = useNightsStore()
const signals = useSignalsStore()
const time = useTimeStore()
const scores = useScoresStore()
const aims = useAimsStore()
const nutrition = useNutritionStore()
const planner = usePlannerStore()
const recipes = useRecipesStore()
const shopping = useShoppingStore()
const mealPlans = useMealPlansStore()
const shops = useShopsStore()
const offers = useOffersStore()
const prices = usePricesStore()
const products = useProductsStore()
const shelf = useShelfStore()
const meals = useMealsStore()
const assistant = useAssistantStore()
const connections = useConnectionsStore()
const progress = useProgressStore()
/** Shown when changes are still waiting to be sent: logging out would lose them. */
const confirmingSignOut = ref(false)

/** Nothing of this person stays on the device for whoever logs in next. */
async function leaveNothing(userId: string | undefined) {
  today.reset()
  training.reset()
  mind.reset()
  nights.reset()
  signals.reset()
  time.reset()
  scores.reset()
  aims.reset()
  nutrition.reset()
  planner.reset()
  recipes.reset()
  shopping.reset()
  mealPlans.reset()
  shops.reset()
  offers.reset()
  prices.reset()
  products.reset()
  shelf.reset()
  meals.reset()
  assistant.reset()
  connections.reset()
  progress.reset()
  useRestTimer().stop()
  useSetTimer().drop()
  useKitchenTimers().stopAll()
  if (userId) await deleteLocalDb(userId)
  await navigateTo('/login', { replace: true })
}

/** The account is gone on the server; here goes what this device kept of it. */
async function onDeleted() {
  const userId = session.me?.user.id
  session.forget()
  await leaveNothing(userId)
  toast.add({ title: t('account.delete.done'), icon: 'i-lucide-check' })
}

async function signOut(force = false) {
  if (!force && outbox.pending.value > 0 && !(await outbox.flush())) {
    confirmingSignOut.value = true
    return
  }
  confirmingSignOut.value = false
  signingOut.value = true
  try {
    // Without a connection logging out fails anyway; with one, this browser stops getting reminders.
    await forgetThisDevice().catch(() => undefined)
    const userId = session.me?.user.id
    await session.signOut()
    await leaveNothing(userId)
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

      <RemindersCard />

      <TrackersCard />

      <CodingCard />

      <ConnectionsCard />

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
            @click="signOut()"
          />
        </div>
        <UAlert
          v-if="confirmingSignOut"
          color="warning"
          variant="subtle"
          icon="i-lucide-cloud-off"
          :title="t('settings.signOutPending')"
          :actions="[
            { label: t('common.cancel'), color: 'neutral', variant: 'outline', onClick: () => { confirmingSignOut = false } },
            { label: t('settings.signOutAnyway'), color: 'warning', onClick: () => void signOut(true) }
          ]"
          class="mt-4"
        />
      </UCard>

      <AccountCard @deleted="onDeleted" />

      <p class="text-center text-sm text-dimmed">
        {{ t('app.name') }} · {{ t('settings.version', { version }) }}
      </p>
    </div>
  </div>
</template>
