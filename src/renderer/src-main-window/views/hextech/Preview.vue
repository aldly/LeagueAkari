<template>
  <NScrollbar class="h-full">
    <div
      v-if="catalog && book && demo && session"
      class="mx-auto flex max-w-280 flex-col gap-3 px-6 pt-4 pb-6"
    >
      <div class="flex flex-wrap items-center gap-2">
        <HeroSelect
          :hero="book.heroId"
          class="max-w-57"
          @select="(id) => (store.chosenHero = id)"
        />
        <NRadioGroup
          size="small"
          :theme-overrides="{
            buttonColorActive: 'var(--la-color-accent)',
            buttonTextColorActive: 'var(--la-color-on-accent)'
          }"
          :value="picking ? 'cards' : scene"
          @update:value="change"
        >
          <NRadioButton v-for="tab in scenes" :key="tab" :value="tab">{{
            t('hextech.scenes.' + tab)
          }}</NRadioButton>
        </NRadioGroup>
      </div>
      <div v-if="picking" class="flex flex-wrap items-center gap-2">
        <NSelect
          :value="demo.cards[0]?.id"
          size="small"
          class="max-w-52"
          :options="options"
          filterable
          :aria-label="t('hextech.example')"
          @update:value="sample"
        />
        <LayoutPicker />
        <NButton size="small" secondary @click="deal()">{{ t('hextech.reroll') }}</NButton>
        <NCheckbox
          :checked="size === 4"
          @update:checked="
            (value) => {
              size = value ? 4 : 3
              deal()
            }
          "
          >{{ t('hextech.four') }}</NCheckbox
        >
        <NCheckbox
          :checked="scene === 'compare'"
          @update:checked="(v) => (scene = v ? 'compare' : 'cards')"
          >{{ t('hextech.compare') }}</NCheckbox
        >
      </div>
      <div v-else class="flex flex-wrap items-center gap-2">
        <NButton
          v-if="scene === 'death'"
          size="small"
          secondary
          :disabled="!demo.deathDismissed"
          @click="demo.deathDismissed = false"
          >{{ t('hextech.reopenDeath') }}</NButton
        >
        <template v-else>
          <NButton
            size="small"
            secondary
            :disabled="session.guides.length < 2"
            @click="action({ type: 'previous' })"
            >‹ {{ t('hextech.previous') }}</NButton
          >
          <b>{{ session.guide ? title(session.guide) : '—' }}</b>
          <NButton
            size="small"
            secondary
            :disabled="session.guides.length < 2"
            @click="action({ type: 'next' })"
            >{{ t('hextech.next') }} ›</NButton
          >
        </template>
        <template v-if="scene === 'shop' || scene === 'manual'">
          <NButton size="small" secondary :disabled="!next" @click="buy">{{
            t('hextech.buy')
          }}</NButton>
          <NButton
            size="small"
            secondary
            :disabled="!demo.inventory?.length"
            @click="demo.inventory?.pop()"
            >{{ t('hextech.sell') }}</NButton
          >
          <NCheckbox
            :checked="demo.inventory === null"
            @update:checked="
              (v) => {
                if (demo) demo.inventory = v ? null : []
              }
            "
            >{{ t('hextech.noBag') }}</NCheckbox
          >
        </template>
      </div>
      <div class="stage" :class="{ comparison: scene === 'compare' }">
        <template v-if="scene === 'compare' && session.choices.length">
          <button
            v-for="(layout, i) in layouts"
            :key="layout"
            type="button"
            class="tile"
            :class="{ current: layout === state.preferences.layout }"
            @click="api.configure({ layout })"
          >
            <strong>{{ t('hextech.layouts.' + layout) }}</strong>
            <div class="hex-scene preview">
              <CardMetrics
                :key="i + '-' + demo.deal"
                :hero-id="demo.heroId"
                :prefs="{ ...prefs, layout }"
                :choice="example"
                preview
              />
            </div>
          </button>
        </template>
        <template v-else>
          <div v-if="scene === 'shop'" class="mock-shop">
            <div class="mb-3 flex items-center gap-3">
              <b>{{ t('hextech.scenes.shop') }}</b><span class="search" />
            </div>
            <div class="market">
              <HexIcon v-for="id in items" :key="id" :id="id" kind="i" size="3.25cqw" />
            </div>
          </div>
          <div v-if="scene === 'tab'" class="mock-tab">
            <div v-for="id in heroes" :key="id">
              <HexIcon :id="id" kind="h" size="4.1cqw" />
              <span>{{ catalog.heroes[id].name }}</span>
              <span class="search" />
            </div>
          </div>
          <OverlayScene :match="demo" :book="book" :prefs="prefs" preview @action="action" />
        </template>
      </div>
      <div class="text-la-fg/60 text-xs/5">
        {{ t('hextech.previewHint') }} {{ t('hextech.sceneHint.' + scene) }}
      </div>
    </div>
  </NScrollbar>
