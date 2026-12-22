<script setup lang="ts">
import { newId } from '@baseline/shared'

/**
 * One photograph of the person's own: chosen, or taken with a phone, drawn anew on the device and
 * sent at once. The form it stands in keeps only its id, so nothing has to be sent again when the
 * form is.
 */
const props = defineProps<{
  /** What it shows, for the names of the buttons: there may be many of them in one form. */
  what: string
  /** Small, for one of many: a step of a recipe. */
  small?: boolean
}>()

const id = defineModel<string | null>({ required: true })
/** Whether it is on its way. A form saved now would be saved without it. */
const sending = defineModel<boolean>('sending', { default: false })

const { t } = useI18n()
const api = useApi()
const picker = useTemplateRef('picker')
const problem = ref<string | null>(null)
/** The one being sent, and the one just sent: the device has it already. */
const local = ref<{ id: string, url: string } | null>(null)

const src = computed(() => (sending.value || (local.value && local.value.id === id.value) ? local.value?.url : id.value && photoPath(id.value)) || null)
/** Without a signal it may not come. Then an empty frame stands for it, and the buttons work. */
const { src: shown, onError } = usePicture(() => (src.value ? [src.value] : []))

function forgetLocal() {
  if (local.value) URL.revokeObjectURL(local.value.url)
  local.value = null
}
onBeforeUnmount(forgetLocal)

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // The same file chosen again is a choice too.
  input.value = ''
  if (!file || sending.value) return
  problem.value = null
  let image: string
  try {
    image = await photoOf(file)
  } catch {
    problem.value = 'pictures.unreadable'
    return
  }
  forgetLocal()
  const fresh = newId()
  local.value = { id: fresh, url: URL.createObjectURL(file) }
  sending.value = true
  try {
    await unwrap(api.PUT('/api/v1/pictures/{id}', { params: { path: { id: fresh } }, body: { image } }))
    id.value = fresh
  } catch (error) {
    problem.value = problemMessageKey(error)
    forgetLocal()
  } finally {
    sending.value = false
  }
}

function remove() {
  problem.value = null
  id.value = null
  forgetLocal()
}
</script>

<template>
  <div>
    <input
      ref="picker"
      type="file"
      accept="image/*"
      hidden
      :aria-label="t('pictures.addTo', { what: props.what })"
      @change="choose"
    >
    <div
      v-if="src"
      class="flex flex-wrap items-end gap-3"
    >
      <span
        class="flex items-center justify-center overflow-hidden rounded-lg border border-default bg-elevated text-muted"
        :class="[small ? 'h-24 w-32' : 'aspect-4/3 w-full max-w-64', sending ? 'opacity-60' : '']"
      >
        <img
          v-if="shown"
          :key="shown"
          :src="shown"
          :alt="what"
          class="size-full object-cover"
          @error="onError"
        >
        <UIcon
          v-else
          name="i-lucide-image-off"
          class="size-6"
          aria-hidden="true"
        />
      </span>
      <span
        v-if="sending"
        role="status"
        class="text-sm text-muted"
      >{{ t('pictures.sending') }}</span>
      <span
        v-else
        class="flex gap-1"
      >
        <UButton
          :label="t('pictures.change')"
          :aria-label="t('pictures.changeOf', { what })"
          icon="i-lucide-image-up"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="picker?.click()"
        />
        <UButton
          :label="t('pictures.remove')"
          :aria-label="t('pictures.removeOf', { what })"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="remove"
        />
      </span>
    </div>
    <UButton
      v-else
      :label="t('pictures.add')"
      :aria-label="t('pictures.addTo', { what })"
      icon="i-lucide-image-plus"
      color="neutral"
      :variant="small ? 'ghost' : 'outline'"
      :size="small ? 'sm' : 'md'"
      @click="picker?.click()"
    />
    <p
      v-if="problem"
      role="alert"
      class="mt-1.5 text-sm text-error"
    >
      {{ t(problem) }}
    </p>
  </div>
</template>
