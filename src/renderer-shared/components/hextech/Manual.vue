<template>
  <section v-if="hero && catalog" data-interactive class="hx-panel manual">
    <header class="hx-line">
      <HexIcon :id="match.heroId" kind="h" size="3em" />
      <div class="grow">
        <strong>{{ hero.name }} · {{ t('hextech.manual') }}</strong>
        <div class="hx-muted">
          #{{ book.rank }} / {{ Object.keys(catalog.heroes).length }} ·
          {{ percent(hero.wins / hero.games) }} ·
          {{ t('hextech.games', { n: hero.games.toLocaleString() }) }} · {{ catalog.patch }}
        </div>
      </div>
      <button v-if="match.book === 'hold'" type="button" @click="emit('action', { type: 'pin' })">
        {{ t('hextech.pin') }}
      </button>
      <span class="hx-muted">{{
        match.book === 'pinned' ? t('hextech.pinned') : t('hextech.holding')
      }}</span>
      <button type="button" @click="emit('action', { type: 'close' })">
        {{ t('hextech.close') }} · Esc
      </button>
    </header>

    <div v-if="match.festival" class="event">
      <b>{{ match.festival.name }} {{ match.festival.inferred ? t('hextech.inferred') : '' }}</b> ·
      {{ match.festival.rule }}
    </div>
    <GuideTabs :session="session" @action="emit('action', $event)" />
    <div v-if="guide" class="hx-line route">
      <strong>{{ title(guide) }}</strong>
      <span class="hx-muted">{{ source(guide) }}</span>
      <span class="grow">{{
        session.complete
          ? t('hextech.complete')
          : t('hextech.progress', { n: session.advanced, total: guide.core.length })
      }}</span>
      <button v-if="folded.length" type="button" @click="folded = []">
        {{ t('hextech.expand') }}
      </button>
      <span v-if="session.guides.length < 2" class="hx-muted">{{ t('hextech.singleBuild') }}</span>
      <template v-else>
        <span class="hx-muted">Shift + ← / →</span>
        <button
          type="button"
          :aria-label="t('hextech.previous')"
          @click="emit('action', { type: 'previous' })"
        >
          ‹
        </button>
        <span
          >{{ session.guides.findIndex((g) => g.id === guide?.id) + 1 }} /
          {{ session.guides.length }}</span
        >
        <button
          type="button"
          :aria-label="t('hextech.next')"
          @click="emit('action', { type: 'next' })"
        >
          ›
        </button>
      </template>
    </div>
    <div v-if="guide" class="body">
      <div class="column">
        <section v-for="section in sections" :key="section">
          <button
            type="button"
            class="hx-line fold"
            :aria-expanded="!folded.includes(section)"
            @click="toggle(section)"
          >
            <b>{{ t('hextech.slots.' + section) }}</b>
            <small v-if="section === 'items'" class="hx-muted">{{ payment }}</small>
            <span>{{ folded.includes(section) ? '＋' : '−' }}</span>
          </button>
          <div v-if="!folded.includes(section)">
            <div v-if="section === 'how'" class="strategy">
              {{ detail(guide) }}
              <div
                v-for="s in guide.substitutions"
                :key="s.augment"
                :class="{ 'hx-accent': session.held.includes(s.augment) }"
              >
                {{ catalog.augments[s.augment]?.name }} ·
                {{
                  t(s.first ? 'hextech.prioritize' : 'hextech.swap', {
                    from: catalog.items[s.from]?.name,
                    to: catalog.items[s.to]?.name
                  })
                }}
              </div>
              <div v-if="guide.avoid" class="hx-muted">
                {{ t('hextech.avoid') }} {{ guide.avoid }}
              </div>
              <div v-else-if="missingCore" class="hx-muted">
                {{ t('hextech.caution', { name: missingCore }) }}
              </div>
            </div>
            <div v-else-if="section === 'items'">
              <div v-for="slot in itemSlots" :key="slot">
                <div v-if="guide[slot].length" class="items">
                  <div
                    v-for="(id, i) in guide[slot]"
                    :key="i"
                    class="hx-line cell"
                    :class="{ 'hx-accent': checks[slot]?.[i] }"
                    :title="catalog.items[id]?.name"
                  >
                    <HexIcon kind="i" :id="id" size="1.85em" />
                    <div class="hx-truncate">{{ catalog.items[id]?.name }}</div>
                    <b v-if="checks[slot]?.[i]">✓</b
                    ><span v-else class="hx-muted">{{
                      checks[slot] ? (slot === 'items' ? i + 1 : t('hextech.alt')) : '?'
                    }}</span>
                  </div>
                </div>
              </div>
              <div v-if="!guide.items.length" class="hx-muted">{{ t('hextech.emptyItems') }}</div>
            </div>
            <div v-else class="augments">
              <button
                v-for="id in guide[section]"
                :key="id"
                type="button"
                class="hx-line cell"
                :aria-pressed="focused === id"
                :title="catalog.augments[id]?.name"
                @click="selected = id"
              >
                <HexIcon kind="a" :id="id" size="2em" />
                <div class="hx-truncate">{{ catalog.augments[id]?.name }}</div>
                <span v-if="session.held.includes(id)">✓</span>
                <span v-if="book.rows[id]">{{ percent(book.rows[id].win) }}</span>
                <small v-if="book.rows[id]" class="hx-muted">{{
                  delta(book.rows[id].win - hero.wins / hero.games)
                }}</small>
              </button>
            </div>
          </div>
        </section>
      </div>
      <aside class="column">
        <Insight v-if="focused" :id="focused" :book="book" :guide="guide" />
        <button
          v-if="focused"
          type="button"
          class="mark"
          :disabled="match.confirmed.includes(focused)"
          @click="emit('action', { type: 'mark', id: focused })"
        >
          {{
            t(
              'hextech.' +
                (match.confirmed.includes(focused)
                  ? 'confirmed'
                  : match.marked.includes(focused)
                    ? 'unmark'
                    : 'mark')
            )
          }}
        </button>
        <div class="hx-muted">{{ t('hextech.markHint') }}</div>
        <div v-if="session.held.length" class="hx-line held">
          <button
            v-for="id in session.held"
            :key="id"
            type="button"
            class="hx-line"
            @click="selected = id"
          >
            <HexIcon kind="a" :id="id" size="1.45em" />{{ catalog.augments[id]?.name }}
          </button>
        </div>
        <div class="hx-muted">{{ t('hextech.metricsNote') }}</div>
      </aside>
    </div>
    <div v-else>{{ t('hextech.none') }}</div>
  </section>
