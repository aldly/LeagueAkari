<template>
  <div class="hx-panel board" data-interactive>
    <header class="hx-line">
      <HexIcon :id="book.heroId" kind="h" size="2.25em" />
      <b>{{ t('hextech.death') }}</b>
      <span class="hx-muted">{{ t('hextech.threshold') }}</span>
      <button
        type="button"
        class="dismiss"
        :aria-label="t('hextech.close')"
        :title="t('hextech.close') + ' · Esc'"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <div class="tiers">
      <div v-for="group in top" :key="group.tier">
        <div class="hx-muted">{{ t('hextech.tiers.' + group.tier) }}</div>
        <button
          v-for="row in group.rows"
          :key="row.id"
          type="button"
          class="hx-line line"
          :aria-pressed="selected === row.id"
          @click="selected = selected === row.id ? null : row.id"
        >
          <span class="hx-muted">{{ row.rank }}</span>
          <HexIcon :id="row.id" kind="a" size="1.9em" />
          <div class="hx-truncate">{{ state.catalog?.augments[row.id]?.name }}</div>
          <b>{{ percent(row.win) }}</b>
        </button>
      </div>
    </div>
    <Insight v-if="selected" class="info" :book="book" :id="selected" />
  </div>
</template>
<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { TIERS, percent, type HeroBook } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'

import HexIcon from './HexIcon.vue'
import Insight from './Insight.vue'

const { book } = defineProps<{ book: HeroBook }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useTranslation()
const { state } = useHextechStore()
const selected = ref<number | null>(null)
const top = computed(() =>
  TIERS.map((tier) => ({
    tier,
    rows: Object.values(book.rows)
      .filter((r) => r.games >= 3000 && state.catalog?.augments[r.id]?.tier === tier)
      .sort((a, b) => b.win - a.win || b.games - a.games)
      .slice(0, 5)
  }))
)
</script>
<style scoped>
.board {
  position: absolute;
  top: 13%;
  left: 50%;
  transform: translateX(-50%);
  padding: 1em 1.3em;
  width: min(64em, 80%);
  max-height: 65%;
  overflow: auto;
}
.line div,
header b {
  flex: 1;
}
header {
  margin-bottom: 0.6em;
}
.board .dismiss {
  display: grid;
  place-items: center;
  padding: 0;
  font-size: 1.4em;
  width: max(28px, 1.9em);
  height: max(28px, 1.9em);
  line-height: 1;
  flex: none;
}
.tiers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65em;
}
.line {
  width: 100%;
  margin-top: 0.32em;
  text-align: left;
  white-space: nowrap;
}
.info {
  padding: 1em 0.2em 0;
  grid-template-columns: 1fr 1fr;
}
</style>
