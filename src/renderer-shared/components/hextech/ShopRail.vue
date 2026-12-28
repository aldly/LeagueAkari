<template>
  <div
    v-if="match.shop && guide"
    class="rail"
    :class="{ thin: match.shop.w < 0.105 }"
    :style="position"
  >
    <div data-interactive class="hx-panel rail-list">
      <button
        type="button"
        class="toggle"
        :aria-expanded="expanded"
        :title="title(guide)"
        @click="toggleList"
      >
        <span class="hx-truncate">{{ title(guide) }}</span><span>{{ expanded ? '−' : '⌄' }}</span>
      </button>
      <div v-if="!expanded && detail === null" class="hx-muted keys">
        {{ session.guides.length > 1 ? 'Shift + ← / →' : t('hextech.singleBuild') }}
      </div>
      <button
        v-for="(id, i) in guide.items"
        :key="i"
        type="button"
        class="hx-line entry"
        :class="{ bought: checks?.[i] }"
        :aria-pressed="detail === i"
        @click="toggleDetail(i)"
      >
        <HexIcon :id="id" kind="i" size="2.25em" />
        <span class="hx-truncate short">{{ state.catalog?.items[id]?.name }}</span>
        <b v-if="checks?.[i]">✓</b>
        <span v-else-if="!checks">?</span>
        <span v-else class="hx-muted">{{ i + 1 }}</span>
        <span v-if="detail !== i" data-hit-extension class="hx-panel full">{{
          state.catalog?.items[id]?.name
        }}</span>
      </button>
      <div v-if="!guide.items.length">{{ t('hextech.emptyItems') }}</div>
    </div>
    <div v-if="expanded || detail !== null" class="hx-panel popup" data-interactive>
      <GuideTabs v-if="expanded" :session="session" @action="select" />
      <template v-else-if="detail !== null">
        <div class="hx-line">
          <HexIcon :id="guide.items[detail]" kind="i" size="2em" /><b>{{
            state.catalog?.items[guide.items[detail]]?.name
          }}</b>
        </div>
        <div class="hx-muted">
          {{ t('hextech.' + (!checks ? 'unknown' : checks[detail] ? 'purchased' : 'pending')) }}
        </div>
        <div v-if="guide.alternatives.length" class="hx-line extras">
          <span>{{ t('hextech.slots.alternatives') }}</span>
          <span v-for="id in guide.alternatives" :key="id">{{
            state.catalog?.items[id]?.name
          }}</span>
        </div>
      </template>
      <button type="button" @click="close">
        {{ t('hextech.close') }}
      </button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import {
  equippedSlots,
  type GuideSession,
  type Match,
  type OverlayCommand
} from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed, ref, watch } from 'vue'

import GuideTabs from './GuideTabs.vue'
import HexIcon from './HexIcon.vue'
import { useGuideLabel } from './use-guide-label'

const { match, session } = defineProps<{ match: Match; session: GuideSession }>()
const emit = defineEmits<{ action: [command: OverlayCommand] }>()
const { t } = useTranslation()
const { state } = useHextechStore()
const { title } = useGuideLabel()
const expanded = ref(false)
const detail = ref<number | null>(null)
const guide = computed(() => session.guide)
const checks = computed(() => equippedSlots(guide.value?.items ?? [], match.inventory))
const position = computed(() => ({
  left: (match.shop?.x ?? 0) * 100 + '%',
  top: Math.min(0.51, match.shop?.y ?? 0) * 100 + '%',
  width: Math.min(0.177, match.shop?.w ?? 0) * 100 + '%'
}))
const toggleList = () => {
  expanded.value = !expanded.value
  detail.value = null
}

const toggleDetail = (index: number) => {
  detail.value = detail.value === index ? null : index
  expanded.value = false
}

const close = () => {
  detail.value = null
  expanded.value = false
}

const select = (command: OverlayCommand) => {
  expanded.value = false
  emit('action', command)
}

watch(() => guide.value?.id, close)
</script>
<style scoped>
.rail {
  position: absolute;
  padding: 0 0.45em;
  box-sizing: border-box;
}
.rail-list {
  padding: 0.55em;
  display: flex;
  flex-direction: column;
  gap: 0.32em;
  max-width: 18em;
}
.rail .entry,
.rail .toggle {
  width: 100%;
  box-sizing: border-box;
  position: relative;
  justify-content: flex-start;
  min-height: 2.5em;
  padding: 0.36em 0.55em;
}
.toggle {
  display: flex;
  gap: 0.35em;
  align-items: center;
  justify-content: space-between !important;
}
.entry b,
.entry > .hx-muted,
.entry > .short + span {
  margin-left: auto;
}
.entry.bought {
  background: color-mix(in srgb, var(--la-color-accent) 16%, transparent);
  color: var(--la-color-accent);
}
.keys {
  font-size: 0.83em;
  line-height: 1.6;
  text-align: center;
}
.full {
  position: absolute;
  right: calc(100% + 1.25em);
  display: none;
  white-space: nowrap;
  padding: 0.55em 0.85em;
  z-index: 1;
  color: var(--la-color-foreground);
}
.entry:hover .full {
  display: block;
}
.popup {
  position: absolute;
  max-width: 26cqw;
  min-width: 12em;
  right: 100%;
  top: 0;
  padding: 0.86em;
  display: grid;
  gap: 1em;
  max-height: 43cqh;
  overflow: auto;
}
.extras {
  flex-wrap: wrap;
}
.rail.thin {
  font-size: 0.93em;
}
.thin .short,
.thin .keys {
  display: none;
}
.thin .entry,
.thin .toggle {
  padding: 0.35em 0.2em;
  justify-content: center;
}
.thin .rail-list {
  padding: 0.38em;
}
@container (width < 810px) {
  .rail-list {
    font-size: 0.89em;
  }
}
</style>