</template>

<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import {
  delta,
  equippedSlots,
  percent,
  type Match,
  type GuideSession,
  type HeroBook,
  type OverlayCommand
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed, ref, watch } from 'vue'

import GuideTabs from './GuideTabs.vue'
import HexIcon from './HexIcon.vue'
import Insight from './Insight.vue'
import { useGuideLabel } from './use-guide-label'

const { match, book, session } = defineProps<{
  match: Match
  book: HeroBook
  session: GuideSession
}>()
const emit = defineEmits<{ action: [command: OverlayCommand] }>()
const { t } = useTranslation()
const { title, source, detail } = useGuideLabel()
const { state } = useHextechStore()
const selected = ref<number | null>(null)
const folded = ref<string[]>([])
const itemSlots = ['items', 'alternatives'] as const
const catalog = computed(() => state.catalog)
const hero = computed(() => catalog.value?.heroes[match.heroId])
const guide = computed(() => session.guide)
const missingCore = computed(() => {
  if (!guide.value || guide.value.kind === 'stats') return
  const id = guide.value.core.find((id) => !session.held.includes(id))
  return id && catalog.value?.augments[id]?.name
})
const focused = computed(() => selected.value ?? guide.value?.core[0])
const sections = computed(() =>
  (['core', 'backup', 'items', 'how'] as const).filter(
    (s) => s !== 'backup' || guide.value?.backup.length
  )
)
const checks = computed(() => ({
  items: equippedSlots(guide.value?.items ?? [], match.inventory),
  alternatives: equippedSlots(guide.value?.alternatives ?? [], match.inventory)
}))
const payment = computed(() => {
  const main = checks.value.items
  if (!main) return t('hextech.unknown')
  return t('hextech.purchased') + ' ' + main.filter(Boolean).length + ' / ' + main.length
})
const toggle = (id: string) => {
  const list = folded.value
  folded.value = list.includes(id) ? list.filter((s) => s !== id) : [...list, id]
}

watch(
  () => guide.value?.id,
  () => {
    selected.value = null
  }
)
</script>
<style scoped>
.manual {
  position: absolute;
  left: 50%;
  /* Keep the header and paging buttons in place as the guide body changes height. */
  --manual-top: max(3.5%, 48% - 30em);
  top: var(--manual-top);
  transform: translateX(-50%);
  padding: 1.25em 1.45em;
  display: flex;
  flex-direction: column;
  gap: 0.82em;
  width: min(83em, 90%);
  max-height: min(89%, 96% - var(--manual-top));
  box-sizing: border-box;
  overflow: auto;
  font-size: 1.06em;
  line-height: 1.48;
}
header strong {
  font-size: 1.25em;
}
.grow {
  flex: 1;
}
.event,
.strategy {
  background: var(--hx-muted-bg);
  border-radius: 0.65em;
  padding: 0.6em 0.92em;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
.body {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr);
  gap: 1em;
  min-height: 0;
}
.column {
  display: flex;
  flex-direction: column;
  gap: 0.63em;
  overflow: auto;
  scrollbar-gutter: stable;
  padding-right: 0.4em;
}
aside {
  background: var(--hx-muted-bg);
  border-radius: 0.9em;
  padding: 1em;
  box-sizing: border-box;
  overflow: visible auto !important;
}
.fold {
  width: 100%;
  background: transparent !important;
  padding: 0.18em 0.28em !important;
  margin-bottom: 0.24em;
  text-align: left;
}
.fold b,
.cell div {
  flex: 1;
}
.augments,
.items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.32em;
}
.cell {
  min-width: 0;
  text-align: left;
  font-size: 0.94em !important;
  white-space: nowrap;
  padding: 0.27em 0.5em !important;
}
.items {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 0.25em;
}
.items .cell {
  background: var(--hx-muted-bg);
  border-radius: 0.65em;
}
.route {
  padding: 0.1em 0.1em 0.5em;
  border-bottom: 1px solid var(--hx-line);
}
.route strong {
  font-size: 1.08em;
}
.mark {
  width: 100%;
  background: var(--la-color-accent) !important;
  color: var(--la-color-on-accent) !important;
}
.held {
  flex-wrap: wrap;
}
@container (width < 900px) {
  .manual {
    width: 96%;
    font-size: 0.98em;
    max-height: 96%;
    top: 50%;
    padding: 1em;
  }
}
</style>
