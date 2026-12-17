<script setup lang="ts">
/** Where a question is typed. Enter sends on a computer; on a phone it makes a new line, and the button sends. */
defineProps<{ disabled?: boolean, placeholder: string }>()

const emit = defineEmits<{ send: [text: string] }>()

const { t } = useI18n()
const touch = useMediaQuery('(pointer: coarse)')

const text = ref('')

function send() {
  const question = text.value.trim()
  if (question === '') return
  text.value = ''
  emit('send', question)
}

function onEnter(event: KeyboardEvent) {
  // Enter that picks a word from an input method is not the end of the question.
  if (touch.value || event.shiftKey || event.isComposing) return
  event.preventDefault()
  send()
}
</script>

<template>
  <form
    class="flex items-end gap-2"
    @submit.prevent="send"
  >
    <UTextarea
      v-model="text"
      :placeholder="placeholder"
      :aria-label="t('assistant.composer.label')"
      :rows="1"
      :maxrows="6"
      autoresize
      maxlength="4000"
      class="min-w-0 flex-1"
      @keydown.enter="onEnter"
    />
    <UButton
      type="submit"
      icon="i-lucide-arrow-up"
      :aria-label="t('assistant.composer.send')"
      :disabled="disabled || text.trim() === ''"
    />
  </form>
</template>
