<script setup lang="ts">
import { ASSISTANT_DATA, CONNECTION_DATA, type ConnectionData, type ConnectionInput } from '@baseline/shared'

/**
 * What another assistant may read and do, part by part. Used for a new connection and for changing
 * one's mind later. It says where the data goes before the person agrees to anything.
 */
const props = defineProps<{
  settings: ConnectionInput
  submitLabel: string
  loading?: boolean
  problem?: string | null
}>()

const emit = defineEmits<{ submit: [settings: ConnectionInput], cancel: [] }>()

const { t } = useI18n()

const name = ref(props.settings.name)
const allow = reactive({ ...props.settings.allow })
const mayWrite = ref(props.settings.mayWrite)
const mayEdit = ref(props.settings.mayEdit)

/** Seven parts are those of the assistant of the app, with the same words. Three are read only here. */
const shared = ASSISTANT_DATA as readonly ConnectionData[]
const words = (part: ConnectionData, which: 'name' | 'what') => (shared.includes(part) ? t(`assistant.data.${part}.${which}`) : t(`connections.data.${part}.${which}`))

const submit = () => emit('submit', { name: name.value.trim(), allow: { ...allow }, mayWrite: mayWrite.value, mayEdit: mayEdit.value })
</script>

<template>
  <form
    class="grid gap-5"
    @submit.prevent="submit"
  >
    <UFormField :label="t('connections.form.name')">
      <UInput
        v-model="name"
        :placeholder="t('connections.form.placeholder')"
        maxlength="60"
        autocomplete="off"
        class="w-full"
      />
    </UFormField>

    <div class="grid gap-2 text-sm text-default">
      <p>{{ t('connections.form.where') }}</p>
      <p>{{ t('connections.form.kept') }}</p>
    </div>

    <fieldset class="grid gap-4">
      <legend class="mb-3 font-medium text-highlighted">
        {{ t('connections.form.read') }}
      </legend>
      <USwitch
        v-for="part in CONNECTION_DATA"
        :key="part"
        v-model="allow[part]"
        :label="words(part, 'name')"
        :description="words(part, 'what')"
      />
    </fieldset>

    <fieldset class="grid gap-4">
      <legend class="mb-3 font-medium text-highlighted">
        {{ t('connections.form.do') }}
      </legend>
      <USwitch
        v-model="mayWrite"
        :label="t('connections.form.write.name')"
        :description="t('connections.form.write.what')"
      />
      <USwitch
        v-model="mayEdit"
        :label="t('connections.form.edit.name')"
        :description="t('connections.form.edit.what')"
      />
    </fieldset>

    <p class="text-sm text-muted">
      {{ t('connections.form.limits') }}
    </p>

    <UAlert
      v-if="problem"
      color="error"
      variant="subtle"
      :title="problem"
    />
    <div class="flex justify-end gap-2">
      <UButton
        :label="t('common.cancel')"
        color="neutral"
        variant="ghost"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
        :disabled="name.trim() === ''"
      />
    </div>
  </form>
</template>
