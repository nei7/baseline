<script setup lang="ts">
import { type Exercise, type ExerciseInput, type ExerciseKind, MUSCLES, type Muscle, exerciseKind, newId } from '@baseline/shared'

/**
 * Choosing an exercise: a search over the catalogue and the person's own exercises, kept on the
 * device so it also works in a gym without a connection. Making a new one of their own needs one.
 */
const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{ select: [exercise: Exercise] }>()

const { t } = useI18n()
const toast = useToast()
const store = useTrainingStore()
const phone = useMediaQuery('(max-width: 639px)')

const query = ref('')
const kind = ref<ExerciseKind | null>(null)
const muscle = ref<Muscle | 'all'>('all')
const creating = ref(false)
const saving = ref(false)

const muscleItems = computed(() => [{ label: t('training.picker.allMuscles'), value: 'all' as const }, ...MUSCLES.map(value => ({ label: t(`muscles.${value}`), value }))])
const results = computed(() => searchExercises(store.exercises, { query: query.value, kind: kind.value, muscle: muscle.value === 'all' ? null : muscle.value, equipment: null }, 50))

watch(open, (isOpen) => {
  if (!isOpen) return
  query.value = ''
  kind.value = null
  muscle.value = 'all'
  creating.value = false
})

function choose(exercise: Exercise) {
  emit('select', exercise)
  open.value = false
}

const describe = (exercise: Exercise) => [t(`training.kind.${exerciseKind(exercise)}`), t(`muscles.${exercise.primaryMuscles[0] ?? 'chest'}`), t(`equipment.${exercise.equipment}`)].join(' · ')

async function create(input: ExerciseInput) {
  saving.value = true
  try {
    choose(await store.saveExercise(newId(), input))
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="creating ? t('training.picker.ownTitle') : t('training.picker.title')"
    :description="creating ? t('training.picker.ownLead') : t('training.picker.lead')"
    :fullscreen="phone"
  >
    <template #body>
      <ExerciseForm
        v-if="creating"
        :suggested-name="query.trim()"
        :submit-label="t('training.picker.ownSave')"
        :loading="saving"
        @submit="create"
        @cancel="creating = false"
      />
      <div
        v-else
        class="grid gap-3"
      >
        <div class="grid gap-2 sm:grid-cols-[1fr_12rem]">
          <UInput
            v-model="query"
            icon="i-lucide-search"
            :placeholder="t('training.picker.search')"
            :aria-label="t('training.picker.search')"
            autocomplete="off"
            class="w-full"
          />
          <USelect
            v-model="muscle"
            :items="muscleItems"
            :aria-label="t('training.picker.muscle')"
            class="w-full"
          />
        </div>
        <ExerciseKindFilter v-model="kind" />

        <ul
          v-if="results.length > 0"
          class="divide-y divide-default"
        >
          <li
            v-for="exercise in results"
            :key="exercise.id"
          >
            <button
              type="button"
              class="flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
              @click="choose(exercise)"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-highlighted">{{ exerciseName(exercise) }}</span>
                <span class="block text-sm text-muted">{{ describe(exercise) }}</span>
              </span>
              <UBadge
                v-if="exercise.custom"
                :label="t('training.picker.ownBadge')"
                color="neutral"
                variant="subtle"
              />
            </button>
          </li>
        </ul>
        <p
          v-else
          class="py-4 text-sm text-muted"
        >
          {{ t('training.picker.none') }}
        </p>

        <UButton
          :label="t('training.picker.own')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          class="justify-self-start"
          @click="creating = true"
        />
      </div>
    </template>
  </UModal>
</template>
