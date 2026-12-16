<script setup lang="ts">
import { SAFETY_PLAN_ORDER, type SafetyPlan } from '@baseline/shared'

/**
 * The safety plan as it is read in a hard moment: the sections in order, the phone numbers as
 * links that dial. Sections the person left empty are not shown.
 */
const props = defineProps<{ plan: SafetyPlan }>()

const { t } = useI18n()

const isContacts = (section: string): section is 'supporters' | 'professionals' => section === 'supporters' || section === 'professionals'
const sections = computed(() => SAFETY_PLAN_ORDER.filter(section => props.plan[section].length > 0))
const dial = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`
</script>

<template>
  <ol class="grid gap-5">
    <li
      v-for="(section, index) in sections"
      :key="section"
    >
      <h3 class="font-medium text-highlighted">
        {{ index + 1 }}. {{ t(`safetyPlan.sections.${section}.title`) }}
      </h3>
      <ul
        v-if="isContacts(section)"
        class="mt-2 grid gap-2"
      >
        <li
          v-for="(contact, at) in plan[section]"
          :key="at"
          class="flex flex-wrap items-center justify-between gap-2"
        >
          <span class="text-default">{{ contact.name }}</span>
          <UButton
            v-if="contact.phone"
            :href="dial(contact.phone)"
            :label="contact.phone"
            :aria-label="t('safetyPlan.call', { name: contact.name, phone: contact.phone })"
            icon="i-lucide-phone"
            variant="soft"
          />
        </li>
      </ul>
      <ul
        v-else
        class="mt-2 grid list-disc gap-1 pl-5 text-default"
      >
        <li
          v-for="(line, at) in plan[section]"
          :key="at"
        >
          {{ line }}
        </li>
      </ul>
    </li>
  </ol>
</template>
