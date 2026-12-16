<script setup lang="ts">
import { SAFETY_PLAN_ORDER, SAFETY_PLAN_SOURCE, type SafetyPlanInput, type SafetyPlanSection } from '@baseline/shared'

/**
 * The safety plan: written in a calmer moment, read in the hardest one. It is kept on the device
 * as well, so it opens without a connection, here and on the help page.
 */
const { t } = useI18n()
const toast = useToast()
const store = useMindStore()

useHead({ title: () => `${t('safetyPlan.title')} · ${t('app.name')}` })

type ContactSection = 'supporters' | 'professionals'
type LineSection = Exclude<SafetyPlanSection, ContactSection>
const isContacts = (section: SafetyPlanSection): section is ContactSection => section === 'supporters' || section === 'professionals'

const empty = (): SafetyPlanInput => ({ warningSigns: [], coping: [], distractions: [], supporters: [], professionals: [], safePlace: [], reasons: [] })

/** What is being typed: like the plan, but a phone is text, never null, while it is in a field. */
const draft = reactive<{ lines: Record<LineSection, string[]>, contacts: Record<ContactSection, { name: string, phone: string }[]> }>({
  lines: { warningSigns: [], coping: [], distractions: [], safePlace: [], reasons: [] },
  contacts: { supporters: [], professionals: [] }
})

const ready = ref(false)
const editing = ref(false)
const saving = ref(false)

function startEditing() {
  const plan = store.plan ?? empty()
  for (const section of SAFETY_PLAN_ORDER) {
    // One empty row is waiting in every section, so there is always somewhere to type.
    if (isContacts(section)) draft.contacts[section] = [...plan[section].map(contact => ({ name: contact.name, phone: contact.phone ?? '' })), { name: '', phone: '' }]
    else draft.lines[section] = [...plan[section], '']
  }
  editing.value = true
}

onMounted(async () => {
  await store.loadPlan()
  ready.value = true
  if (!store.plan) startEditing()
})

async function save() {
  const plan = empty()
  for (const section of SAFETY_PLAN_ORDER) {
    if (isContacts(section)) {
      plan[section] = draft.contacts[section].map(contact => ({ name: contact.name.trim(), phone: contact.phone.trim() || null })).filter(contact => contact.name !== '')
    } else {
      plan[section] = draft.lines[section].map(line => line.trim()).filter(line => line !== '')
    }
  }
  saving.value = true
  try {
    const saved = await store.savePlan(plan)
    editing.value = false
    toast.add({ title: t('safetyPlan.saved'), icon: 'i-lucide-check' })
    if (saved.xpGained > 0) toast.add({ title: t('today.xpGained', { xp: saved.xpGained }), icon: 'i-lucide-sparkles', duration: 2500 })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <UButton
      to="/mind"
      :label="t('mind.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('safetyPlan.title')"
      :description="t('safetyPlan.lead')"
    >
      <UButton
        v-if="store.plan && !editing"
        :label="t('safetyPlan.edit')"
        icon="i-lucide-pencil"
        color="neutral"
        variant="outline"
        @click="startEditing"
      />
    </PageHeader>

    <USkeleton
      v-if="!ready"
      class="h-64 rounded-lg"
    />
    <div
      v-else
      class="grid gap-6"
    >
      <UCard v-if="store.plan && !editing">
        <SafetyPlanView :plan="store.plan" />
      </UCard>

      <form
        v-else
        class="grid gap-6"
        novalidate
        @submit.prevent="save"
      >
        <UCard
          v-for="(section, index) in SAFETY_PLAN_ORDER"
          :key="section"
        >
          <fieldset class="grid gap-3">
            <legend class="font-medium text-highlighted">
              {{ index + 1 }}. {{ t(`safetyPlan.sections.${section}.title`) }}
            </legend>
            <p class="text-sm text-muted">
              {{ t(`safetyPlan.sections.${section}.hint`) }}
            </p>

            <template v-if="isContacts(section)">
              <div
                v-for="(contact, at) in draft.contacts[section]"
                :key="at"
                class="grid grid-cols-[1fr_9rem_auto] items-center gap-2"
              >
                <UInput
                  v-model="contact.name"
                  :placeholder="t('safetyPlan.name')"
                  :aria-label="t('safetyPlan.nameOf', { section: t(`safetyPlan.sections.${section}.title`), n: at + 1 })"
                  maxlength="80"
                  class="w-full"
                />
                <UInput
                  v-model="contact.phone"
                  type="tel"
                  :placeholder="t('safetyPlan.phone')"
                  :aria-label="t('safetyPlan.phoneOf', { section: t(`safetyPlan.sections.${section}.title`), n: at + 1 })"
                  maxlength="30"
                  class="w-full"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('safetyPlan.removeRow')"
                  @click="draft.contacts[section].splice(at, 1)"
                />
              </div>
              <UButton
                :label="t('safetyPlan.addRow')"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="sm"
                class="justify-self-start"
                @click="draft.contacts[section].push({ name: '', phone: '' })"
              />
            </template>
            <template v-else>
              <div
                v-for="(_, at) in draft.lines[section]"
                :key="at"
                class="grid grid-cols-[1fr_auto] items-center gap-2"
              >
                <UInput
                  v-model="draft.lines[section][at]"
                  :aria-label="t('safetyPlan.lineOf', { section: t(`safetyPlan.sections.${section}.title`), n: at + 1 })"
                  maxlength="200"
                  class="w-full"
                />
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  :aria-label="t('safetyPlan.removeRow')"
                  @click="draft.lines[section].splice(at, 1)"
                />
              </div>
              <UButton
                :label="t('safetyPlan.addRow')"
                icon="i-lucide-plus"
                color="neutral"
                variant="ghost"
                size="sm"
                class="justify-self-start"
                @click="draft.lines[section].push('')"
              />
            </template>
          </fieldset>
        </UCard>

        <div class="flex flex-wrap gap-2">
          <UButton
            type="submit"
            :label="t('safetyPlan.save')"
            :loading="saving"
            size="lg"
          />
          <UButton
            v-if="store.plan"
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            size="lg"
            @click="editing = false"
          />
        </div>
      </form>

      <UButton
        to="/help"
        :label="t('nav.help')"
        icon="i-lucide-life-buoy"
        color="neutral"
        variant="outline"
        class="justify-self-start"
      />

      <div class="grid gap-1 text-sm text-muted">
        <p>{{ t('safetyPlan.about') }}</p>
        <a
          :href="SAFETY_PLAN_SOURCE.url"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ SAFETY_PLAN_SOURCE.citation }}</a>
      </div>
    </div>
  </div>
</template>
