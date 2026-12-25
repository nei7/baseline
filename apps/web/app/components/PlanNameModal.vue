<script setup lang="ts">
import { MAX_PLAN_DAYS } from '@baseline/shared'

/** The name of a meal plan: of a new one, with how many days it has, or a new name of one that is there. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  /** The name it has now; without one it is a new plan. */
  now?: string
}>()
const emit = defineEmits<{ save: [plan: { name: string, days: number }] }>()

const { t } = useI18n()

const name = ref('')
const days = ref(7)
const problem = ref<string | null>(null)
const isNew = computed(() => props.now === undefined)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.now ?? ''
  days.value = 7
  problem.value = null
})

function save() {
  if (name.value.trim() === '') {
    problem.value = t('mealPlans.nameRequired')
    return
  }
  open.value = false
  emit('save', { name: name.value.trim(), days: days.value })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="isNew ? t('mealPlans.new') : t('mealPlans.rename')"
    :description="t('mealPlans.nameLead')"
  >
    <template #body>
      <form
        class="grid gap-4"
        novalidate
        @submit.prevent="save"
      >
        <UFormField
          :label="t('mealPlans.name')"
          :error="problem ?? undefined"
        >
          <UInput
            v-model="name"
            maxlength="80"
            autocomplete="off"
            autofocus
            class="w-full"
          />
        </UFormField>
        <UFormField
          v-if="isNew"
          :label="t('mealPlans.howMany')"
          :help="t('mealPlans.howManyHelp', { n: MAX_PLAN_DAYS })"
          class="w-44"
        >
          <UInputNumber
            v-model="days"
            :min="1"
            :max="MAX_PLAN_DAYS"
            :aria-label="t('mealPlans.howMany')"
          />
        </UFormField>
        <UButton
          type="submit"
          :label="isNew ? t('mealPlans.begin') : t('common.save')"
          class="justify-self-end"
        />
      </form>
    </template>
  </UModal>
</template>
