<template>
  <div v-if="session" class="hex-scene" :class="{ preview, surface: layer === 'surface' }">
    <template v-if="match.tab">
      <GuideBar
        v-if="paint && prefs.tab"
        :session="session"
        :match="match"
        :shift-paging="
          !preview &&
          state.controls.registration === 'ready' &&
          state.controls.scoreboard === 'image'
        "
        tab
      />
    </template>
    <template v-else-if="match.book && prefs.manual">
      <Manual
        v-if="controls"
        :match="match"
        :session="session"
        :book="book"
        @action="emit('action', $event)"
      />
    </template>
    <template v-else-if="match.shop && prefs.shop">
      <ShopRail
        v-if="controls"
        :match="match"
        :session="session"
        @action="emit('action', $event)"
      />
    </template>
    <template v-else-if="match.cards.length && (prefs.cards || prefs.banner || prefs.events)">
      <GuideBar
        v-if="prefs.banner"
        :session="session"
        :match="match"
        @action="emit('action', $event)"
      />
      <template v-if="paint && prefs.cards">
        <CardMetrics
          v-for="(choice, i) in session.choices"
          :key="i + '-' + choice.card.id + '-' + match.deal"
          :hero-id="match.heroId"
          :choice="choice"
          :preview="preview"
          :prefs="prefs"
        />
      </template>
      <div
        v-if="paint && prefs.events && (match.bonus || match.cards.some((c) => c.label))"
        class="hx-panel reward"
      >
        {{ match.bonus ? 'K/DA · ' : '' }}{{ t('hextech.reward') }}
      </div>
    </template>
    <DeathBoard
      v-else-if="controls && match.dead && !match.deathDismissed && prefs.death"
      :book="book"
      @close="emit('action', { type: 'dismissDeath' })"
    />
    <template v-if="!match.book && !match.tab && !match.shop">
      <div v-if="paint && prefs.badge" class="hx-panel badge">
        <span class="pulse" />{{ t('hextech.badge.' + badge) }}
      </div>
      <button
        v-if="controls && prefs.manual"
        type="button"
        data-interactive
        class="hx-panel book"
        :title="t('hextech.manual')"
        @click="emit('action', { type: 'pin' })"
      >
        <HexIcon
          v-if="session.guide?.core.length"
          :id="session.guide.core[0]"
          kind="a"
          size="2.72em"
        />
        <span v-else>◆</span><small data-hit-extension>~</small>
      </button>
      <div
        v-if="paint && prefs.events && match.festival && !match.cards.length && !match.dead"
        class="hx-panel festival"
      >
        <b>{{ match.festival.name }} {{ match.festival.inferred ? t('hextech.inferred') : '' }}</b>
        <div class="hx-muted">{{ match.festival.rule }}</div>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import {
  guideSession,
  type HeroBook,
  type Match,
  type OverlayCommand,
  type Preferences
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed, watch } from 'vue'

import CardMetrics from './CardMetrics.vue'
import DeathBoard from './DeathBoard.vue'
import GuideBar from './GuideBar.vue'
import HexIcon from './HexIcon.vue'
import Manual from './Manual.vue'
import ShopRail from './ShopRail.vue'
import { playCue } from './cue'

const { match, book, preview, prefs, layer } = defineProps<{
  match: Match
  book: HeroBook
  preview?: boolean
  layer?: 'surface' | 'controls'
  prefs: Preferences
}>()
const emit = defineEmits<{ action: [command: OverlayCommand] }>()
const { state } = useHextechStore()
const { t } = useTranslation()
const paint = computed(() => layer !== 'controls')
const controls = computed(() => layer !== 'surface')
const session = computed(
  () => state.catalog && guideSession(match, book, state.catalog, state.plans)
)
const badge = computed(() => {
  if (!preview && state.status === 'noOcr') return 'noOcr'
  if (!match.cards.length) return 'ready'
  return match.cards.some((card) => !card.id) ? 'reading' : 'choices'
})

watch(
  () => match.deal,
  (deal) => {
    if (
      !preview &&
      paint.value &&
      deal &&
      prefs.sound &&
      prefs.cards &&
      session.value?.choices.some((c) => c.best || c.core)
    ) {
      void playCue(prefs.volume).catch(() => {})
    }
  },
  { immediate: true }
)
</script>
<style>
.hex-scene {
  container-type: size;
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  color: var(--la-color-foreground);
  font-family: inherit;
  line-height: 1.48;
  font-variant-numeric: tabular-nums;
  --hx-muted-bg: color-mix(in srgb, var(--la-color-tint) 6%, transparent);
  --hx-line: color-mix(in srgb, var(--la-color-line) 14%, transparent);
  --hx-panel: color-mix(in srgb, var(--la-color-surface) 97%, transparent);
  scrollbar-width: thin;
  user-select: none;
}
.hex-scene > * {
  font-size: clamp(11px, 1.48cqh, 26px);
}
.hex-scene.preview > * {
  font-size: clamp(8px, 1.84cqh, 23px);
}
.hex-scene [data-interactive] {
  pointer-events: auto;
}
.hex-scene.surface [data-interactive] {
  visibility: hidden;
}
.hex-scene .hx-panel {
  background: var(--hx-panel);
  border: 1px solid var(--hx-line);
  border-radius: 1.1em;
  box-shadow: 0 0.45em 1.7em #01091638;
}
.hex-scene .hx-truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hex-scene .hx-accent {
  color: var(--la-color-accent);
}
.hex-scene .hx-muted {
  opacity: 0.7;
  font-size: 0.91em;
}
.hex-scene .hx-line {
  display: flex;
  gap: 0.48em;
  align-items: center;
}
.hex-scene button {
  border: none;
  background: var(--hx-muted-bg);
  color: inherit;
  font: inherit;
  cursor: pointer;
  line-height: 1.46;
  padding: 0.3em 0.65em;
  border-radius: 0.52em;
}
.hex-scene button:hover,
.hex-scene button[aria-pressed='true'] {
  background: color-mix(in srgb, var(--la-color-accent) 14%, transparent);
  color: var(--la-color-accent);
}
.hex-scene button:disabled {
  opacity: 0.58;
  cursor: default;
}
.hex-scene .badge {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 0.52em;
  right: 1%;
  top: 4.8%;
  padding: 0.25em 0.82em;
  font-weight: 600;
}
.hex-scene .pulse {
  background: var(--la-color-accent);
  width: 0.56em;
  height: 0.56em;
  border-radius: 50%;
}
.hex-scene .book {
  position: absolute;
  right: 1.15%;
  top: 33%;
  padding: 0.32em;
  border-radius: 50%;
  aspect-ratio: 1;
}
.hex-scene .book:hover {
  background: var(--la-color-surface);
  box-shadow: 0 0 0 0.15em var(--la-color-accent);
}
.hex-scene .book small {
  position: absolute;
  right: -0.4em;
  bottom: -0.2em;
  width: 1.5em;
  height: 1.5em;
  line-height: 1.3;
  font-weight: bold;
  background: var(--la-color-accent);
  color: var(--la-color-on-accent);
  border-radius: 50%;
}
.hex-scene .festival {
  position: absolute;
  right: 1.4%;
  top: 10%;
  padding: 0.5em 0.8em;
  max-width: 17em;
}
.hex-scene .reward {
  position: absolute;
  right: 1.4%;
  top: 10%;
  padding: 0.5em 0.8em;
}
</style>
