<script setup lang="ts">
import { EQUIPMENT, type Equipment, type ExerciseInput, type ExerciseKind, MUSCLES, type Muscle, exerciseKind, newId } from '@baseline/shared'

/** The exercise catalogue and the person's own exercises, with a search that works offline. */
const { t } = useI18n()
const toast = useToast()
const store = useTrainingStore()
const phone = useMediaQuery('(max-width: 639px)')

useHead({ title: () => `${t('training.exercises.title')} · ${t('app.name')}` })

onMounted(() => {
  if (store.exercises.length === 0) void store.load()
})

const query = ref('')
const kind = ref<ExerciseKind | null>(null)
const muscle = ref<Muscle | 'all'>('all')
const equipment = ref<Equipment | 'all'>('all')

const muscleItems = computed(() => [{ label: t('training.picker.allMuscles'), value: 'all' as const }, ...MUSCLES.map(value => ({ label: t(`muscles.${value}`), value }))])
const equipmentItems = computed(() => [{ label: t('training.exercises.allEquipment'), value: 'all' as const }, ...EQUIPMENT.map(value => ({ label: t(`equipment.${value}`), value }))])

const results = computed(() =>
  searchExercises(store.exercises, { query: query.value, kind: kind.value, muscle: muscle.value === 'all' ? null : muscle.value, equipment: equipment.value === 'all' ? null : equipment.value }, 80)
)

const creating = ref(false)
const saving = ref(false)

async function create(input: ExerciseInput) {
  saving.value = true
  try {
    const saved = await store.saveExercise(newId(), input)
    creating.value = false
    toast.add({ title: t('training.exercises.created'), icon: 'i-lucide-check' })
    await navigateTo(`/training/exercises/${saved.id}`)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader
      :title="t('training.exercises.title')"
      :description="t('training.exercises.lead')"
    >
      <UButton
        :label="t('training.picker.own')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        @click="creating = true"
      />
    </PageHeader>

    <UCard>
      <div class="grid gap-2 sm:grid-cols-[1fr_11rem_11rem]">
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
        <USelect
          v-model="equipment"
          :items="equipmentItems"
          :aria-label="t('training.exercises.equipment')"
          class="w-full"
        />
      </div>
      <ExerciseKindFilter
        v-model="kind"
        class="mt-3"
      />

      <USkeleton
        v-if="store.exercises.length === 0 && store.loading"
        class="mt-4 h-40 rounded-lg"
      />
      <ul
        v-else-if="results.length > 0"
        class="mt-3 divide-y divide-default"
      >
        <li
          v-for="exercise in results"
          :key="exercise.id"
        >
          <NuxtLink
            :to="`/training/exercises/${exercise.id}`"
            class="flex items-center gap-3 py-2.5"
          >
            <span class="min-w-0 flex-1">
              <span class="block font-medium text-highlighted">{{ exerciseName(exercise) }}</span>
              <span class="block text-sm text-muted">{{ t(`training.kind.${exerciseKind(exercise)}`) }} · {{ t(`muscles.${exercise.primaryMuscles[0] ?? 'chest'}`) }} · {{ t(`equipment.${exercise.equipment}`) }}</span>
            </span>
            <UBadge
              v-if="exercise.custom"
              :label="t('training.picker.ownBadge')"
              color="neutral"
              variant="subtle"
            />
            <UIcon
              name="i-lucide-chevron-right"
              class="size-5 shrink-0 text-dimmed"
            />
          </NuxtLink>
        </li>
      </ul>
      <p
        v-else
        class="mt-4 text-sm text-muted"
      >
        {{ t('training.picker.none') }}
      </p>
    </UCard>

    <p class="mt-4 text-sm text-muted">
      {{ t('training.exercises.source') }}
    </p>

    <UModal
      v-model:open="creating"
      :title="t('training.picker.ownTitle')"
      :description="t('training.picker.ownLead')"
      :fullscreen="phone"
    >
      <template #body>
        <ExerciseForm
          :suggested-name="query.trim()"
          :submit-label="t('training.picker.ownSave')"
          :loading="saving"
          @submit="create"
          @cancel="creating = false"
        />
      </template>
    </UModal>
  </div>
</template>
