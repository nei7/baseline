<script setup lang="ts">
import type { OfferDraft } from '@baseline/shared'
import { type Leaflet, type PageSource, openLeaflet, jpegOf, thumbOf } from '~/utils/leaflet-pages'

/**
 * Takes a leaflet apart: the person opens a file and chooses pages, and the model reads those. A
 * page is sent only when the button is pressed, under the words that say where it goes.
 */
const emit = defineEmits<{ read: [page: { number: number, source: PageSource }, drafts: OfferDraft[]] }>()

const { t, n } = useI18n()
const store = useOffersStore()
const assistant = useAssistantStore()

interface Page {
  /** Counted on from the files opened before, so every page of a visit has its own. */
  number: number
  source: PageSource
  thumb: string | null
  chosen: boolean
  state: 'waiting' | 'reading' | 'read' | 'failed'
  found: number
}

/** Photos of a few pages are all meant to be read; of a whole leaflet the person picks some. */
const FEW_PAGES = 4
const AT_ONCE = 2

const picker = useTemplateRef('picker')
const opening = ref(false)
const pages = shallowRef<Page[]>([])
const problem = ref<string | null>(null)
const opened: Leaflet[] = []
const thumbs: string[] = []
let gone = false

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  // The same file chosen once more has to count as a change.
  input.value = ''
  if (files.length === 0) return
  problem.value = null
  opening.value = true
  try {
    const leaflet = await openLeaflet(files)
    opened.push(leaflet)
    const before = pages.value.at(-1)?.number ?? 0
    const added = leaflet.pages.map((source, index) => shallowReactive<Page>({ number: before + index + 1, source, thumb: null, chosen: leaflet.pages.length <= FEW_PAGES, state: 'waiting', found: 0 }))
    pages.value = [...pages.value, ...added]
    void drawThumbs(added)
  } catch (error) {
    console.error('[leaflet] a file could not be opened', error)
    problem.value = t('offers.leaflet.unreadable')
  } finally {
    opening.value = false
  }
}

async function drawThumbs(added: Page[]) {
  for (const page of added) {
    if (gone) return
    try {
      page.thumb = await thumbOf(page.source)
      thumbs.push(page.thumb)
    } catch {
      // Without its picture a page still has its number, and can be read.
    }
  }
}

onBeforeUnmount(() => {
  gone = true
  for (const leaflet of opened) leaflet.close()
  for (const thumb of thumbs) URL.revokeObjectURL(thumb)
})

const toRead = computed(() => pages.value.filter(page => page.chosen && page.state !== 'read'))
const selectable = computed(() => pages.value.filter(page => page.state !== 'read'))
const allChosen = computed(() => selectable.value.length > 0 && selectable.value.every(page => page.chosen))

function chooseAll(chosen: boolean) {
  for (const page of selectable.value) page.chosen = chosen
}

// ---- reading ----------------------------------------------------------------------------------

const progress = ref<{ done: number, all: number } | null>(null)

async function readPage(page: Page): Promise<boolean> {
  page.state = 'reading'
  try {
    const { offers } = await store.read(await jpegOf(page.source))
    page.state = 'read'
    page.chosen = false
    page.found = offers.length
    emit('read', { number: page.number, source: page.source }, offers)
    return true
  } catch (error) {
    page.state = 'failed'
    problem.value = t(problemMessageKey(error))
    // The next page would end the same way; a page the model could not read says nothing about the others.
    return !(error instanceof ApiProblem && ['budget_exceeded', 'network', 'unauthorized', 'rate_limited'].includes(error.code))
  }
}

async function read() {
  const queue = [...toRead.value]
  if (queue.length === 0) return
  problem.value = null
  progress.value = { done: 0, all: queue.length }
  const work = async () => {
    for (let page = queue.shift(); page && !gone; page = queue.shift()) {
      if (!(await readPage(page))) queue.length = 0
      if (progress.value) progress.value.done++
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))
  progress.value = null
  void assistant.loadState()
}

