<script setup lang="ts">
import type { Checkin, CheckinInput } from '@baseline/shared'

/**
 * The daily check-in. One tap on a face saves the mood and that is enough; the rest (energy,
 * stress, sleep, a note) is optional and opens underneath.
 */
const props = defineProps<{
  checkin: Checkin | null
  /** Hours of sleep measured by a strap last night, offered until the person writes their own. */
  measuredSleep: number | null
}>()

const emit = defineEmits<{ save: [input: CheckinInput] }>()

const { t } = useI18n()

const FACES = ['i-lucide-frown', 'i-lucide-annoyed', 'i-lucide-meh', 'i-lucide-smile', 'i-lucide-laugh']

const editing = ref(false)

const form = reactive({
  energy: null as number | null,
  stress: null as number | null,
  sleepHours: '',
  sleepQuality: null as number | null,
  note: ''
})

function fill() {
  form.energy = props.checkin?.energy ?? null
  form.stress = props.checkin?.stress ?? null
  form.sleepHours = formatDecimal(props.checkin?.sleepHours ?? props.measuredSleep)
  form.sleepQuality = props.checkin?.sleepQuality ?? null
  form.note = props.checkin?.note ?? ''
}

/** A face is the mood and nothing more: what stands in the form below waits for its own button. */
function pickMood(mood: number) {
  const known = props.checkin
  emit('save', {
    mood,
    energy: known?.energy ?? null,
    stress: known?.stress ?? null,
    sleepHours: known?.sleepHours ?? null,
    sleepQuality: known?.sleepQuality ?? null,
    tags: known?.tags ?? [],
    note: known?.note ?? null
  })
  // The first tap of the day offers the details once; nobody has to fill them in.
  if (!known) openDetails()
}

function openDetails() {
  fill()
  editing.value = true
}

const heading = useTemplateRef<HTMLElement>('heading')

/**
 * Brings the check-in into view, for a person a reminder led here. The faces are all of it until
 * one is chosen; with a mood already there, the rest opens.
 */
function show() {
  if (props.checkin && !editing.value) openDetails()
  void nextTick(() => heading.value?.scrollIntoView({ block: 'center' }))
}

defineExpose({ show })

// The night may come from the server while the details are already open.
watch(() => props.measuredSleep, (hours) => {
  if (editing.value && form.sleepHours === '' && (props.checkin?.sleepHours ?? null) === null) form.sleepHours = formatDecimal(hours)
})

function saveDetails() {
  if (!props.checkin) return
  const hours = parseDecimal(form.sleepHours)
  emit('save', {
    mood: props.checkin.mood,
    energy: form.energy,
    stress: form.stress,
    sleepHours: hours !== null && hours >= 0 && hours <= 24 ? hours : null,
    sleepQuality: form.sleepQuality,
    tags: props.checkin.tags,
    note: form.note.trim() || null
  })
  editing.value = false
}

/** The hours in the field are those of the strap, and not a part of the check-in yet. */
const sleepOffered = computed(() => props.measuredSleep !== null && (props.checkin?.sleepHours ?? null) === null && form.sleepHours === formatDecimal(props.measuredSleep))

const sleepInvalid = computed(() => {
  const hours = parseDecimal(form.sleepHours)
  return hours !== null && !(hours >= 0 && hours <= 24)
})
</script>

<template>
  <UCard>
    <div
      ref="heading"
      class="flex items-center justify-between gap-3"
    >
      <h2 class="font-medium text-highlighted">
        {{ checkin ? t('checkin.done') : t('checkin.question') }}
      </h2>
      <UButton
        v-if="checkin && !editing"
        :label="t('checkin.details')"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="openDetails"
      />
    </div>

    <div
      role="radiogroup"
      :aria-label="t('checkin.mood')"
      class="mt-3 flex gap-2"
    >
      <button
        v-for="(face, index) in FACES"
        :key="face"
        type="button"
        role="radio"
        :aria-checked="checkin?.mood === index + 1"
        :aria-label="t(`checkin.moods.${index + 1}`)"
        class="flex h-12 flex-1 items-center justify-center rounded-lg border transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
        :class="checkin?.mood === index + 1 ? 'border-primary bg-primary/10 text-primary' : 'border-default text-muted hover:bg-elevated'"
        @click="pickMood(index + 1)"
      >
        <UIcon
          :name="face"
          class="size-6"
        />
      </button>
    </div>
    <div class="mt-1 flex justify-between text-xs text-muted">
      <span>{{ t('checkin.moods.1') }}</span>
      <span>{{ t('checkin.moods.5') }}</span>
    </div>

    <form
      v-if="editing && checkin"
      class="mt-5 grid gap-5 border-t border-default pt-5"
      @submit.prevent="saveDetails"
    >
      <ScaleInput
        v-model="form.energy"
        :label="t('checkin.energy')"
        :low="t('checkin.energyLow')"
        :high="t('checkin.energyHigh')"
      />
      <ScaleInput
        v-model="form.stress"
        :label="t('checkin.stress')"
        :low="t('checkin.stressLow')"
        :high="t('checkin.stressHigh')"
      />
      <UFormField
        :label="t('checkin.sleepHours')"
        :error="sleepInvalid ? t('checkin.sleepInvalid') : undefined"
        :help="sleepOffered ? t('checkin.sleepMeasured') : undefined"
      >
        <UInput
          v-model="form.sleepHours"
          inputmode="decimal"
          autocomplete="off"
          class="w-32"
        >
          <template #trailing>
            <span class="text-sm text-muted">{{ t('checkin.hours') }}</span>
          </template>
        </UInput>
      </UFormField>
      <ScaleInput
        v-model="form.sleepQuality"
        :label="t('checkin.sleepQuality')"
        :low="t('checkin.sleepLow')"
        :high="t('checkin.sleepHigh')"
      />
      <UFormField
        :label="t('checkin.note')"
        :hint="t('common.optional')"
      >
        <UTextarea
          v-model="form.note"
          :rows="2"
          :maxlength="500"
          autoresize
          class="w-full"
        />
      </UFormField>
      <div class="flex justify-end gap-2">
        <UButton
          :label="t('checkin.skipDetails')"
          color="neutral"
          variant="ghost"
          @click="editing = false"
        />
        <UButton
          type="submit"
          :label="t('common.save')"
          :disabled="sleepInvalid"
        />
      </div>
    </form>
  </UCard>
</template>
