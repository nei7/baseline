<script setup lang="ts">
import { type CreatedInvite, type Invite, newId } from '@baseline/shared'
import type { FormError } from '@nuxt/ui'
import { useMutation, useQuery, useQueryCache } from '@pinia/colada'
import { z } from 'zod'

/** Invitations: the only way a new account can be created. */
const { t, d } = useI18n()
const toast = useToast()
const api = useApi()
const cache = useQueryCache()

const INVITES_KEY = ['invites']

const { data: invites, error: loadError, isPending } = useQuery({
  key: INVITES_KEY,
  query: () => unwrap(api.GET('/api/v1/invites')).then(list => list.items)
})

const dialogOpen = ref(false)
const form = reactive({ email: '', note: '', validDays: 7 })
/** Set after a successful creation: the one moment the link exists outside the recipient's hands. */
const created = ref<CreatedInvite | null>(null)
const formErrorKey = ref<string | null>(null)

const validDaysItems = computed(() => [1, 3, 7, 14, 30].map(n => ({ label: t('invites.validDaysOption', { n }, n), value: n })))

function openDialog() {
  Object.assign(form, { email: '', note: '', validDays: 7 })
  created.value = null
  formErrorKey.value = null
  dialogOpen.value = true
}

function validate(): FormError[] {
  const email = form.email.trim()
  if (email !== '' && !z.email().safeParse(email).success) return [{ name: 'email', message: t('errors.validation_error') }]
  return []
}

const { mutate: create, asyncStatus: createStatus } = useMutation({
  mutation: () =>
    unwrap(
      api.POST('/api/v1/invites', {
        body: { id: newId(), email: form.email.trim() || null, note: form.note.trim() || null, validDays: form.validDays }
      })
    ),
  onSuccess: (invite) => {
    created.value = invite
  },
  onError: (error) => {
    formErrorKey.value = problemMessageKey(error)
  },
  onSettled: () => cache.invalidateQueries({ key: INVITES_KEY })
})

const { mutate: revoke, variables: revoking } = useMutation({
  mutation: (invite: Invite) => unwrap(api.DELETE('/api/v1/invites/{id}', { params: { path: { id: invite.id } } })),
  onSuccess: () => toast.add({ title: t('invites.revoked'), icon: 'i-lucide-check' }),
  onError: error => toast.add({ title: t(problemMessageKey(error)), color: 'error' }),
  onSettled: () => cache.invalidateQueries({ key: INVITES_KEY })
})

const { copy, copied } = useClipboard({ legacy: true })

const STATE_COLORS = { open: 'primary', used: 'neutral', expired: 'neutral' } as const

function whenLine(invite: Invite): string {
  const day = (instant: string) => d(new Date(instant), { day: 'numeric', month: 'long', year: 'numeric' })
  if (invite.state === 'used' && invite.usedAt) return t('invites.used', { date: day(invite.usedAt) })
  if (invite.state === 'expired') return t('invites.expired', { date: day(invite.expiresAt) })
  return t('invites.expires', { date: day(invite.expiresAt) })
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 class="font-medium text-highlighted">
            {{ t('invites.title') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('invites.hint') }}
          </p>
        </div>
        <UButton
          :label="t('invites.create')"
          icon="i-lucide-plus"
          variant="soft"
          class="shrink-0"
          @click="openDialog"
        />
      </div>
    </template>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      :title="t(problemMessageKey(loadError))"
    />
    <p
      v-else-if="isPending"
      class="text-sm text-muted"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-else-if="!invites?.length"
      class="text-sm text-muted"
    >
      {{ t('invites.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="invite in invites"
        :key="invite.id"
        class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
      >
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2 text-sm text-default">
            <span class="truncate">{{ invite.note || invite.email || t('invites.anyone') }}</span>
            <UBadge
              :label="t(`invites.state.${invite.state}`)"
              :color="STATE_COLORS[invite.state]"
              variant="subtle"
              size="sm"
            />
          </p>
          <p class="mt-0.5 truncate text-sm text-muted">
            <template v-if="invite.note && invite.email">
              {{ invite.email }} ·
            </template>
            {{ whenLine(invite) }}
          </p>
        </div>
        <UButton
          v-if="invite.state !== 'used'"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          :aria-label="t('invites.revoke')"
          :loading="revoking?.id === invite.id"
          @click="revoke(invite)"
        />
      </li>
    </ul>

    <UModal
      v-model:open="dialogOpen"
      :title="created ? t('invites.createdTitle') : t('invites.createTitle')"
      :description="created ? t('invites.createdBody') : t('invites.hint')"
    >
      <template #body>
        <div
          v-if="created"
          class="grid gap-4"
        >
          <UInput
            :model-value="created.url"
            readonly
            class="w-full font-mono"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.close')"
              color="neutral"
              variant="ghost"
              @click="dialogOpen = false"
            />
            <UButton
              :label="copied ? t('common.copied') : t('invites.copyLink')"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copy(created.url)"
            />
          </div>
        </div>

        <UForm
          v-else
          :state="form"
          :validate="validate"
          class="grid gap-4"
          @submit="create()"
        >
          <UFormField
            name="email"
            :label="t('invites.email')"
            :hint="t('common.optional')"
            :help="t('invites.emailHint')"
          >
            <UInput
              v-model="form.email"
              type="email"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <UFormField
            name="note"
            :label="t('invites.note')"
            :hint="t('common.optional')"
          >
            <UInput
              v-model="form.note"
              :placeholder="t('invites.notePlaceholder')"
              maxlength="120"
              class="w-full"
            />
          </UFormField>
          <UFormField
            name="validDays"
            :label="t('invites.validDays')"
          >
            <USelect
              v-model="form.validDays"
              :items="validDaysItems"
              class="w-full"
            />
          </UFormField>
          <UAlert
            v-if="formErrorKey"
            color="error"
            variant="subtle"
            :title="t(formErrorKey)"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="dialogOpen = false"
            />
            <UButton
              type="submit"
              :label="t('invites.submit')"
              :loading="createStatus === 'loading'"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </UCard>
</template>