const usd = (value: number) => n(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function stateText(page: Page): string {
  if (page.state === 'read') return t('offers.leaflet.pageRead', { n: page.found }, page.found)
  if (page.state === 'reading') return t('offers.leaflet.pageReading')
  return page.state === 'failed' ? t('offers.leaflet.pageFailed') : ''
}
</script>

<template>
  <section
    class="grid gap-4"
    :aria-label="t('offers.leaflet.pages')"
  >
    <div>
      <input
        ref="picker"
        type="file"
        accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
        multiple
        hidden
        :aria-label="t('offers.leaflet.choose')"
        @change="choose"
      >
      <UButton
        :label="pages.length === 0 ? t('offers.leaflet.choose') : t('offers.leaflet.chooseMore')"
        icon="i-lucide-upload"
        color="neutral"
        variant="outline"
        :loading="opening"
        @click="picker?.click()"
      />
      <p
        v-if="pages.length === 0"
        class="mt-2 text-sm text-muted"
      >
        {{ t('offers.leaflet.chooseHelp') }}
      </p>
    </div>

    <template v-if="pages.length > 0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-muted">
          {{ t('offers.leaflet.pick') }}
        </p>
        <UButton
          v-if="selectable.length > 1"
          :label="allChosen ? t('offers.leaflet.pickNone') : t('offers.leaflet.pickAll')"
          color="neutral"
          variant="ghost"
          size="sm"
          :disabled="progress !== null"
          @click="chooseAll(!allChosen)"
        />
      </div>
      <ul class="grid grid-cols-3 gap-3 sm:grid-cols-5">
        <li
          v-for="page in pages"
          :key="page.number"
        >
          <button
            type="button"
            class="block w-full rounded-md border-2 p-1 text-center transition-colors focus-visible:outline-3 focus-visible:outline-primary/40 disabled:opacity-60"
            :class="page.chosen ? 'border-primary' : 'border-default'"
            :aria-pressed="page.chosen"
            :aria-label="[t('offers.leaflet.page', { n: page.number }), stateText(page)].filter(Boolean).join(', ')"
            :disabled="page.state === 'read' || progress !== null"
            @click="page.chosen = !page.chosen"
          >
            <img
              v-if="page.thumb"
              :src="page.thumb"
              alt=""
              class="aspect-3/4 w-full object-contain"
            >
            <USkeleton
              v-else
              class="aspect-3/4 w-full"
            />
            <span class="mt-1 flex items-center justify-center gap-1 text-sm text-default tabular-nums">
              <UIcon
                v-if="page.chosen"
                name="i-lucide-check"
                class="size-4 text-primary"
              />{{ page.number }}
            </span>
            <span
              v-if="stateText(page)"
              class="block text-xs text-muted"
            >{{ stateText(page) }}</span>
          </button>
        </li>
      </ul>

      <div class="grid gap-2 rounded-lg bg-elevated p-4 text-sm text-default">
        <p>{{ t('offers.leaflet.where') }}</p>
        <p class="text-muted">
          {{ t('offers.leaflet.cost') }}
          <template v-if="assistant.state">
            {{ t('offers.leaflet.spent', { spent: usd(assistant.state.spentUsd), budget: usd(assistant.state.budgetUsd) }) }}
          </template>
        </p>
        <UButton
          :label="progress ? t('offers.leaflet.reading', { done: progress.done, all: progress.all }) : toRead.length === 0 ? t('offers.leaflet.readNone') : t('offers.leaflet.read', { n: toRead.length }, toRead.length)"
          icon="i-lucide-sparkles"
          :loading="progress !== null"
          :disabled="toRead.length === 0"
          class="mt-1 justify-self-start"
          @click="read"
        />
      </div>
    </template>

    <UAlert
      v-if="problem"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />
  </section>
</template>
