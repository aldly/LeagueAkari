<template>
  <section v-if="session.guide" class="hx-panel quick" :class="{ scoreboard: tab }">
    <div class="hx-line identity">
      <HexIcon :id="match.heroId" kind="h" size="2.7em" />
      <div class="route-name">
        <b class="hx-truncate">{{ title(session.guide) }}</b>
        <span class="hx-truncate hx-muted"
          >{{ source(session.guide) }} ·
          {{ t('hextech.' + (session.chosen ? 'locked' : 'auto')) }}</span
        >
      </div>
      <div class="hx-line arrows">
        <span v-if="session.guides.length < 2" class="hx-muted">{{
          t('hextech.singleBuild')
        }}</span>
        <template v-else-if="!tab">
          <button
            type="button"
            data-interactive
            :aria-label="t('hextech.previous')"
            @click="emit('action', { type: 'previous' })"
          >
            ‹
          </button>
          <span>{{ position }}</span>
          <button
            type="button"
            data-interactive
            :aria-label="t('hextech.next')"
            @click="emit('action', { type: 'next' })"
          >
            ›
          </button>
        </template>
        <span v-else class="hx-muted"
          >{{ position }} · {{ shiftPaging ? 'Shift' : 'Tab' }} + ← / →</span
        >
        <button
          v-if="!tab && session.chosen"
          type="button"
          data-interactive
          @click="emit('action', { type: 'auto' })"
        >
          {{ t('hextech.auto') }}
        </button>
      </div>
    </div>
    <div class="loadout">
      <div v-for="slot in groups" v-show="session.guide[slot].length" :key="slot" class="hx-line">
        <span class="hx-muted">{{ t('hextech.slots.' + slot) }}</span>
        <div
          v-for="(id, i) in session.guide[slot]"
          :key="i"
          class="pick-icon"
          :class="{ lit: !tab && hand.has(id), owned: owns(slot, id, i) }"
        >
          <HexIcon
            :kind="isAugmentSlot(slot) ? 'a' : 'i'"
            :id="id"
            :size="tab ? '2.13em' : '2.52em'"
          />
        </div>
      </div>
    </div>
    <div v-if="tab" class="summary">{{ detail(session.guide) }}</div>
    <div v-else class="hint">
      <strong v-if="session.complete">{{ t('hextech.complete') }}</strong>
      <strong v-else-if="session.advanced">{{
        t('hextech.progress', { n: session.advanced, total: session.guide.core.length })
      }}</strong>
      <span
        v-else-if="
          session.choices.length && session.choices.every((c) => c.card.id && c.reason === 'none')
        "
        >{{ t('hextech.reason.none') }}</span
      >
      <span v-if="match.festival" class="hx-truncate"
        >{{ match.festival.name }}{{ match.festival.inferred ? ' ?' : '' }}</span
      >
      <span v-if="session.guides.length > 1" class="hx-muted">Shift + ← / →</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  equippedSlots,
  isAugmentSlot,
  type GuideSession,
  type Match,
  type OverlayCommand,
  type Slot
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed } from 'vue'

import HexIcon from './HexIcon.vue'
import { useGuideLabel } from './use-guide-label'

const { match, session, tab, shiftPaging } = defineProps<{
  match: Match
  session: GuideSession
  tab?: boolean
  shiftPaging?: boolean
}>()
const emit = defineEmits<{ action: [command: OverlayCommand] }>()
const { t } = useTranslation()
const { title, source, detail } = useGuideLabel()
const position = computed(
  () =>
    session.guides.findIndex((g) => g.id === session.guide?.id) + 1 + '/' + session.guides.length
)
const groups = computed<Slot[]>(() =>
  tab ? ['core', 'backup', 'items', 'alternatives'] : ['core', 'backup']
)
const hand = computed(() => new Set(match.cards.map((c) => c.id)))
const owns = (slot: Slot, id: number, i: number) => {
  if (isAugmentSlot(slot)) return session.held.includes(id)
  return session.guide && equippedSlots(session.guide[slot], match.inventory)?.[i]
}
</script>
<style scoped>
.quick {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  top: 2.1%;
  max-width: 86%;
  width: max-content;
  padding: 0.7em 1.1em;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.45em;
  white-space: nowrap;
  box-sizing: border-box;
}
.loadout {
  display: flex;
  align-items: center;
  gap: 1.25em;
}
.route-name,
.hint {
  display: grid;
  gap: 0.13em;
  min-width: 0;
  max-width: 16em;
}
.hint {
  max-width: 10em;
  text-align: right;
}
.identity {
  min-width: 0;
}
.arrows button {
  min-width: 1.85em;
  line-height: 1.35;
}
.pick-icon {
  position: relative;
  border-radius: 50%;
  flex: none;
  line-height: 0;
}
.lit {
  box-shadow:
    0 0 0 0.16em #efbd55,
    0 0 0.8em #efbd55;
}
.owned::after {
  content: '✓';
  position: absolute;
  background: var(--la-color-accent);
  color: var(--la-color-on-accent);
  font-weight: bold;
  right: -0.2em;
  bottom: -0.1em;
  padding: 0.14em;
  border-radius: 50%;
  line-height: 0.94;
}
.scoreboard {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.5em 1.5em;
  top: 1.4%;
  max-width: 94%;
  padding: 0.57em 1em;
}
.scoreboard .loadout {
  grid-row: 1 / 3;
  grid-column: 2;
  display: grid;
  grid-template-columns: repeat(2, auto);
  gap: 0.42em 1.1em;
}
.summary {
  width: 31em;
  line-height: 1.42;
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: normal;
  font-size: 0.92em;
}
@container (aspect-ratio < 3/2) {
  .quick {
    font-size: 0.84em;
  }
}
</style>
