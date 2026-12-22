<script setup lang="ts">
import { MAX_STEPS, MAX_STEP_LENGTH, splitSteps } from '@baseline/shared'

/** The steps of a recipe being written: added one after another, moved, pasted in from elsewhere, each with a photograph if there is one. */
export interface StepRow { id: number, text: string, timerMin: number | null, pictureId: string | null }

const steps = defineModel<StepRow[]>({ required: true })
/** Whether a photograph is on its way. */
const sending = defineModel<boolean>('sending', { default: false })

const { t } = useI18n()

let nextId = Math.max(0, ...steps.value.map(step => step.id)) + 1
/** The steps whose photograph is being sent. One that was removed meanwhile is waited for no more. */
const busy = ref<number[]>([])
watchEffect(() => (sending.value = steps.value.some(step => busy.value.includes(step.id))))

function setBusy(id: number, on: boolean) {
  busy.value = on ? [...busy.value, id] : busy.value.filter(other => other !== id)
}

/** The step just added gets the cursor. */
const fresh = ref<number | null>(null)

function add() {
  fresh.value = nextId
  steps.value.push({ id: nextId++, text: '', timerMin: null, pictureId: null })
}

function move(index: number, by: number) {
  const [step] = steps.value.splice(index, 1)
  if (step) steps.value.splice(index + by, 0, step)
}

/** Several lines pasted into a step become as many steps. One line is left to the field itself. */
function onPaste(event: ClipboardEvent, index: number) {
  const lines = splitSteps(event.clipboardData?.getData('text') ?? '')
  const step = steps.value[index]
  if (lines.length < 2 || !step) return
  event.preventDefault()
  const room = MAX_STEPS - steps.value.length + 1
  const rows = lines.slice(0, room).map((text): StepRow => ({ id: nextId++, text, timerMin: null, pictureId: null }))
  // What was already written in the step stays, and the pasted ones follow it. An empty one takes the first line, and keeps its photograph.
  if (step.text.trim() === '') {
    step.text = rows[0]!.text
    steps.value.splice(index + 1, 0, ...rows.slice(1))
  } else steps.value.splice(index + 1, 0, ...rows.slice(0, room - 1))
}
</script>

<template>
  <div>
    <ol
      v-if="steps.length > 0"
      class="mt-2 divide-y divide-default"
    >
      <li
        v-for="(step, index) in steps"
        :key="step.id"
        class="grid gap-2 py-3"
      >
        <div class="flex items-center gap-1">
          <span class="flex-1 text-sm font-medium text-highlighted">{{ t('recipes.step', { n: index + 1 }) }}</span>
          <UButton
            icon="i-lucide-arrow-up"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="index === 0"
            :aria-label="t('recipes.stepUp', { n: index + 1 })"
            @click="move(index, -1)"
          />
          <UButton
            icon="i-lucide-arrow-down"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="index === steps.length - 1"
            :aria-label="t('recipes.stepDown', { n: index + 1 })"
            @click="move(index, 1)"
          />
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('recipes.removeStep', { n: index + 1 })"
            @click="steps.splice(index, 1)"
          />
        </div>
        <UTextarea
          v-model="step.text"
          :rows="2"
          autoresize
          :autofocus="step.id === fresh"
          :maxlength="MAX_STEP_LENGTH"
          :placeholder="t('recipes.stepPlaceholder')"
          :aria-label="t('recipes.step', { n: index + 1 })"
          class="w-full"
          @paste="onPaste($event, index)"
        />
        <div class="flex items-center gap-2 text-sm text-muted">
          <UIcon
            name="i-lucide-timer"
            class="size-4"
          />
          <span aria-hidden="true">{{ t('recipes.timer') }}</span>
          <NumberField
            v-model="step.timerMin"
            :max="1440"
            :label="t('recipes.timerOf', { n: index + 1 })"
            class="w-20"
          />
        </div>
        <PicturePicker
          v-model="step.pictureId"
          :sending="busy.includes(step.id)"
          :what="t('recipes.stepPhoto', { n: index + 1 })"
          small
          @update:sending="setBusy(step.id, $event)"
        />
      </li>
    </ol>
    <UButton
      v-if="steps.length < MAX_STEPS"
      :label="t('recipes.addStep')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      class="mt-3"
      @click="add"
    />
    <p class="mt-3 text-sm text-muted">
      {{ t('recipes.stepsHelp') }}
    </p>
  </div>
</template>
