<script setup lang="ts">
import { WHOOP_EXPORT, type WhoopNights, nightsOfWhoop } from '@baseline/shared'

/**
 * Takes in the nights of a copy of their data a person got from WHOOP. The browser reads the copy
 * itself: the recovery, the workouts and the journal in it go nowhere, and the server gets the
 * nights alone.
 */
const { t, d } = useI18n()
const toast = useToast()
const store = useNightsStore()

const picker = useTemplateRef('picker')
const reading = ref(false)
/** What is wrong with the file, or why its nights were not saved. */
const problem = ref<string | null>(null)

const open = ref(false)
const found = ref<WhoopNights | null>(null)
const saving = ref(false)

/** Years of a copy are a few megabytes. Whatever is this big is something else, and would only fill the memory. */
const LARGEST = 50_000_000

/** The tables in a file: those packed in an archive, or the one the file is. */
async function tablesIn(file: File): Promise<string[]> {
  if (file.size > LARGEST) return []
  const bytes = new Uint8Array(await file.arrayBuffer())
  return isZip(bytes) ? textsInZip(bytes, '.csv') : [new TextDecoder().decode(bytes)]
}

async function read(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  // The same file chosen once more has to count as a change.
  input.value = ''
  if (files.length === 0) return
  problem.value = null
  reading.value = true
  try {
    const copy = nightsOfWhoop((await Promise.all(files.map(tablesIn))).flat())
    if (!copy) problem.value = 'whoopImport.unknown'
    else if (copy.nights.length === 0) problem.value = 'whoopImport.none'
    else {
      found.value = copy
      open.value = true
    }
  } catch {
    problem.value = 'whoopImport.unknown'
  } finally {
    reading.value = false
  }
}

const longDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const span = computed(() => {
  const nights = found.value?.nights ?? []
  const [first, last] = [nights[0], nights.at(-1)]
  return first && last ? t('whoopImport.found', { n: nights.length, from: longDate(first.date), to: longDate(last.date) }, nights.length) : ''
})

async function save() {
  if (!found.value) return
  saving.value = true
  problem.value = null
  try {
    await store.addNights({ id: WHOOP_EXPORT, name: t('whoopImport.tracker') }, found.value.nights)
    open.value = false
    toast.add({
      title: t('whoopImport.saved'),
      icon: 'i-lucide-check',
      actions: [{ label: t('nights.openLabel'), color: 'neutral', variant: 'outline', to: '/mind/sleep' }]
    })
  } catch (error) {
    problem.value = problemMessageKey(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section aria-labelledby="whoop-import">
    <h3
      id="whoop-import"
      class="text-sm font-medium text-highlighted"
    >
      {{ t('whoopImport.title') }}
    </h3>
    <p class="mt-1 text-sm text-muted">
      {{ t('whoopImport.lead') }}
    </p>
    <input
      ref="picker"
      type="file"
      accept=".zip,.csv,application/zip,text/csv"
      multiple
      hidden
      :aria-label="t('whoopImport.choose')"
      @change="read"
    >
    <UButton
      :label="t('whoopImport.choose')"
      icon="i-lucide-upload"
      color="neutral"
      variant="outline"
      class="mt-3"
      :loading="reading"
      @click="picker?.click()"
    />
    <UAlert
      v-if="problem && !open"
      color="warning"
      variant="subtle"
      :title="t(problem)"
      class="mt-3"
    />

    <UModal
      v-model:open="open"
      :title="t('whoopImport.check')"
      :description="span"
    >
      <template #body>
        <div class="grid gap-4 text-sm text-default">
          <p>{{ t('whoopImport.what') }}</p>
          <p
            v-if="found && found.naps > 0"
            class="text-muted"
          >
            {{ t('whoopImport.naps', { n: found.naps }) }}
          </p>
          <p
            v-if="found && found.unreadable > 0"
            class="text-muted"
          >
            {{ t('whoopImport.unreadable', { n: found.unreadable }) }}
          </p>
          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            :title="t(problem)"
          />
          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="open = false"
            />
            <UButton
              :label="t('whoopImport.save')"
              :loading="saving"
              @click="save"
            />
          </div>
        </div>
      </template>
    </UModal>
  </section>
</template>