</template>

<script setup lang="ts">
import CardMetrics from '@renderer-shared/components/hextech/CardMetrics.vue'
import HexIcon from '@renderer-shared/components/hextech/HexIcon.vue'
import OverlayScene from '@renderer-shared/components/hextech/OverlayScene.vue'
import { useGuideLabel } from '@renderer-shared/components/hextech/use-guide-label'
import { useHeroBook } from '@renderer-shared/shards/hextech/use-hero-book'
import {
  LAYOUTS,
  changePanel,
  equippedSlots,
  guideSession,
  matchGuides,
  newMatch,
  percent,
  type Match,
  type OverlayCommand,
  type Recommendation
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { NButton, NCheckbox, NRadioButton, NRadioGroup, NScrollbar, NSelect } from 'naive-ui'
import { computed, ref, watch } from 'vue'

import HeroSelect from './HeroSelect.vue'
import LayoutPicker from './LayoutPicker.vue'

const { t } = useTranslation()
const { api, book, store } = useHeroBook()
const { state } = store
const { title } = useGuideLabel()
const scenes = ['cards', 'tab', 'shop', 'manual', 'death'] as const
const scene = ref<(typeof scenes)[number] | 'compare'>('cards')
const demo = ref<Match>()
const size = ref(3)
const picking = computed(() => scene.value === 'cards' || scene.value === 'compare')
const catalog = computed(() => state.catalog)
const heroes = computed(() =>
  Object.keys(catalog.value?.heroes ?? {})
    .slice(0, 10)
    .map(Number)
)
const items = computed(() =>
  Object.keys(catalog.value?.items ?? {})
    .slice(0, 54)
    .map(Number)
)
const prefs = computed(() => ({
  ...state.preferences,
  cards: true,
  banner: true,
  manual: true,
  badge: true,
  shop: true,
  tab: true,
  death: true,
  sound: false
}))
const session = computed(
  () =>
    demo.value &&
    catalog.value &&
    book.value &&
    guideSession(demo.value, book.value, catalog.value, state.plans)
)
const options = computed(() =>
  Object.values(book.value?.rows ?? {})
    .map((row) => ({
      value: row.id,
      label:
        catalog.value?.augments[row.id]?.name +
        ' · ' +
        (row.games >= 3000 ? percent(row.win) : t('hextech.low'))
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
)
const next = computed(() => {
  const gear = session.value?.guide?.items ?? []
  const owned = equippedSlots(gear, demo.value?.inventory ?? null)
  return owned ? gear[owned.indexOf(false)] : undefined
})
const layouts = computed(() => {
  const index = LAYOUTS.indexOf(prefs.value.layout)
  return [-1, 0, 1].map((n) => LAYOUTS[(index + n + LAYOUTS.length) % LAYOUTS.length])
})
const example = computed<Recommendation>(() => {
  const choice = session.value!.choices[0]
  return {
    ...choice,
    card: { ...choice.card, x: 0.075, y: 0.066, w: 0.85, h: 0.727, footer: 0.19 }
  }
})

const deal = (first?: number) => {
  if (!book.value || !demo.value || !catalog.value) return
  const table = book.value.rows
  const routes = matchGuides(book.value, state.plans, catalog.value)
  const guide = routes.find((g) => g.id === demo.value?.planId) ?? routes[0]
  const pool = Object.values(table)
    .filter((r) => r.games >= 3000)
    .sort((a, b) => b.win - a.win)
  const main = first ?? guide?.core[demo.value.deal % guide.core.length] ?? pool[0]?.id
  const kind = catalog.value.augments[main]?.tier
  const sameTier = pool.filter((r) => catalog.value?.augments[r.id]?.tier === kind)
  const ids = Array.from(
    new Set([
      main,
      ...sameTier
        .slice((demo.value.deal * 7 + 9) % Math.max(1, sameTier.length - 4))
        .map((r) => r.id),
      ...pool.map((r) => r.id)
    ])
  )
    .filter((id) => !!table[id])
    .slice(0, size.value)
  demo.value.cards = ids.map((id, i) => ({
    id,
    x: 0.5 + (i - (ids.length - 1) / 2) * 0.195 - 0.084,
    y: 0.195,
    w: 0.168,
    h: 0.49,
    footer: 0.19
  }))
  demo.value.lastHand = ids
  demo.value.deal++
}

const sample = (id: number) => deal(id)

const change = (value: string | number | boolean) => {
  const panel = scenes.find((item) => item === value)
  if (!panel || !demo.value) return
  scene.value = panel
  const match = demo.value
  match.tab = panel === 'tab'
  match.dead = panel === 'death'
  match.deathDismissed = false
  match.book = panel === 'manual' ? 'pinned' : null
  match.shop = panel === 'shop' ? { x: 0.745, y: 0.16, w: 0.25, h: 0.64 } : null
  if (panel === 'cards') deal()
  else match.cards = []
}

const buy = () => {
  if (next.value) demo.value?.inventory?.push(next.value)
}

const action = (cmd: OverlayCommand) => {
  if (!catalog.value || !demo.value || !session.value) return
  const result = changePanel(demo.value, cmd, session.value, catalog.value)
  if (!result) return
  demo.value = result
  if (cmd.type === 'pin') change('manual')
  if (cmd.type === 'close') change('cards')
}

watch(
  book,
  (current) => {
    if (!current || !catalog.value) return
    const guides = matchGuides(current, state.plans, catalog.value)
    demo.value = {
      ...newMatch(current.heroId),
      planId: guides.find((g) => g.isDefault)?.id ?? null,
      inventory: guides[0]?.items.slice(0, 2) ?? [],
      level: 6
    }
    const compare = scene.value === 'compare'
    change(compare ? 'cards' : scene.value)
    if (compare) scene.value = 'compare'
  },
  { immediate: true }
)
</script>

<style scoped>
.stage {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 16px;
  container-type: inline-size;
  background:
    radial-gradient(ellipse at 16% 12%, #43516a77, transparent 57%),
    radial-gradient(ellipse at 75% 87%, #43596b62, transparent 68%), #131d2c;
}
.stage::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(#849ab710 1px, transparent 1px),
    linear-gradient(90deg, #849ab710 1px, transparent 1px);
  background-size: 4cqw 4cqw;
  mask-image: radial-gradient(ellipse, #000, transparent);
}
.comparison {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 1.5% 2% 2%;
  gap: 1.2%;
  box-sizing: border-box;
  aspect-ratio: 1.46;
}
.tile {
  position: relative;
  display: flex;
  justify-content: center;
  border: 0;
  border-radius: 1em;
  background: transparent;
  color: #edf3ff;
  font: inherit;
  cursor: pointer;
  padding-top: 0.75em;
}
.tile.current,
.tile:hover {
  background: #ffffff0c;
  outline: 1px solid #c1d9ff55;
}
.tile .preview {
  top: 6%;
}
.mock-shop,
.mock-tab {
  position: absolute;
  box-sizing: border-box;
  padding: 2cqw;
  border-radius: 1cqw;
  border: 1px solid #b6ccda30;
  background: #0a1728ae;
  color: #d6e1ef;
  font-size: 1.48cqw;
}
.mock-shop {
  inset: 16% 25.5% 16% 13%;
}
.market {
  display: grid;
  grid-template-columns: repeat(9, 1fr);
  gap: 1.25cqw;
  opacity: 0.63;
}
.search {
  background: #d1ebff19;
  border-radius: 0.5em;
  height: 1.12em;
  flex: 1;
}
.mock-tab {
  inset: 24% 13% 14%;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1.1em 4em;
}
.mock-tab > div {
  display: flex;
  align-items: center;
  gap: 1em;
}
</style>
