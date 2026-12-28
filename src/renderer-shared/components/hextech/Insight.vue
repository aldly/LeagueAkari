<template>
  <div v-if="augment" class="insight">
    <div class="name">
      <HexIcon :id="id" kind="a" size="2em" />
      <strong>{{ augment.name }}</strong>
      <span class="sub">{{ t('hextech.tiers.' + augment.tier) }}</span>
    </div>
    <div v-if="row" class="numbers">
      <strong>{{ percent(row.win) }}</strong>
      <span>#{{ row.rank }} / {{ row.pool }}</span>
      <span>{{ t('hextech.games', { n: row.games.toLocaleString() }) }}</span>
    </div>
    <div v-if="row" class="sub">
      {{ t('hextech.tierDiff') }} {{ delta(row.tierDiff) }} · {{ t('hextech.heroDiff') }}
      {{ delta(row.heroDiff) }}<br />
      {{ t('hextech.global') }} {{ percent(row.globalHold) }}
      <template v-if="row.prior"
        ><br />{{ t('hextech.prior', { version: book.previous }) }} {{ percent(row.prior.win) }} ·
        {{ t('hextech.games', { n: row.prior.games.toLocaleString() }) }}</template
      >
    </div>
    <div v-if="row?.pick && book.popularity" class="sub">
      {{ t('hextech.pick') }} {{ row.pick.pickRate.toFixed(1) }}% · #{{ row.pick.rank }}<br />
      arammayhem.com · {{ book.popularity.patch }} · {{ book.popularity.asOf }}
    </div>
    <div v-if="!row || row.games < 3000" class="sub">{{ t('hextech.low') }}</div>
    <div>{{ augment.effect || t('hextech.noEffect') }}</div>
    <div v-if="tip">
      <b>{{ t('hextech.condition') }}</b> {{ t('hextech.tips.' + tip) }}
    </div>
    <div v-if="rule">
      <b>{{ t('hextech.condition') }}</b>
      {{
        t(rule.first ? 'hextech.prioritize' : 'hextech.swap', {
          from: state.catalog?.items[rule.from]?.name,
          to: state.catalog?.items[rule.to]?.name
        })
      }}
    </div>
    <div class="sub">{{ t('hextech.attribution') }} · {{ state.catalog?.patch }}</div>
  </div>
</template>

<script setup lang="ts">
import { useHextechStore } from '@renderer-shared/shards/hextech/store'
import { delta, percent, type Guide, type HeroBook } from '@shared/shards/hextech'
import { useTranslation } from 'i18next-vue'
import { computed } from 'vue'

import HexIcon from './HexIcon.vue'

const { id, book, guide } = defineProps<{ id: number; book: HeroBook; guide?: Guide }>()
const { t } = useTranslation()
const { state } = useHextechStore()
const augment = computed(() => state.catalog?.augments[id])
const row = computed(() => book.rows[id])
const rule = computed(() => guide?.substitutions?.find((s) => s.augment === id))
const tip = computed(() => {
  const name = augment.value?.name
  if (!name) return
  if (name.startsWith('升级：')) return 'upgrade'
  return (
    {
      王冠之重: 'crown',
      旋转至胜: 'spin',
      巨人杀手: 'giant',
      大腕: 'shot',
      命运之武器: 'weapon',
      亮出你的剑: 'melee',
      弹跳蜜蜂: 'bee',
      珠光护手: 'crit',
      珠光手镯: 'crit'
    } as Record<string, string>
  )[name]
})
</script>
<style scoped>
.insight {
  line-height: 1.6;
  display: grid;
  gap: 0.4em;
  overflow-wrap: anywhere;
}
.name,
.numbers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55em;
}
.numbers {
  font-variant-numeric: tabular-nums;
}
.numbers strong {
  font-size: 1.25em;
}
.sub {
  opacity: 0.73;
  font-size: 0.94em;
}
</style>
